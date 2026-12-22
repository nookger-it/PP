import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canInspect, getSessionUser } from "@/lib/auth";
import { ensureDailyRun } from "@/lib/daily-run";
import { InspectionResult, IssueStatus, NotificationType, TaskCategory } from "@prisma/client";

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const dateParam = searchParams.get("date");
    const run = await ensureDailyRun(dateParam);

    const unfinishedTasks = await prisma.dailyTask.findMany({
      where: {
        dailyRunId: run.id,
        category: { not: TaskCategory.MANAGER_ONLY },
        inspectionResult: {
          notIn: [InspectionResult.PASSED, InspectionResult.NOT_APPLICABLE],
        },
      },
      include: {
        department: { select: { id: true, name: true, color: true } },
        assignee: { select: { id: true, name: true } },
      },
      orderBy: { sortOrder: "asc" },
    });

    const openIssues = await prisma.issue.findMany({
      where: { status: { not: IssueStatus.CLOSED } },
      include: {
        department: { select: { id: true, name: true, color: true } },
        assignee: { select: { id: true, name: true } },
        dailyRun: { select: { runDate: true } },
      },
      orderBy: { reportedAt: "desc" },
    });

    const handovers = await prisma.handover.findMany({
      where: { dailyRunId: run.id },
      include: {
        fromUser: { select: { id: true, name: true } },
        toUser: { select: { id: true, name: true } },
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
      unfinishedTasks,
      openIssues,
      handovers,
    });
  } catch (err) {
    console.error("GET /api/handover error:", err);
    return NextResponse.json({ error: "ไม่สามารถโหลดข้อมูลการส่งต่องานได้" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user || !canInspect(user)) {
      return NextResponse.json({ error: "เฉพาะดิวตี้หรือผู้จัดการเท่านั้น" }, { status: 403 });
    }

    const body = await request.json();
    const { date, toUserId, note, setAsActingOnly } = body as {
      date?: string;
      toUserId: string;
      note: string;
      setAsActingOnly?: boolean;
    };

    if (!toUserId || !note?.trim()) {
      return NextResponse.json({ error: "กรุณาระบุผู้รับมอบงานและหมายเหตุส่งต่อ" }, { status: 400 });
    }

    const run = await ensureDailyRun(date);

    const unfinishedTaskCount = await prisma.dailyTask.count({
      where: {
        dailyRunId: run.id,
        category: { not: TaskCategory.MANAGER_ONLY },
        inspectionResult: {
          notIn: [InspectionResult.PASSED, InspectionResult.NOT_APPLICABLE],
        },
      },
    });

    const openIssueCount = await prisma.issue.count({
      where: { status: { not: IssueStatus.CLOSED } },
    });

    const handover = await prisma.handover.create({
      data: {
        dailyRunId: run.id,
        fromUserId: user.id,
        toUserId,
        note: note.trim(),
        unfinishedTaskCount,
        openIssueCount,
      },
      include: {
        fromUser: { select: { id: true, name: true } },
        toUser: { select: { id: true, name: true } },
      },
    });

    // Update current duty / acting duty without removing any tasks or open issues
    await prisma.dailyRun.update({
      where: { id: run.id },
      data: setAsActingOnly
        ? { actingDutyUserId: toUserId }
        : { dutyUserId: toUserId, actingDutyUserId: null },
    });

    await prisma.notification.create({
      data: {
        userId: toUserId,
        type: NotificationType.ASSIGNED,
        title: "ได้รับส่งต่องานค้าง",
        message: `${user.name} ส่งต่องานค้าง ${unfinishedTaskCount} รายการ และปัญหาค้าง ${openIssueCount} รายการ`,
        linkUrl: `/handover?date=${run.runDate}`,
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: user.id,
        entityType: "Handover",
        entityId: handover.id,
        action: "HANDOVER_CREATED",
        summary: `${user.name} ส่งต่องานให้ ${handover.toUser.name} (งานค้าง ${unfinishedTaskCount}, ปัญหา ${openIssueCount})`,
      },
    });

    return NextResponse.json({ handover });
  } catch (err) {
    console.error("POST /api/handover error:", err);
    return NextResponse.json({ error: "บันทึกการส่งต่องานไม่สำเร็จ" }, { status: 500 });
  }
}
