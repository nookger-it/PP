import { prisma } from "@/lib/prisma";
import { getTodayBangkok } from "@/lib/date";
import { RoleType } from "@prisma/client";

/**
 * Ensures a DailyRun record exists for the given Bangkok date (YYYY-MM-DD).
 * Does NOT auto-generate all templates — users choose which tasks to add for today
 * via the "เลือกสร้างตารางงานวันนี้" (Daily Schedule Builder) on the Checklist page.
 */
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

  return run;
}
