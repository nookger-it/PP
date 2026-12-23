import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canInspect, getSessionUser, isManager } from "@/lib/auth";
import { ensureDailyRun } from "@/lib/daily-run";
import { getTodayBangkok, isTaskOverdue } from "@/lib/date";
import {
  InspectionResult,
  IssueStatus,
  NotificationType,
  RoleType,
  TaskCategory,
  WorkStatus,
} from "@prisma/client";

export const dynamic = "force-dynamic";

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

    // Live active Meat cabinet count & today's checked progress (always synced with Settings!)
    const activeMeatPoints = await prisma.inspectionPoint.findMany({
      where: { isActive: true, pointType: "MEAT_TABLE" },
      select: { id: true },
    });
    const activeMeatIdSet = new Set(activeMeatPoints.map((p) => p.id));
    const meatReadings = await prisma.temperatureReading.findMany({
      where: { dailyRunId: run.id },
      orderBy: { recordedAt: "desc" },
      select: { pointId: true, isOutOfRange: true },
    });
    const latestMeatByPoint = new Map<string, boolean>();
    for (const r of meatReadings) {
      if (activeMeatIdSet.has(r.pointId) && !latestMeatByPoint.has(r.pointId)) {
        latestMeatByPoint.set(r.pointId, r.isOutOfRange);
      }
    }
    const meatTempSummary = {
      total: activeMeatPoints.length,
      checked: latestMeatByPoint.size,
      outOfRange: Array.from(latestMeatByPoint.values()).filter(Boolean).length,
    };

    const formatTempLabel = (raw: string) => {
      const base = raw
        .replace(/โต๊ะ/g, "ตู้")
        .replace(/\s*\(~?\d+\s*(โต๊ะ|ตู้)\)/g, "")
        .trim();
      return `${base} (${meatTempSummary.total} ตู้)`;
    };

    const enriched = tasks.map((t) => ({
      ...t,
      title: t.inputType === "TEMPERATURE_GRID" ? formatTempLabel(t.title) : t.title,
      parentTitle:
        t.inputType === "TEMPERATURE_GRID"
          ? t.parentTitle.replace(/โต๊ะ/g, "ตู้")
          : t.parentTitle,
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

    // All active templates + subItems for the Daily Schedule Builder ("เลือกสร้างตารางงานวันนี้")
    const allTemplates = await prisma.checklistTemplate.findMany({
      where: {
        isActive: true,
        ...(!managerAccess ? { category: { not: TaskCategory.MANAGER_ONLY } } : {}),
      },
      include: {
        subItems: {
          where: { isActive: true },
          include: {
            department: { select: { id: true, code: true, name: true, color: true } },
          },
          orderBy: { sortOrder: "asc" },
        },
      },
      orderBy: { sortOrder: "asc" },
    });

    // Check which template/subItems are already in this date's run (unfiltered)
    const allTodayTasks = await prisma.dailyTask.findMany({
      where: { dailyRunId: run.id },
      select: { id: true, templateId: true, title: true, locationLabel: true, workStatus: true, inspectionResult: true },
    });

    const existingKeys = new Set(
      allTodayTasks.map((t) => `${t.templateId ?? ""}::${t.locationLabel ?? t.title}`)
    );

    const templatesForBuilder = allTemplates.map((tpl) => ({
      id: tpl.id,
      code: tpl.code,
      title: tpl.inputType === "TEMPERATURE_GRID" ? tpl.title.replace(/โต๊ะ/g, "ตู้") : tpl.title,
      description:
        tpl.inputType === "TEMPERATURE_GRID" && tpl.description
          ? tpl.description.replace(/โต๊ะ/g, "ตู้")
          : tpl.description,
      category: tpl.category,
      inputType: tpl.inputType,
      targetTimeStr: tpl.targetTimeStr,
      allowMultipleRounds: tpl.allowMultipleRounds,
      sortOrder: tpl.sortOrder,
      subItems: tpl.subItems.map((s) => ({
        id: s.id,
        label: tpl.inputType === "TEMPERATURE_GRID" ? formatTempLabel(s.label) : s.label,
        departmentId: s.departmentId,
        department: s.department,
        alreadyAdded: existingKeys.has(`${tpl.id}::${s.label}`),
      })),
    }));

    const intradayTemplates = allTemplates
      .filter((t) => t.allowMultipleRounds)
      .map((t) => ({ id: t.id, code: t.code, title: t.title }));

    // Check if there is a previous day with tasks to copy from
    const prevRunWithTasks = await prisma.dailyRun.findFirst({
      where: {
        runDate: { lt: run.runDate },
        tasks: { some: {} },
      },
      orderBy: { runDate: "desc" },
      select: { runDate: true },
    });

    // Upcoming 7-day schedule summary (today + next 6 days) for Advance Scheduling UI
    const todayStr = getTodayBangkok();
    const [ty, tm, td] = todayStr.split("-").map(Number);
    const upcomingDates = Array.from({ length: 7 }, (_, i) => {
      const dt = new Date(Date.UTC(ty, tm - 1, td + i, 12, 0, 0));
      return dt.toISOString().slice(0, 10);
    });

    const upcomingRuns = await prisma.dailyRun.findMany({
      where: { runDate: { in: upcomingDates } },
      select: {
        runDate: true,
        _count: { select: { tasks: true } },
      },
    });
    const countByDate = new Map(upcomingRuns.map((r) => [r.runDate, r._count.tasks]));
    const upcomingSchedule = upcomingDates.map((d) => ({
      date: d,
      taskCount: countByDate.get(d) ?? 0,
    }));

    return NextResponse.json({
      run: {
        id: run.id,
        runDate: run.runDate,
        dutyUser: run.dutyUser,
        actingDutyUser: run.actingDutyUser,
      },
      totalTasksInDay: allTodayTasks.length,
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
      templatesForBuilder,
      previousRunDate: prevRunWithTasks?.runDate ?? null,
      upcomingSchedule,
      meatTempSummary,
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
      return NextResponse.json({ error: "เฉพาะดิวตี้หรือผู้จัดการเท่านั้นที่สร้างงานได้" }, { status: 403 });
    }

    const body = await request.json();
    const {
      date,
      dates,
      mode,
      templateId,
      title,
      description,
      departmentId,
      locationLabel,
      assigneeId,
      targetTimeStr,
      selections,
    } = body as {
      date?: string;
      dates?: string[];
      mode: "BUILD_DAY" | "COPY_PREVIOUS" | "CLEAR_UNSTARTED" | "NEW_ROUND" | "AD_HOC";
      templateId?: string;
      title?: string;
      description?: string;
      departmentId?: string;
      locationLabel?: string;
      assigneeId?: string;
      targetTimeStr?: string;
      selections?: {
        templateId: string;
        subItemIds?: string[];
        targetTimeStr?: string | null;
      }[];
    };

    const targetDates = Array.from(
      new Set(
        (dates && dates.length > 0 ? dates : [date || getTodayBangkok()]).filter((d) =>
          /^\d{4}-\d{2}-\d{2}$/.test(d)
        )
      )
    ).sort();

    const run = await ensureDailyRun(targetDates[0] ?? date);
    const managerAccess = isManager(user);

    const activeUsers = await prisma.user.findMany({
      where: { isActive: true, roles: { has: RoleType.STAFF } },
      select: { id: true, departmentId: true, roles: true },
    });

    const pickDefaultAssignee = (deptId: string | null, cat: TaskCategory) => {
      if (activeUsers.length === 1) return activeUsers[0].id;
      if (cat === TaskCategory.MANAGER_ONLY) {
        return activeUsers.find((u) => u.roles.includes(RoleType.MANAGER))?.id ?? user.id;
      }
      if (!deptId) return user.id;
      const match = activeUsers.find(
        (u) =>
          u.departmentId === deptId &&
          !u.roles.includes(RoleType.MANAGER) &&
          !u.roles.includes(RoleType.DUTY)
      );
      return match?.id ?? user.id;
    };

    // -----------------------------------------------------------------------
    // MODE 1: BUILD_DAY — Pick templates & points for 1 day OR multiple future days at once
    // -----------------------------------------------------------------------
    if (mode === "BUILD_DAY") {
      if (!selections || selections.length === 0) {
        return NextResponse.json({ error: "กรุณาเลือกอย่างน้อย 1 จุดเพื่อสร้างตารางงาน" }, { status: 400 });
      }
      if (targetDates.length === 0) {
        return NextResponse.json({ error: "กรุณาเลือกวันที่อย่างน้อย 1 วัน" }, { status: 400 });
      }

      const tplIds = selections.map((s) => s.templateId);
      const templates = await prisma.checklistTemplate.findMany({
        where: {
          id: { in: tplIds },
          isActive: true,
          ...(!managerAccess ? { category: { not: TaskCategory.MANAGER_ONLY } } : {}),
        },
        include: {
          subItems: { where: { isActive: true }, orderBy: { sortOrder: "asc" } },
        },
        orderBy: { sortOrder: "asc" },
      });

      const selMap = new Map(selections.map((s) => [s.templateId, s]));
      let totalCreated = 0;

      for (const targetDate of targetDates) {
        const dayRun = await ensureDailyRun(targetDate);
        const existingTasks = await prisma.dailyTask.findMany({
          where: { dailyRunId: dayRun.id },
          select: { templateId: true, title: true, locationLabel: true, sortOrder: true },
        });

        const existingKeys = new Set(
          existingTasks.map((t) => `${t.templateId ?? ""}::${t.locationLabel ?? t.title}`)
        );

        let sortCounter =
          existingTasks.reduce((max, t) => Math.max(max, t.sortOrder), 0) + 1;

        const toCreate: {
          dailyRunId: string;
          templateId: string;
          parentTitle: string;
          title: string;
          description: string | null;
          departmentId: string | null;
          locationLabel: string | null;
          category: TaskCategory;
          inputType: (typeof templates)[number]["inputType"];
          roundNumber: number;
          isAdHoc: boolean;
          requiresReview: boolean;
          assigneeId: string | null;
          targetTimeStr: string | null;
          sortOrder: number;
        }[] = [];

        for (const tpl of templates) {
          const sel = selMap.get(tpl.id);
          const overrideTime =
            sel?.targetTimeStr !== undefined ? sel.targetTimeStr || null : tpl.targetTimeStr;

          if (tpl.subItems.length > 0) {
            const chosenSubs =
              sel?.subItemIds && sel.subItemIds.length > 0
                ? tpl.subItems.filter((s) => sel.subItemIds!.includes(s.id))
                : tpl.subItems;

            for (const sub of chosenSubs) {
              const key = `${tpl.id}::${sub.label}`;
              if (existingKeys.has(key)) continue;
              existingKeys.add(key);

              toCreate.push({
                dailyRunId: dayRun.id,
                templateId: tpl.id,
                parentTitle: tpl.title,
                title: sub.label,
                description: tpl.description,
                departmentId: sub.departmentId,
                locationLabel: sub.label,
                category: tpl.category,
                inputType: tpl.inputType,
                roundNumber: 1,
                isAdHoc: false,
                requiresReview: tpl.requiresReview,
                assigneeId: pickDefaultAssignee(sub.departmentId, tpl.category),
                targetTimeStr: overrideTime,
                sortOrder: sortCounter++,
              });
            }
          } else {
            const key = `${tpl.id}::${tpl.title}`;
            if (existingKeys.has(key)) continue;
            existingKeys.add(key);

            toCreate.push({
              dailyRunId: dayRun.id,
              templateId: tpl.id,
              parentTitle: tpl.title,
              title: tpl.title,
              description: tpl.description,
              departmentId: null,
              locationLabel: null,
              category: tpl.category,
              inputType: tpl.inputType,
              roundNumber: 1,
              isAdHoc: false,
              requiresReview: tpl.requiresReview,
              assigneeId: pickDefaultAssignee(null, tpl.category),
              targetTimeStr: overrideTime,
              sortOrder: sortCounter++,
            });
          }
        }

        if (toCreate.length > 0) {
          await prisma.dailyTask.createMany({ data: toCreate });
          totalCreated += toCreate.length;
          await prisma.auditLog.create({
            data: {
              actorId: user.id,
              entityType: "DailyRun",
              entityId: dayRun.id,
              action: "BUILD_DAILY_CHECKLIST",
              summary: `เลือกสร้างตารางงานวันที่ ${dayRun.runDate} จำนวน ${toCreate.length} จุด`,
            },
          });
        }
      }

      return NextResponse.json({
        ok: true,
        datesCount: targetDates.length,
        dates: targetDates,
        createdCount: totalCreated,
      });
    }

    // -----------------------------------------------------------------------
    // MODE 2: COPY_PREVIOUS — Copy structure (fresh status!) to 1 or multiple target dates
    // -----------------------------------------------------------------------
    if (mode === "COPY_PREVIOUS") {
      const prevRun = await prisma.dailyRun.findFirst({
        where: {
          runDate: { lt: targetDates[0] ?? run.runDate },
          tasks: { some: {} },
        },
        orderBy: { runDate: "desc" },
        include: {
          tasks: {
            where: {
              roundNumber: 1,
              ...(!managerAccess ? { category: { not: TaskCategory.MANAGER_ONLY } } : {}),
            },
            orderBy: { sortOrder: "asc" },
          },
        },
      });

      if (!prevRun || prevRun.tasks.length === 0) {
        return NextResponse.json({ error: "ยังไม่มีตารางงานจากวันก่อนหน้าให้คัดลอก" }, { status: 404 });
      }

      let totalCreated = 0;
      for (const targetDate of targetDates) {
        const dayRun = await ensureDailyRun(targetDate);
        const existingTasks = await prisma.dailyTask.findMany({
          where: { dailyRunId: dayRun.id },
          select: { templateId: true, title: true, locationLabel: true, sortOrder: true },
        });
        const existingKeys = new Set(
          existingTasks.map((t) => `${t.templateId ?? ""}::${t.locationLabel ?? t.title}`)
        );
        let sortCounter =
          existingTasks.reduce((max, t) => Math.max(max, t.sortOrder), 0) + 1;

        const toCreate = prevRun.tasks
          .filter((t) => {
            const key = `${t.templateId ?? ""}::${t.locationLabel ?? t.title}`;
            if (existingKeys.has(key)) return false;
            existingKeys.add(key);
            return true;
          })
          .map((t) => ({
            dailyRunId: dayRun.id,
            templateId: t.templateId,
            parentTitle: t.parentTitle,
            title: t.title,
            description: t.description,
            departmentId: t.departmentId,
            locationLabel: t.locationLabel,
            category: t.category,
            inputType: t.inputType,
            roundNumber: 1,
            isAdHoc: t.isAdHoc,
            requiresReview: t.requiresReview,
            assigneeId: pickDefaultAssignee(t.departmentId, t.category),
            targetTimeStr: t.targetTimeStr,
            sortOrder: sortCounter++,
          }));

        if (toCreate.length > 0) {
          await prisma.dailyTask.createMany({ data: toCreate });
          totalCreated += toCreate.length;
        }
      }

      return NextResponse.json({
        ok: true,
        copiedFrom: prevRun.runDate,
        datesCount: targetDates.length,
        dates: targetDates,
        createdCount: totalCreated,
      });
    }

    // -----------------------------------------------------------------------
    // MODE 3: CLEAR_UNSTARTED — Remove only untouched tasks from today so user can re-pick
    // -----------------------------------------------------------------------
    if (mode === "CLEAR_UNSTARTED") {
      const deleted = await prisma.dailyTask.deleteMany({
        where: {
          dailyRunId: run.id,
          workStatus: WorkStatus.NOT_STARTED,
          inspectionResult: InspectionResult.UNCHECKED,
          inspectionLogs: { none: {} },
          issues: { none: {} },
        },
      });
      return NextResponse.json({ ok: true, deletedCount: deleted.count });
    }

    // -----------------------------------------------------------------------
    // MODE 4: NEW_ROUND — Intraday multi-round without deleting prior rounds
    // -----------------------------------------------------------------------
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
              assigneeId: assigneeId || pickDefaultAssignee(s.departmentId, TaskCategory.INTRADAY),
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
                assigneeId: assigneeId || user.id,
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

    // -----------------------------------------------------------------------
    // MODE 5: AD_HOC — Custom spot task for today
    // -----------------------------------------------------------------------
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
        assigneeId: assigneeId || user.id,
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
