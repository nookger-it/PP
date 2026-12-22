import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canInspect, getSessionUser } from "@/lib/auth";
import { IssueStatus, NotificationType } from "@prisma/client";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
    }

    const { id } = await context.params;
    const issue = await prisma.issue.findUnique({
      where: { id },
      include: { dailyRun: true },
    });
    if (!issue) {
      return NextResponse.json({ error: "ไม่พบรายการปัญหานี้" }, { status: 404 });
    }

    const body = await request.json();
    const { action, note, photoUrl, assigneeId, dueTimeStr } = body as {
      action: "START_FIX" | "SUBMIT_FIX" | "CLOSE" | "REJECT_FIX" | "REASSIGN";
      note?: string;
      photoUrl?: string;
      assigneeId?: string | null;
      dueTimeStr?: string | null;
    };

    if (action === "START_FIX") {
      const updated = await prisma.issue.update({
        where: { id },
        data: {
          status: IssueStatus.FIXING,
          assigneeId: issue.assigneeId ?? user.id,
          logs: {
            create: {
              actorId: user.id,
              status: IssueStatus.FIXING,
              note: note?.trim() || "เริ่มดำเนินการแก้ไข",
            },
          },
        },
      });
      return NextResponse.json({ issue: updated });
    }

    if (action === "SUBMIT_FIX") {
      const updated = await prisma.issue.update({
        where: { id },
        data: {
          status: IssueStatus.WAITING_RECHECK,
          fixNote: note?.trim() || issue.fixNote,
          ...(photoUrl ? { afterPhoto: photoUrl } : {}),
          fixedAt: new Date(),
          logs: {
            create: {
              actorId: user.id,
              status: IssueStatus.WAITING_RECHECK,
              note: note?.trim() || "แก้ไขเสร็จแล้ว รอดิวตี้ตรวจซ้ำ",
              photoUrl: photoUrl || null,
            },
          },
        },
      });

      await prisma.notification.create({
        data: {
          userId: issue.dailyRun.dutyUserId ?? null,
          type: NotificationType.WAITING_REVIEW,
          title: "แก้ไขปัญหาเสร็จ รอตรวจซ้ำ",
          message: `${user.name} แจ้งแก้ปัญหาที่ ${issue.locationNote} เสร็จแล้ว`,
          linkUrl: `/issues`,
        },
      });

      return NextResponse.json({ issue: updated });
    }

    // Duty / Manager actions only
    if (!canInspect(user)) {
      return NextResponse.json(
        { error: "การปิดปัญหาหรือส่งกลับต้องดำเนินการโดยดิวตี้หรือผู้จัดการ" },
        { status: 403 }
      );
    }

    if (action === "CLOSE") {
      const updated = await prisma.issue.update({
        where: { id },
        data: {
          status: IssueStatus.CLOSED,
          closedById: user.id,
          closedAt: new Date(),
          ...(photoUrl ? { afterPhoto: photoUrl } : {}),
          logs: {
            create: {
              actorId: user.id,
              status: IssueStatus.CLOSED,
              note: note?.trim() || "ดิวตี้ตรวจซ้ำยืนยันปิดปัญหาเรียบร้อย",
              photoUrl: photoUrl || null,
            },
          },
        },
      });

      await prisma.auditLog.create({
        data: {
          actorId: user.id,
          entityType: "Issue",
          entityId: id,
          action: "ISSUE_CLOSED",
          summary: `${user.name} ตรวจยืนยันปิดปัญหาที่ ${issue.locationNote}`,
        },
      });

      return NextResponse.json({ issue: updated });
    }

    if (action === "REJECT_FIX") {
      const updated = await prisma.issue.update({
        where: { id },
        data: {
          status: IssueStatus.PENDING_FIX,
          logs: {
            create: {
              actorId: user.id,
              status: IssueStatus.PENDING_FIX,
              note: note?.trim() || "ตรวจซ้ำยังไม่ผ่าน ส่งกลับให้แก้ไขเพิ่มเติม",
              photoUrl: photoUrl || null,
            },
          },
        },
      });

      if (issue.assigneeId) {
        await prisma.notification.create({
          data: {
            userId: issue.assigneeId,
            type: NotificationType.OPEN_ISSUE,
            title: "ส่งกลับแก้ไขเพิ่มเติม",
            message: `${issue.locationNote}: ${note?.trim() || "ยังไม่ผ่านการตรวจซ้ำ"}`,
            linkUrl: `/issues`,
          },
        });
      }

      return NextResponse.json({ issue: updated });
    }

    if (action === "REASSIGN") {
      const updated = await prisma.issue.update({
        where: { id },
        data: {
          ...(assigneeId !== undefined ? { assigneeId: assigneeId || null } : {}),
          ...(dueTimeStr !== undefined ? { dueTimeStr: dueTimeStr || null } : {}),
        },
      });
      return NextResponse.json({ issue: updated });
    }

    return NextResponse.json({ error: "Action ไม่ถูกต้อง" }, { status: 400 });
  } catch (err) {
    console.error("PATCH /api/issues/[id] error:", err);
    return NextResponse.json({ error: "ไม่สามารถอัปเดตสถานะปัญหาได้" }, { status: 500 });
  }
}
