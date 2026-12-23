import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canInspect, getSessionUser, isManager } from "@/lib/auth";
import { ensureDailyRun } from "@/lib/daily-run";
import { isTaskOverdue } from "@/lib/date";
import { InspectionResult, IssueStatus, TaskCategory, WorkStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const dateParam = searchParams.get("date");
    const departmentId = searchParams.get("departmentId") || "";
    const assigneeId = searchParams.get("assigneeId") || "";
    const category = searchParams.get("category") || "";

    const run = await ensureDailyRun(dateParam);
    const managerAccess = isManager(user);

    // Fetch tasks for this run (strictly hide MANAGER_ONLY from non-managers)
    const allTasks = await prisma.dailyTask.findMany({
      where: {
        dailyRunId: run.id,
        ...(!managerAccess ? { category: { not: TaskCategory.MANAGER_ONLY } } : {}),
        ...(departmentId ? { departmentId } : {}),
        ...(assigneeId ? { assigneeId } : {}),
        ...(category && Object.values(TaskCategory).includes(category as TaskCategory)
          ? { category: category as TaskCategory }
          : {}),
      },
      include: {
        department: { select: { id: true, code: true, name: true, color: true } },
        assignee: { select: { id: true, name: true, employeeCode: true } },
        inspectedBy: { select: { id: true, name: true } },
        issues: { where: { status: { not: IssueStatus.CLOSED } }, select: { id: true } },
        inspectionLogs: {
          orderBy: { createdAt: "desc" },
          take: 1,
          select: { note: true, createdAt: true },
        },
      },
      orderBy: [{ sortOrder: "asc" }, { roundNumber: "asc" }, { createdAt: "asc" }],
    });

    // Morning progress calculation (Section 7.4: exclude NOT_APPLICABLE from denominator; separate morning from intraday)
    const morningTasks = allTasks.filter((t) => t.category === TaskCategory.MORNING);
    const applicableMorning = morningTasks.filter(
      (t) => t.inspectionResult !== InspectionResult.NOT_APPLICABLE
    );
    const passedMorning = applicableMorning.filter(
      (t) => t.inspectionResult === InspectionResult.PASSED
    );

    const waitingReviewTasks = allTasks.filter((t) => t.workStatus === WorkStatus.WAITING_REVIEW);
    const overdueTasks = allTasks.filter((t) =>
      isTaskOverdue({
        runDate: run.runDate,
        targetTimeStr: t.targetTimeStr,
        workStatus: t.workStatus,
        inspectionResult: t.inspectionResult,
      })
    );

    // Intraday tasks grouped by parentTitle + roundNumber
    const intradayTasks = allTasks.filter((t) => t.category === TaskCategory.INTRADAY);
    const intradayMap = new Map<
      string,
      {
        key: string;
        parentTitle: string;
        roundNumber: number;
        total: number;
        passed: number;
        waitingReview: number;
        issueFound: number;
        isAdHoc: boolean;
      }
    >();

    for (const t of intradayTasks) {
      const key = `${t.parentTitle}__R${t.roundNumber}`;
      const existing = intradayMap.get(key) ?? {
        key,
        parentTitle: t.parentTitle,
        roundNumber: t.roundNumber,
        total: 0,
        passed: 0,
        waitingReview: 0,
        issueFound: 0,
        isAdHoc: t.isAdHoc,
      };
      if (t.inspectionResult !== InspectionResult.NOT_APPLICABLE) {
        existing.total += 1;
        if (t.inspectionResult === InspectionResult.PASSED) existing.passed += 1;
      }
      if (t.workStatus === WorkStatus.WAITING_REVIEW) existing.waitingReview += 1;
      if (t.inspectionResult === InspectionResult.ISSUE_FOUND) existing.issueFound += 1;
      intradayMap.set(key, existing);
    }

    // Temperature Meat stats for this date
    const activeMeatPoints = await prisma.inspectionPoint.findMany({
      where: { isActive: true, pointType: "MEAT_TABLE" },
      orderBy: { sortOrder: "asc" },
    });

    const tempReadings = await prisma.temperatureReading.findMany({
      where: { dailyRunId: run.id },
      include: {
        point: { select: { id: true, code: true, name: true, minTemp: true, maxTemp: true } },
        assignee: { select: { id: true, name: true } },
        recordedBy: { select: { id: true, name: true } },
      },
      orderBy: { recordedAt: "desc" },
    });

    const latestByPoint = new Map<string, (typeof tempReadings)[number]>();
    for (const r of tempReadings) {
      if (!latestByPoint.has(r.pointId)) {
        latestByPoint.set(r.pointId, r);
      }
    }

    const tempCheckedCount = activeMeatPoints.filter((p) => latestByPoint.has(p.id)).length;
    const tempOutOfRangeList = activeMeatPoints
      .map((p) => latestByPoint.get(p.id))
      .filter((r): r is (typeof tempReadings)[number] => Boolean(r && r.isOutOfRange));

    // Detailed per-cabinet Meat temperatures for LINE summary report
    const allMeatTemps = activeMeatPoints.map((p) => {
      const latest = latestByPoint.get(p.id) ?? null;
      return {
        id: p.id,
        sortOrder: p.sortOrder,
        name: p.name,
        minTemp: p.minTemp,
        maxTemp: p.maxTemp,
        tempCelsius: latest ? latest.tempCelsius : null,
        isOutOfRange: latest ? latest.isOutOfRange : false,
        recordedAt: latest ? latest.recordedAt : null,
      };
    });

    const formatReportTitle = (t: (typeof allTasks)[number]) => {
      if (t.inputType === "TEMPERATURE_GRID") {
        const base = t.title.replace(/โต๊ะ/g, "ตู้").replace(/\s*\(~?\d+\s*(โต๊ะ|ตู้)\)/g, "").trim();
        return `${base} (${activeMeatPoints.length} ตู้)`;
      }
      return t.title;
    };

    const morningTaskReport = morningTasks.map((t) => ({
      id: t.id,
      title: formatReportTitle(t),
      parentTitle: t.parentTitle,
      departmentName: t.department?.name ?? null,
      workStatus: t.workStatus,
      inspectionResult: t.inspectionResult,
      inspectedAt: t.inspectedAt,
      latestNote: t.inspectionLogs[0]?.note ?? null,
      reason: t.reason,
    }));

    const intradayTaskReport = intradayTasks.map((t) => ({
      id: t.id,
      title: t.title,
      parentTitle: t.parentTitle,
      roundNumber: t.roundNumber,
      departmentName: t.department?.name ?? null,
      workStatus: t.workStatus,
      inspectionResult: t.inspectionResult,
      inspectedAt: t.inspectedAt,
      latestNote: t.inspectionLogs[0]?.note ?? null,
      reason: t.reason,
    }));

    // Open issues (include open issues from any date up to runDate so unresolved issues never vanish!)
    const openIssues = await prisma.issue.findMany({
      where: {
        status: { not: IssueStatus.CLOSED },
        ...(departmentId ? { departmentId } : {}),
        ...(assigneeId ? { assigneeId } : {}),
      },
      include: {
        department: { select: { id: true, code: true, name: true, color: true } },
        assignee: { select: { id: true, name: true } },
        reportedBy: { select: { id: true, name: true } },
        dailyRun: { select: { runDate: true } },
      },
      orderBy: { reportedAt: "desc" },
    });

    // Department overview (always compute across all departments for quick filter cards)
    const departments = await prisma.department.findMany({
      orderBy: { sortOrder: "asc" },
    });
    const allRunTasksForDepts = await prisma.dailyTask.findMany({
      where: {
        dailyRunId: run.id,
        category: { not: TaskCategory.MANAGER_ONLY },
      },
      select: {
        departmentId: true,
        inspectionResult: true,
        workStatus: true,
        targetTimeStr: true,
      },
    });

    const deptSummary = departments.map((dept) => {
      const dTasks = allRunTasksForDepts.filter((t) => t.departmentId === dept.id);
      const applicable = dTasks.filter((t) => t.inspectionResult !== InspectionResult.NOT_APPLICABLE);
      const passed = applicable.filter((t) => t.inspectionResult === InspectionResult.PASSED);
      const waiting = dTasks.filter((t) => t.workStatus === WorkStatus.WAITING_REVIEW);
      const overdue = dTasks.filter((t) =>
        isTaskOverdue({
          runDate: run.runDate,
          targetTimeStr: t.targetTimeStr,
          workStatus: t.workStatus,
          inspectionResult: t.inspectionResult,
        })
      );
      const issuesCount = openIssues.filter((i) => i.departmentId === dept.id).length;

      return {
        ...dept,
        total: applicable.length,
        passed: passed.length,
        waitingReview: waiting.length,
        overdue: overdue.length,
        openIssues: issuesCount,
      };
    });

    // Unread notification count
    const unreadNotifications = await prisma.notification.count({
      where: {
        isRead: false,
        OR: [
          { userId: user.id },
          ...(canInspect(user) ? [{ userId: null }] : []),
        ],
      },
    });

    return NextResponse.json({
      run: {
        id: run.id,
        runDate: run.runDate,
        dutyUser: run.dutyUser,
        actingDutyUser: run.actingDutyUser,
        notes: run.notes,
      },
      kpis: {
        morningPassed: passedMorning.length,
        morningTotal: applicableMorning.length,
        tempChecked: tempCheckedCount,
        tempTotal: activeMeatPoints.length,
        tempOutOfRange: tempOutOfRangeList.length,
        waitingReview: waitingReviewTasks.length,
        overdue: overdueTasks.length,
        openIssues: openIssues.length,
      },
      overdueTasks: overdueTasks.slice(0, 12),
      waitingReviewTasks: waitingReviewTasks.slice(0, 12),
      tempOutOfRangeList,
      intradayRounds: Array.from(intradayMap.values()),
      openIssues: openIssues.slice(0, 15),
      deptSummary,
      morningTaskReport,
      intradayTaskReport,
      allMeatTemps,
      unreadNotifications,
    });
  } catch (err) {
    console.error("GET /api/dashboard error:", err);
    return NextResponse.json({ error: "ไม่สามารถโหลดข้อมูล Dashboard ได้" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user || !canInspect(user)) {
      return NextResponse.json({ error: "เฉพาะดิวตี้หรือผู้จัดการเท่านั้น" }, { status: 403 });
    }

    const body = await request.json();
    const { date, dutyUserId, actingDutyUserId, notes } = body as {
      date?: string;
      dutyUserId?: string | null;
      actingDutyUserId?: string | null;
      notes?: string | null;
    };

    const run = await ensureDailyRun(date);
    const updated = await prisma.dailyRun.update({
      where: { id: run.id },
      data: {
        ...(dutyUserId !== undefined ? { dutyUserId: dutyUserId || null } : {}),
        ...(actingDutyUserId !== undefined ? { actingDutyUserId: actingDutyUserId || null } : {}),
        ...(notes !== undefined ? { notes } : {}),
      },
      include: {
        dutyUser: { select: { id: true, name: true, employeeCode: true, roles: true } },
        actingDutyUser: { select: { id: true, name: true, employeeCode: true, roles: true } },
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: user.id,
        entityType: "DailyRun",
        entityId: run.id,
        action: "UPDATE_DUTY",
        summary: `อัปเดตผู้ดูแลหน้างานวันที่ ${run.runDate}`,
      },
    });

    return NextResponse.json({ run: updated });
  } catch (err) {
    console.error("PATCH /api/dashboard error:", err);
    return NextResponse.json({ error: "อัปเดตผู้ดูแลหน้างานไม่สำเร็จ" }, { status: 500 });
  }
}
