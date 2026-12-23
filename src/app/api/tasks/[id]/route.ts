import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canInspect, getSessionUser, isManager } from "@/lib/auth";
import {
  InspectionResult,
  IssueStatus,
  NotificationType,
  TaskCategory,
  WorkStatus,
} from "@prisma/client";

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
    const task = await prisma.dailyTask.findUnique({
      where: { id },
      include: { dailyRun: true },
    });

    if (!task) {
      return NextResponse.json({ error: "ไม่พบรายการงานนี้" }, { status: 404 });
    }

    if (task.category === TaskCategory.MANAGER_ONLY && !isManager(user)) {
      return NextResponse.json({ error: "งานนี้จำกัดสิทธิ์เฉพาะผู้จัดการ" }, { status: 403 });
    }

    const body = await request.json();
    const {
      action,
      note,
      reason,
      photoUrl,
      assigneeId,
      targetTimeStr,
      issueDescription,
      issueLocation,
      issueDueTimeStr,
    } = body as {
      action:
        | "START"
        | "UPDATE_NOTE"
        | "SUBMIT_DONE"
        | "PASS"
        | "RECHECK_PASS"
        | "ISSUE_FOUND"
        | "CANNOT_INSPECT"
        | "NOT_APPLICABLE"
        | "ASSIGN";
      note?: string;
      reason?: string;
      photoUrl?: string;
      assigneeId?: string | null;
      targetTimeStr?: string | null;
      issueDescription?: string;
      issueLocation?: string;
      issueDueTimeStr?: string;
    };

    const dutyAllowed = canInspect(user);

    // Staff actions
    if (action === "START") {
      const updated = await prisma.dailyTask.update({
        where: { id },
        data: {
          workStatus: WorkStatus.IN_PROGRESS,
          assigneeId: task.assigneeId ?? user.id,
        },
      });
      return NextResponse.json({ task: updated });
    }

    if (action === "UPDATE_NOTE") {
      const updated = await prisma.dailyTask.update({
        where: { id },
        data: {
          staffNote: note ?? task.staffNote,
          ...(photoUrl ? { evidencePhoto: photoUrl } : {}),
        },
      });
      return NextResponse.json({ task: updated });
    }

    if (action === "SUBMIT_DONE") {
      // CORE RULE: Staff submitting done goes to WAITING_REVIEW, NEVER auto-PASSED!
      const updated = await prisma.dailyTask.update({
        where: { id },
        data: {
          workStatus: WorkStatus.WAITING_REVIEW,
          staffNote: note !== undefined ? note : task.staffNote,
          ...(photoUrl ? { evidencePhoto: photoUrl } : {}),
          staffSubmittedAt: new Date(),
          staffSubmittedById: user.id,
        },
      });

      await prisma.notification.create({
        data: {
          userId: task.dailyRun.dutyUserId ?? null,
          type: NotificationType.WAITING_REVIEW,
          title: "พนักงานแจ้งทำเสร็จ รอตรวจยืนยัน",
          message: `${user.name} แจ้งเสร็จงาน: ${task.title}`,
          linkUrl: `/checklist?date=${task.dailyRun.runDate}&filter=WAITING_REVIEW`,
        },
      });

      await prisma.auditLog.create({
        data: {
          actorId: user.id,
          entityType: "DailyTask",
          entityId: id,
          action: "SUBMIT_DONE",
          summary: `${user.name} แจ้งทำเสร็จงาน "${task.title}" (เข้าสถานะรอตรวจ)`,
        },
      });

      return NextResponse.json({ task: updated });
    }

    // Duty / Manager actions
    if (!dutyAllowed) {
      return NextResponse.json(
        { error: "พนักงานไม่สามารถตรวจยืนยันแทนดิวตี้ได้" },
        { status: 403 }
      );
    }

    if (action === "ASSIGN") {
      const updated = await prisma.dailyTask.update({
        where: { id },
        data: {
          ...(assigneeId !== undefined ? { assigneeId: assigneeId || null } : {}),
          ...(targetTimeStr !== undefined ? { targetTimeStr: targetTimeStr || null } : {}),
        },
      });

      if (assigneeId) {
        await prisma.notification.create({
          data: {
            userId: assigneeId,
            type: NotificationType.ASSIGNED,
            title: "ได้รับมอบหมายงาน",
            message: `${task.title}${targetTimeStr ? ` (เป้าหมาย ${targetTimeStr})` : ""}`,
            linkUrl: `/checklist?date=${task.dailyRun.runDate}`,
          },
        });
      }

      return NextResponse.json({ task: updated });
    }

    if (action === "PASS" || action === "RECHECK_PASS") {
      const isRecheck =
        action === "RECHECK_PASS" || task.inspectionResult !== InspectionResult.UNCHECKED;

      const updated = await prisma.dailyTask.update({
        where: { id },
        data: {
          workStatus: WorkStatus.COMPLETED,
          inspectionResult: InspectionResult.PASSED,
          inspectedAt: new Date(),
          inspectedById: user.id,
          ...(photoUrl ? { evidencePhoto: photoUrl } : {}),
        },
      });

      await prisma.inspectionLog.create({
        data: {
          dailyTaskId: id,
          inspectorId: user.id,
          result: InspectionResult.PASSED,
          note: note?.trim() || (isRecheck ? "ตรวจซ้ำผ่าน" : "ตรวจผ่าน"),
          photoUrl: photoUrl || null,
          isRecheck,
        },
      });

      await prisma.auditLog.create({
        data: {
          actorId: user.id,
          entityType: "DailyTask",
          entityId: id,
          action,
          summary: `${user.name} ${isRecheck ? "ตรวจซ้ำผ่าน" : "ตรวจผ่าน"}: ${task.title}`,
        },
      });

      return NextResponse.json({ task: updated });
    }

    if (action === "CANNOT_INSPECT" || action === "NOT_APPLICABLE") {
      if (!reason?.trim()) {
        return NextResponse.json({ error: "กรุณาระบุเหตุผล" }, { status: 400 });
      }
      const resultEnum =
        action === "CANNOT_INSPECT"
          ? InspectionResult.CANNOT_INSPECT
          : InspectionResult.NOT_APPLICABLE;

      const updated = await prisma.dailyTask.update({
        where: { id },
        data: {
          inspectionResult: resultEnum,
          workStatus:
            action === "NOT_APPLICABLE" ? WorkStatus.COMPLETED : task.workStatus,
          reason: reason.trim(),
          inspectedAt: new Date(),
          inspectedById: user.id,
        },
      });

      await prisma.inspectionLog.create({
        data: {
          dailyTaskId: id,
          inspectorId: user.id,
          result: resultEnum,
          note: reason.trim(),
          isRecheck: task.inspectionResult !== InspectionResult.UNCHECKED,
        },
      });

      await prisma.auditLog.create({
        data: {
          actorId: user.id,
          entityType: "DailyTask",
          entityId: id,
          action,
          summary: `${user.name} ระบุ "${action === "CANNOT_INSPECT" ? "ตรวจไม่ได้" : "ไม่เกี่ยวข้อง"}": ${task.title} (${reason.trim()})`,
        },
      });

      return NextResponse.json({ task: updated });
    }

    if (action === "ISSUE_FOUND") {
      const desc = (issueDescription || note || "").trim();
      if (!desc) {
        return NextResponse.json({ error: "กรุณาระบุรายละเอียดปัญหาที่พบ" }, { status: 400 });
      }

      const updated = await prisma.dailyTask.update({
        where: { id },
        data: {
          inspectionResult: InspectionResult.ISSUE_FOUND,
          workStatus: WorkStatus.IN_PROGRESS,
          inspectedAt: new Date(),
          inspectedById: user.id,
          ...(assigneeId ? { assigneeId } : {}),
        },
      });

      await prisma.inspectionLog.create({
        data: {
          dailyTaskId: id,
          inspectorId: user.id,
          result: InspectionResult.ISSUE_FOUND,
          note: desc,
          photoUrl: photoUrl || null,
          isRecheck: task.inspectionResult !== InspectionResult.UNCHECKED,
        },
      });

      const issue = await prisma.issue.create({
        data: {
          dailyRunId: task.dailyRunId,
          dailyTaskId: id,
          departmentId: task.departmentId,
          locationNote: (issueLocation || task.locationLabel || task.title).trim(),
          description: desc,
          reportedById: user.id,
          assigneeId: assigneeId || task.assigneeId || null,
          dueTimeStr: issueDueTimeStr || null,
          status: IssueStatus.PENDING_FIX,
          beforePhoto: photoUrl || null,
          logs: {
            create: {
              actorId: user.id,
              status: IssueStatus.PENDING_FIX,
              note: `พบปัญหาจากรายการตรวจ: ${desc}`,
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
            title: "พบปัญหาและมอบหมายแก้ไข",
            message: `${issue.locationNote}: ${desc}`,
            linkUrl: `/issues`,
          },
        });
      }

      await prisma.auditLog.create({
        data: {
          actorId: user.id,
          entityType: "Issue",
          entityId: issue.id,
          action: "ISSUE_CREATED",
          summary: `${user.name} พบปัญหา "${desc}" ที่ ${issue.locationNote}`,
        },
      });

      return NextResponse.json({ task: updated, issue });
    }

    return NextResponse.json({ error: "Action ไม่ถูกต้อง" }, { status: 400 });
  } catch (err) {
    console.error("PATCH /api/tasks/[id] error:", err);
    return NextResponse.json({ error: "ไม่สามารถบันทึกผลตรวจได้" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user || !canInspect(user)) {
      return NextResponse.json({ error: "เฉพาะดิวตี้หรือผู้จัดการเท่านั้นที่ลบรายการออกจากตารางวันนี้ได้" }, { status: 403 });
    }

    const { id } = await context.params;
    const task = await prisma.dailyTask.findUnique({
      where: { id },
      include: { issues: { where: { status: { not: IssueStatus.CLOSED } }, select: { id: true } } },
    });

    if (!task) {
      return NextResponse.json({ error: "ไม่พบรายการนี้" }, { status: 404 });
    }
    if (task.issues.length > 0) {
      return NextResponse.json(
        { error: "ไม่สามารถลบรายการที่มีปัญหาค้างยังไม่ปิดได้" },
        { status: 400 }
      );
    }

    await prisma.dailyTask.delete({ where: { id } });

    await prisma.auditLog.create({
      data: {
        actorId: user.id,
        entityType: "DailyTask",
        entityId: id,
        action: "REMOVE_FROM_DAY",
        summary: `${user.name} นำรายการ "${task.title}" ออกจากตารางงานวันนี้`,
      },
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/tasks/[id] error:", err);
    return NextResponse.json({ error: "ลบรายการไม่สำเร็จ" }, { status: 500 });
  }
}
