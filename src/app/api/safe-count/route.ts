import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser, isManager } from "@/lib/auth";
import { ensureDailyRun } from "@/lib/daily-run";
import { InspectionResult, SafeCountStatus, WorkStatus } from "@prisma/client";

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user || !isManager(user)) {
      return NextResponse.json(
        { error: "จำกัดสิทธิ์: เฉพาะผู้จัดการเท่านั้นที่เข้าถึงงานนับเซฟได้" },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const dateParam = searchParams.get("date");
    const run = await ensureDailyRun(dateParam);

    const logs = await prisma.safeCountLog.findMany({
      where: { dailyRunId: run.id },
      include: {
        manager: { select: { id: true, name: true } },
        actingDutyUser: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      run: {
        id: run.id,
        runDate: run.runDate,
        dutyUser: run.dutyUser,
        actingDutyUser: run.actingDutyUser,
      },
      logs,
    });
  } catch (err) {
    console.error("GET /api/safe-count error:", err);
    return NextResponse.json({ error: "ไม่สามารถโหลดข้อมูลนับเซฟได้" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user || !isManager(user)) {
      return NextResponse.json(
        { error: "จำกัดสิทธิ์: เฉพาะผู้จัดการเท่านั้น" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { date, action, logId, actingDutyUserId, note } = body as {
      date?: string;
      action: "START" | "COMPLETE";
      logId?: string;
      actingDutyUserId?: string | null;
      note?: string;
    };

    const run = await ensureDailyRun(date);

    if (action === "START") {
      const log = await prisma.safeCountLog.create({
        data: {
          dailyRunId: run.id,
          managerId: user.id,
          actingDutyUserId: actingDutyUserId || null,
          status: SafeCountStatus.IN_PROGRESS,
          startedAt: new Date(),
          note: note?.trim() || null,
        },
        include: {
          manager: { select: { id: true, name: true } },
          actingDutyUser: { select: { id: true, name: true } },
        },
      });

      // Floor staff only see who is acting duty right now — not safe count details!
      if (actingDutyUserId) {
        await prisma.dailyRun.update({
          where: { id: run.id },
          data: { actingDutyUserId },
        });
      }

      // Sync manager-only checklist item T20_SAFE_COUNT
      await prisma.dailyTask.updateMany({
        where: { dailyRunId: run.id, template: { code: "T20_SAFE_COUNT" } },
        data: { workStatus: WorkStatus.IN_PROGRESS },
      });

      return NextResponse.json({ log });
    }

    if (action === "COMPLETE" && logId) {
      const log = await prisma.safeCountLog.update({
        where: { id: logId },
        data: {
          status: SafeCountStatus.COMPLETED,
          completedAt: new Date(),
          ...(note !== undefined ? { note: note.trim() || null } : {}),
        },
        include: {
          manager: { select: { id: true, name: true } },
          actingDutyUser: { select: { id: true, name: true } },
        },
      });

      // Clear acting duty override when manager returns
      await prisma.dailyRun.update({
        where: { id: run.id },
        data: { actingDutyUserId: null },
      });

      await prisma.dailyTask.updateMany({
        where: { dailyRunId: run.id, template: { code: "T20_SAFE_COUNT" } },
        data: {
          workStatus: WorkStatus.COMPLETED,
          inspectionResult: InspectionResult.PASSED,
          inspectedById: user.id,
          inspectedAt: new Date(),
        },
      });

      return NextResponse.json({ log });
    }

    return NextResponse.json({ error: "ข้อมูลไม่ครบถ้วน" }, { status: 400 });
  } catch (err) {
    console.error("POST /api/safe-count error:", err);
    return NextResponse.json({ error: "บันทึกงานนับเซฟไม่สำเร็จ" }, { status: 500 });
  }
}
