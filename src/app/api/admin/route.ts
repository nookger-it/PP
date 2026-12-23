import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser, isManager } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user || !isManager(user)) {
      return NextResponse.json(
        { error: "จำกัดสิทธิ์: เฉพาะแอดมินหรือผู้จัดการเท่านั้น" },
        { status: 403 }
      );
    }

    const [
      userCount,
      deptCount,
      pointCount,
      templateCount,
      dailyRuns,
      recentTemps,
      recentIssues,
      recentHandovers,
      recentSafeCounts,
      recentAudits,
      notifCount,
      auditCount,
      taskCount,
      inspLogCount,
      tempCount,
      issueCount,
      handoverCount,
      safeCount,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.department.count(),
      prisma.inspectionPoint.count(),
      prisma.checklistTemplate.count(),
      prisma.dailyRun.findMany({
        orderBy: { runDate: "desc" },
        take: 30,
        include: {
          dutyUser: { select: { id: true, name: true } },
          _count: {
            select: {
              tasks: true,
              tempReadings: true,
              issues: true,
              handovers: true,
              safeCountLogs: true,
            },
          },
        },
      }),
      prisma.temperatureReading.findMany({
        orderBy: { recordedAt: "desc" },
        take: 40,
        include: {
          point: { select: { id: true, name: true } },
          recordedBy: { select: { id: true, name: true } },
          dailyRun: { select: { runDate: true } },
        },
      }),
      prisma.issue.findMany({
        orderBy: { reportedAt: "desc" },
        take: 40,
        include: {
          department: { select: { id: true, name: true } },
          reportedBy: { select: { id: true, name: true } },
          dailyRun: { select: { runDate: true } },
        },
      }),
      prisma.handover.findMany({
        orderBy: { createdAt: "desc" },
        take: 30,
        include: {
          fromUser: { select: { id: true, name: true } },
          toUser: { select: { id: true, name: true } },
          dailyRun: { select: { runDate: true } },
        },
      }),
      prisma.safeCountLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 30,
        include: {
          manager: { select: { id: true, name: true } },
          actingDutyUser: { select: { id: true, name: true } },
          dailyRun: { select: { runDate: true } },
        },
      }),
      prisma.auditLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 50,
        include: {
          actor: { select: { id: true, name: true } },
        },
      }),
      prisma.notification.count(),
      prisma.auditLog.count(),
      prisma.dailyTask.count(),
      prisma.inspectionLog.count(),
      prisma.temperatureReading.count(),
      prisma.issue.count(),
      prisma.handover.count(),
      prisma.safeCountLog.count(),
    ]);

    return NextResponse.json({
      masterCounts: {
        users: userCount,
        departments: deptCount,
        points: pointCount,
        templates: templateCount,
      },
      historyCounts: {
        dailyRuns: dailyRuns.length,
        tasks: taskCount,
        inspectionLogs: inspLogCount,
        temperatures: tempCount,
        issues: issueCount,
        handovers: handoverCount,
        safeCounts: safeCount,
        notifications: notifCount,
        auditLogs: auditCount,
      },
      dailyRuns,
      recentTemps,
      recentIssues,
      recentHandovers,
      recentSafeCounts,
      recentAudits,
    });
  } catch (err) {
    console.error("GET /api/admin error:", err);
    return NextResponse.json({ error: "ไม่สามารถโหลดข้อมูลศูนย์แอดมินได้" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user || !isManager(user)) {
      return NextResponse.json(
        { error: "จำกัดสิทธิ์: เฉพาะแอดมินหรือผู้จัดการเท่านั้น" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { scope, id } = body as {
      scope:
        | "DAILY_RUN"
        | "TEMP_READING"
        | "ISSUE"
        | "HANDOVER"
        | "SAFE_COUNT"
        | "CLEAR_ALL_TEMPS"
        | "CLEAR_ALL_ISSUES"
        | "CLEAR_ALL_HANDOVERS"
        | "CLEAR_ALL_SAFE_COUNTS"
        | "CLEAR_NOTIFICATIONS"
        | "CLEAR_AUDIT_LOGS"
        | "RESET_ALL_HISTORY";
      id?: string;
    };

    if (scope === "DAILY_RUN" && id) {
      const target = await prisma.dailyRun.findUnique({ where: { id }, select: { runDate: true } });
      if (!target) {
        return NextResponse.json({ error: "ไม่พบข้อมูลวันที่นี้" }, { status: 404 });
      }
      await prisma.dailyRun.delete({ where: { id } });
      await prisma.auditLog.create({
        data: {
          actorId: user.id,
          entityType: "DailyRun",
          entityId: id,
          action: "ADMIN_DELETE_DAY",
          summary: `${user.name} ลบประวัติทั้งหมดของวันที่ ${target.runDate}`,
        },
      });
      return NextResponse.json({ ok: true, message: `ลบประวัติวันที่ ${target.runDate} เรียบร้อยแล้ว` });
    }

    if (scope === "TEMP_READING" && id) {
      // Unlink any issue referencing this reading before deleting
      await prisma.issue.updateMany({
        where: { temperatureReadingId: id },
        data: { temperatureReadingId: null },
      });
      await prisma.temperatureReading.delete({ where: { id } });
      await prisma.auditLog.create({
        data: {
          actorId: user.id,
          entityType: "TemperatureReading",
          entityId: id,
          action: "ADMIN_DELETE_TEMP",
          summary: `${user.name} ลบค่าบันทึกอุณหภูมิที่กรอกผิด/ทดสอบ`,
        },
      });
      return NextResponse.json({ ok: true, message: "ลบประวัติอุณหภูมิรายการนี้แล้ว" });
    }

    if (scope === "ISSUE" && id) {
      await prisma.issue.delete({ where: { id } });
      await prisma.auditLog.create({
        data: {
          actorId: user.id,
          entityType: "Issue",
          entityId: id,
          action: "ADMIN_DELETE_ISSUE",
          summary: `${user.name} ลบรายการปัญหาที่แจ้งผิด/ทดสอบ`,
        },
      });
      return NextResponse.json({ ok: true, message: "ลบรายการปัญหานี้แล้ว" });
    }

    if (scope === "HANDOVER" && id) {
      await prisma.handover.delete({ where: { id } });
      return NextResponse.json({ ok: true, message: "ลบประวัติการส่งต่องานรายการนี้แล้ว" });
    }

    if (scope === "SAFE_COUNT" && id) {
      await prisma.safeCountLog.delete({ where: { id } });
      return NextResponse.json({ ok: true, message: "ลบประวัตินับเซฟรายการนี้แล้ว" });
    }

    if (scope === "CLEAR_ALL_TEMPS") {
      await prisma.issue.updateMany({
        where: { temperatureReadingId: { not: null } },
        data: { temperatureReadingId: null },
      });
      const res = await prisma.temperatureReading.deleteMany({});
      return NextResponse.json({ ok: true, message: `ล้างประวัติอุณหภูมิทั้งหมดแล้ว (${res.count} รายการ)` });
    }

    if (scope === "CLEAR_ALL_ISSUES") {
      await prisma.issueLog.deleteMany({});
      const res = await prisma.issue.deleteMany({});
      return NextResponse.json({ ok: true, message: `ล้างรายการปัญหาทั้งหมดแล้ว (${res.count} รายการ)` });
    }

    if (scope === "CLEAR_ALL_HANDOVERS") {
      const res = await prisma.handover.deleteMany({});
      return NextResponse.json({ ok: true, message: `ล้างประวัติส่งต่องานทั้งหมดแล้ว (${res.count} รายการ)` });
    }

    if (scope === "CLEAR_ALL_SAFE_COUNTS") {
      const res = await prisma.safeCountLog.deleteMany({});
      return NextResponse.json({ ok: true, message: `ล้างประวัตินับเซฟทั้งหมดแล้ว (${res.count} รายการ)` });
    }

    if (scope === "CLEAR_NOTIFICATIONS") {
      const res = await prisma.notification.deleteMany({});
      return NextResponse.json({ ok: true, message: `ล้างการแจ้งเตือนทั้งหมดแล้ว (${res.count} รายการ)` });
    }

    if (scope === "CLEAR_AUDIT_LOGS") {
      const res = await prisma.auditLog.deleteMany({});
      return NextResponse.json({ ok: true, message: `ล้าง Audit Log ทั้งหมดแล้ว (${res.count} รายการ)` });
    }

    if (scope === "RESET_ALL_HISTORY") {
      await prisma.issueLog.deleteMany({});
      await prisma.issue.deleteMany({});
      await prisma.inspectionLog.deleteMany({});
      await prisma.temperatureReading.deleteMany({});
      await prisma.handover.deleteMany({});
      await prisma.safeCountLog.deleteMany({});
      await prisma.dailyTask.deleteMany({});
      const runs = await prisma.dailyRun.deleteMany({});
      await prisma.notification.deleteMany({});
      await prisma.auditLog.deleteMany({});

      return NextResponse.json({
        ok: true,
        message: `ล้างประวัติการทำงานทั้งหมดเรียบร้อยแล้ว (${runs.count} วัน) • ข้อมูลตั้งค่าหลักยังอยู่ครบ 100%`,
      });
    }

    return NextResponse.json({ error: "Scope ไม่ถูกต้อง" }, { status: 400 });
  } catch (err) {
    console.error("DELETE /api/admin error:", err);
    return NextResponse.json({ error: "ไม่สามารถลบข้อมูลได้" }, { status: 500 });
  }
}

