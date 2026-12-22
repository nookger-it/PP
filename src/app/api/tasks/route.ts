import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canInspect, getSessionUser, isManager } from "@/lib/auth";
import { ensureDailyRun } from "@/lib/daily-run";
import { isTaskOverdue } from "@/lib/date";
import { InspectionResult, IssueStatus, NotificationType, TaskCategory, WorkStatus } from "@prisma/client";

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const dateParam = searchParams.get("date");
    const category = searchParams.get("category") || "";
    const departmentId = searchParams.get("departmentId") || "";
    const filter = searchParams.get("filter") || "ALL";
    const search = (searchParams.get("search") || "").trim().toLowerCase();

    const run = await ensureDailyRun(dateParam);
    const managerAccess = isManager(user);

    const tasks = await prisma.dailyTask.findMany({
      where: {
        dailyRunId: run.id,
        ...(!managerAccess ? { category: { not: TaskCategory.MANAGER_ONLY } } : {}),
        ...(category && Object.values(TaskCategory).includes(category as TaskCategory)
          ? { category: category as TaskCategory }
          : {}),
        ...(departmentId ? { departmentId } : {}),
      },
      include: {
        department: { select: { id: true, code: true, name: true, color: true } },
        assignee: { select: { id: true, name: true, employeeCode: true } },
        staffSubmittedBy: { select: { id: true, name: true } },
        inspectedBy: { select: { id: true, name: true } },
        inspectionLogs: {
          include: { inspector: { select: { id: true, name: true } } },
          orderBy: { createdAt: "desc" },
          take: 10,
        },
        issues: {
          include: {
            assignee: { select: { id: true, name: true } },
          },
          orderBy: { reportedAt: "desc" },
        },
      },
      orderBy: [{ sortOrder: "asc" }, { roundNumber: "desc" }, { createdAt: "asc" }],
    });

    const enriched = tasks.map((t) => ({
      ...t,
      isOverdue: isTaskOverdue({
        runDate: run.runDate,
        targetTimeStr: t.targetTimeStr,
        workStatus: t.workStatus,
        inspectionResult: t.inspectionResult,
      }),
      openIssueCount: t.issues.filter((i) => i.status !== IssueStatus.CLOSED).length,
    }));

    const filtered = enriched.filter((t) => {
      if (search) {
        const hay = `${t.parentTitle} ${t.title} ${t.locationLabel ?? ""} ${t.department?.name ?? ""} ${t.assignee?.name ?? ""}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      switch (filter) {
        case "MY_TASKS":
          return t.assigneeId === user.id || (user.departmentId && t.departmentId === user.departmentId);
        case "NOT_STARTED":
          return t.workStatus === WorkStatus.NOT_STARTED && t.inspectionResult === InspectionResult.UNCHECKED;
        case "IN_PROGRESS":
          return t.workStatus === WorkStatus.IN_PROGRESS;
        case "WAITING_REVIEW":
          return t.workStatus === WorkStatus.WAITING_REVIEW;
        case "OVERDUE":
          return t.isOverdue;
        case "ISSUE_FOUND":
          return t.inspectionResult === InspectionResult.ISSUE_FOUND || t.openIssueCount > 0;
        default:
          return true;
      }
    });

    const intradayTemplates = await prisma.checklistTemplate.findMany({
      where: { isActive: true, allowMultipleRounds: true },
      orderBy: { sortOrder: "asc" },
      select: { id: true, code: true, title: true },
    });

    return NextResponse.json({
      run: {
        id: run.id,
        runDate: run.runDate,
        dutyUser: run.dutyUser,
        actingDutyUser: run.actingDutyUser,
      },
      tasks: filtered,
      counts: {
        all: enriched.length,
        myTasks: enriched.filter(
          (t) => t.assigneeId === user.id || (user.departmentId && t.departmentId === user.departmentId)
        ).length,
        notStarted: enriched.filter(
          (t) => t.workStatus === WorkStatus.NOT_STARTED && t.inspectionResult === InspectionResult.UNCHECKED
        ).length,
        inProgress: enriched.filter((t) => t.workStatus === WorkStatus.IN_PROGRESS).length,
        waitingReview: enriched.filter((t) => t.workStatus === WorkStatus.WAITING_REVIEW).length,
        overdue: enriched.filter((t) => t.isOverdue).length,
        issueFound: enriched.filter(
          (t) => t.inspectionResult === InspectionResult.ISSUE_FOUND || t.openIssueCount > 0
        ).length,
      },
      intradayTemplates,
    });
  } catch (err) {
    console.error("GET /api/tasks error:", err);
    return NextResponse.json({ error: "ไม่สามารถโหลดรายการ Checklist ได้" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user || !canInspect(user)) {
      return NextResponse.json({ error: "เฉพาะดิวตี้หรือผู้จัดการเท่านั้นที่สร้างงานเพิ่มได้" }, { status: 403 });
    }

    const body = await request.json();
    const {
      date,
      mode,
      templateId,
      title,
      description,
      departmentId,
      locationLabel,
      assigneeId,
      targetTimeStr,
    } = body as {
      date?: string;
      mode: "NEW_ROUND" | "AD_HOC";
      templateId?: string;
      title?: string;
      description?: string;
      departmentId?: string;
      locationLabel?: string;
      assigneeId?: string;
      targetTimeStr?: string;
    };

    const run = await ensureDailyRun(date);

    if (mode === "NEW_ROUND") {
      if (!templateId) {
        return NextResponse.json({ error: "กรุณาเลือกงานระหว่างวันที่ต้องการสร้างรอบใหม่" }, { status: 400 });
      }
      const tpl = await prisma.checklistTemplate.findUnique({
        where: { id: templateId },
        include: { subItems: { where: { isActive: true }, orderBy: { sortOrder: "asc" } } },
      });
      if (!tpl) {
        return NextResponse.json({ error: "ไม่พบแม่แบบงานนี้" }, { status: 404 });
      }

      const maxRoundAgg = await prisma.dailyTask.aggregate({
        where: { dailyRunId: run.id, templateId: tpl.id },
        _max: { roundNumber: true },
      });
      const nextRound = (maxRoundAgg._max.roundNumber ?? 0) + 1;

      const maxSortAgg = await prisma.dailyTask.aggregate({
        where: { dailyRunId: run.id },
        _max: { sortOrder: true },
      });
      let nextSort = (maxSortAgg._max.sortOrder ?? 100) + 1;

      const items =
        tpl.subItems.length > 0
          ? tpl.subItems.map((s) => ({
              dailyRunId: run.id,
              templateId: tpl.id,
              parentTitle: tpl.title,
              title: `${s.label} (รอบที่ ${nextRound})`,
              description: tpl.description,
              departmentId: s.departmentId,
              locationLabel: s.label,
              category: TaskCategory.INTRADAY,
              inputType: tpl.inputType,
              roundNumber: nextRound,
              isAdHoc: false,
              requiresReview: tpl.requiresReview,
              assigneeId: assigneeId || null,
              targetTimeStr: targetTimeStr || null,
              sortOrder: nextSort++,
            }))
          : [
              {
                dailyRunId: run.id,
                templateId: tpl.id,
                parentTitle: tpl.title,
                title: `${tpl.title} (รอบที่ ${nextRound})`,
                description: tpl.description,
                departmentId: departmentId || null,
                locationLabel: locationLabel || null,
                category: TaskCategory.INTRADAY,
                inputType: tpl.inputType,
                roundNumber: nextRound,
                isAdHoc: false,
                requiresReview: tpl.requiresReview,
                assigneeId: assigneeId || null,
                targetTimeStr: targetTimeStr || null,
                sortOrder: nextSort++,
              },
            ];

      await prisma.dailyTask.createMany({ data: items });

      await prisma.auditLog.create({
        data: {
          actorId: user.id,
          entityType: "DailyRun",
          entityId: run.id,
          action: "CREATE_INTRADAY_ROUND",
          summary: `สร้างรอบที่ ${nextRound} สำหรับ "${tpl.title}"`,
        },
      });

      return NextResponse.json({ ok: true, roundNumber: nextRound, count: items.length });
    }

    // AD_HOC intraday task
    if (!title?.trim()) {
      return NextResponse.json({ error: "กรุณาระบุชื่องานเพิ่มเติม" }, { status: 400 });
    }

    const maxSortAgg = await prisma.dailyTask.aggregate({
      where: { dailyRunId: run.id },
      _max: { sortOrder: true },
    });

    const created = await prisma.dailyTask.create({
      data: {
        dailyRunId: run.id,
        parentTitle: "งานเพิ่มเติมระหว่างวัน",
        title: title.trim(),
        description: description?.trim() || null,
        departmentId: departmentId || null,
        locationLabel: locationLabel?.trim() || null,
        category: TaskCategory.INTRADAY,
        roundNumber: 1,
        isAdHoc: true,
        requiresReview: true,
        assigneeId: assigneeId || null,
        targetTimeStr: targetTimeStr || null,
        sortOrder: (maxSortAgg._max.sortOrder ?? 100) + 1,
      },
    });

    if (assigneeId) {
      await prisma.notification.create({
        data: {
          userId: assigneeId,
          type: NotificationType.ASSIGNED,
          title: "ได้รับมอบหมายงานระหว่างวัน",
          message: `${created.title}${locationLabel ? ` (${locationLabel})` : ""}`,
          linkUrl: `/checklist?date=${run.runDate}`,
        },
      });
    }

    await prisma.auditLog.create({
      data: {
        actorId: user.id,
        entityType: "DailyTask",
        entityId: created.id,
        action: "CREATE_ADHOC_TASK",
        summary: `สร้างงานเพิ่มเติม: ${created.title}`,
      },
    });

    return NextResponse.json({ task: created });
  } catch (err) {
    console.error("POST /api/tasks error:", err);
    return NextResponse.json({ error: "สร้างรายการงานไม่สำเร็จ" }, { status: 500 });
  }
}
