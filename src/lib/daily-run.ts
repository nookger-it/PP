import { prisma } from "@/lib/prisma";
import { getTodayBangkok } from "@/lib/date";
import { RoleType, TaskCategory } from "@prisma/client";

export async function ensureDailyRun(dateParam?: string | null) {
  const runDate =
    dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
      ? dateParam
      : getTodayBangkok();

  let run = await prisma.dailyRun.findUnique({
    where: { runDate },
    include: {
      dutyUser: { select: { id: true, name: true, employeeCode: true, roles: true } },
      actingDutyUser: { select: { id: true, name: true, employeeCode: true, roles: true } },
    },
  });

  if (!run) {
    // Pick default active duty user
    const defaultDuty = await prisma.user.findFirst({
      where: { isActive: true, roles: { has: RoleType.DUTY } },
      orderBy: { employeeCode: "asc" },
    });

    run = await prisma.dailyRun.create({
      data: {
        runDate,
        dutyUserId: defaultDuty?.id ?? null,
      },
      include: {
        dutyUser: { select: { id: true, name: true, employeeCode: true, roles: true } },
        actingDutyUser: { select: { id: true, name: true, employeeCode: true, roles: true } },
      },
    });
  }

  // Check if tasks have already been generated for this run
  const existingTaskCount = await prisma.dailyTask.count({
    where: { dailyRunId: run.id },
  });

  if (existingTaskCount === 0) {
    const templates = await prisma.checklistTemplate.findMany({
      where: { isActive: true },
      include: {
        subItems: {
          where: { isActive: true },
          orderBy: { sortOrder: "asc" },
        },
      },
      orderBy: { sortOrder: "asc" },
    });

    const staffByDept = await prisma.user.findMany({
      where: { isActive: true, roles: { has: RoleType.STAFF } },
      select: { id: true, departmentId: true, roles: true },
    });

    const pickDefaultAssignee = (deptId: string | null, category: TaskCategory) => {
      if (staffByDept.length === 1) {
        return staffByDept[0].id;
      }
      if (category === TaskCategory.MANAGER_ONLY) {
        const mgr = staffByDept.find((u) => u.roles.includes(RoleType.MANAGER));
        return mgr?.id ?? null;
      }
      if (!deptId) return null;
      const pureStaff = staffByDept.find(
        (u) => u.departmentId === deptId && !u.roles.includes(RoleType.MANAGER) && !u.roles.includes(RoleType.DUTY)
      );
      return pureStaff?.id ?? null;
    };

    const tasksToCreate: {
      dailyRunId: string;
      templateId: string;
      parentTitle: string;
      title: string;
      description: string | null;
      departmentId: string | null;
      locationLabel: string | null;
      category: TaskCategory;
      inputType: typeof templates[number]["inputType"];
      roundNumber: number;
      requiresReview: boolean;
      assigneeId: string | null;
      targetTimeStr: string | null;
      sortOrder: number;
    }[] = [];

    let orderCounter = 1;
    for (const tpl of templates) {
      if (tpl.subItems.length > 0) {
        for (const sub of tpl.subItems) {
          tasksToCreate.push({
            dailyRunId: run.id,
            templateId: tpl.id,
            parentTitle: tpl.title,
            title: sub.label,
            description: tpl.description,
            departmentId: sub.departmentId,
            locationLabel: sub.label,
            category: tpl.category,
            inputType: tpl.inputType,
            roundNumber: 1,
            requiresReview: tpl.requiresReview,
            assigneeId: pickDefaultAssignee(sub.departmentId, tpl.category),
            targetTimeStr: tpl.targetTimeStr,
            sortOrder: orderCounter++,
          });
        }
      } else {
        tasksToCreate.push({
          dailyRunId: run.id,
          templateId: tpl.id,
          parentTitle: tpl.title,
          title: tpl.title,
          description: tpl.description,
          departmentId: null,
          locationLabel: null,
          category: tpl.category,
          inputType: tpl.inputType,
          roundNumber: 1,
          requiresReview: tpl.requiresReview,
          assigneeId: pickDefaultAssignee(null, tpl.category),
          targetTimeStr: tpl.targetTimeStr,
          sortOrder: orderCounter++,
        });
      }
    }

    if (tasksToCreate.length > 0) {
      await prisma.dailyTask.createMany({ data: tasksToCreate });
    }
  }

  return run;
}
