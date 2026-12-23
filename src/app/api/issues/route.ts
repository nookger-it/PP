import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { ensureDailyRun } from "@/lib/daily-run";
import { IssueStatus, NotificationType } from "@prisma/client";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get("status") || "OPEN";
    const departmentId = searchParams.get("departmentId") || "";

    const whereClause = {
      ...(departmentId ? { departmentId } : {}),
      ...(statusParam === "OPEN"
        ? { status: { not: IssueStatus.CLOSED } }
        : statusParam === "ALL"
        ? {}
        : Object.values(IssueStatus).includes(statusParam as IssueStatus)
        ? { status: statusParam as IssueStatus }
        : {}),
    };

    const issues = await prisma.issue.findMany({
      where: whereClause,
      include: {
        dailyRun: { select: { runDate: true } },
        dailyTask: { select: { id: true, title: true, parentTitle: true } },
        department: { select: { id: true, code: true, name: true, color: true } },
        reportedBy: { select: { id: true, name: true } },
        assignee: { select: { id: true, name: true } },
        closedBy: { select: { id: true, name: true } },
        logs: {
          include: { actor: { select: { id: true, name: true } } },
          orderBy: { createdAt: "desc" },
        },
      },
      orderBy: [{ reportedAt: "desc" }],
      take: 100,
    });

    const openCounts = await prisma.issue.groupBy({
      by: ["status"],
      _count: { _all: true },
    });

    const countsMap: Record<string, number> = {
      PENDING_FIX: 0,
      FIXING: 0,
      WAITING_RECHECK: 0,
      CLOSED: 0,
    };
    for (const row of openCounts) {
      countsMap[row.status] = row._count._all;
    }

    return NextResponse.json({
      issues,
      counts: {
        ...countsMap,
        OPEN: countsMap.PENDING_FIX + countsMap.FIXING + countsMap.WAITING_RECHECK,
      },
    });
  } catch (err) {
    console.error("GET /api/issues error:", err);
    return NextResponse.json({ error: "ไม่สามารถโหลดรายการปัญหาได้" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
    }

    const body = await request.json();
    const {
      date,
      departmentId,
      locationNote,
      description,
      assigneeId,
      dueTimeStr,
      beforePhoto,
    } = body as {
      date?: string;
      departmentId?: string;
      locationNote: string;
      description: string;
      assigneeId?: string;
      dueTimeStr?: string;
      beforePhoto?: string;
    };

    if (!locationNote?.trim() || !description?.trim()) {
      return NextResponse.json({ error: "กรุณาระบุจุดที่พบและรายละเอียดปัญหา" }, { status: 400 });
    }

    const run = await ensureDailyRun(date);
    const issue = await prisma.issue.create({
      data: {
        dailyRunId: run.id,
        departmentId: departmentId || null,
        locationNote: locationNote.trim(),
        description: description.trim(),
        reportedById: user.id,
        assigneeId: assigneeId || null,
        dueTimeStr: dueTimeStr || null,
        beforePhoto: beforePhoto || null,
        status: IssueStatus.PENDING_FIX,
        logs: {
          create: {
            actorId: user.id,
            status: IssueStatus.PENDING_FIX,
            note: `แจ้งปัญหาใหม่: ${description.trim()}`,
            photoUrl: beforePhoto || null,
          },
        },
      },
    });

    if (assigneeId) {
      await prisma.notification.create({
        data: {
          userId: assigneeId,
          type: NotificationType.OPEN_ISSUE,
          title: "ได้รับมอบหมายแก้ไขปัญหา",
          message: `${locationNote.trim()}: ${description.trim()}`,
          linkUrl: `/issues`,
        },
      });
    }

    return NextResponse.json({ issue });
  } catch (err) {
    console.error("POST /api/issues error:", err);
    return NextResponse.json({ error: "ไม่สามารถสร้างรายการปัญหาได้" }, { status: 500 });
  }
}
