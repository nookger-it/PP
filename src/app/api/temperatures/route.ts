import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canInspect, getSessionUser } from "@/lib/auth";
import { ensureDailyRun } from "@/lib/daily-run";
import { InspectionResult, IssueStatus, NotificationType, WorkStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const dateParam = searchParams.get("date");
    const run = await ensureDailyRun(dateParam);

    // Active Meat tables in physical walk order
    const points = await prisma.inspectionPoint.findMany({
      where: { isActive: true, pointType: "MEAT_TABLE" },
      orderBy: { sortOrder: "asc" },
      include: {
        department: { select: { id: true, code: true, name: true } },
      },
    });

    // ONLY this date's readings — NEVER auto-copy yesterday's readings!
    const readings = await prisma.temperatureReading.findMany({
      where: { dailyRunId: run.id },
      include: {
        recordedBy: { select: { id: true, name: true } },
        assignee: { select: { id: true, name: true } },
      },
      orderBy: { recordedAt: "desc" },
    });

    const readingsByPoint = new Map<string, (typeof readings)>();
    for (const r of readings) {
      const arr = readingsByPoint.get(r.pointId) ?? [];
      arr.push(r);
      readingsByPoint.set(r.pointId, arr);
    }

    const rows = points.map((p) => {
      const history = readingsByPoint.get(p.id) ?? [];
      const latest = history[0] ?? null;
      return {
        point: p,
        latest,
        history,
      };
    });

    const checkedCount = rows.filter((r) => r.latest !== null).length;
    const outOfRangeCount = rows.filter((r) => r.latest?.isOutOfRange).length;

    return NextResponse.json({
      run: { id: run.id, runDate: run.runDate },
      summary: {
        total: points.length,
        checked: checkedCount,
        outOfRange: outOfRangeCount,
        inRange: checkedCount - outOfRangeCount,
      },
      rows,
    });
  } catch (err) {
    console.error("GET /api/temperatures error:", err);
    return NextResponse.json({ error: "ไม่สามารถโหลดข้อมูลอุณหภูมิได้" }, { status: 500 });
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
      pointId,
      tempCelsius,
      actionNote,
      assigneeId,
      createIssueIfOutOfRange,
    } = body as {
      date?: string;
      pointId: string;
      tempCelsius: number;
      actionNote?: string;
      assigneeId?: string;
      createIssueIfOutOfRange?: boolean;
    };

    if (!pointId || typeof tempCelsius !== "number" || Number.isNaN(tempCelsius)) {
      return NextResponse.json({ error: "กรุณากรอกค่าอุณหภูมิเป็นตัวเลข (°C)" }, { status: 400 });
    }

    const run = await ensureDailyRun(date);
    const point = await prisma.inspectionPoint.findUnique({ where: { id: pointId } });
    if (!point) {
      return NextResponse.json({ error: "ไม่พบจุดตรวจอุณหภูมินี้" }, { status: 404 });
    }

    const existingCount = await prisma.temperatureReading.count({
      where: { dailyRunId: run.id, pointId },
    });
    const isRecheck = existingCount > 0;

    const belowMin = point.minTemp !== null && tempCelsius < point.minTemp;
    const aboveMax = point.maxTemp !== null && tempCelsius > point.maxTemp;
    const isOutOfRange = belowMin || aboveMax;

    // Append-only: never overwrite earlier measurements!
    const reading = await prisma.temperatureReading.create({
      data: {
        dailyRunId: run.id,
        pointId,
        tempCelsius,
        minTempSnapshot: point.minTemp,
        maxTempSnapshot: point.maxTemp,
        isOutOfRange,
        isRecheck,
        actionNote: actionNote?.trim() || null,
        assigneeId: assigneeId || null,
        recordedById: user.id,
      },
      include: {
        recordedBy: { select: { id: true, name: true } },
        assignee: { select: { id: true, name: true } },
      },
    });

    // If out of range -> notify & create Issue so it stays tracked on Dashboard
    if (isOutOfRange) {
      const rangeStr =
        point.minTemp !== null && point.maxTemp !== null
          ? `${point.minTemp}–${point.maxTemp}°C`
          : "เกณฑ์ SOP";

      await prisma.notification.create({
        data: {
          userId: assigneeId || run.dutyUserId || null,
          type: NotificationType.TEMP_OUT_OF_RANGE,
          title: `อุณหภูมิผิดเกณฑ์: ${point.name}`,
          message: `วัดได้ ${tempCelsius}°C (เกณฑ์ ${rangeStr})${actionNote ? ` • ${actionNote}` : ""}`,
          linkUrl: `/temperature?date=${run.runDate}`,
        },
      });

      if (createIssueIfOutOfRange !== false) {
        const existingOpenIssue = await prisma.issue.findFirst({
          where: {
            dailyRunId: run.id,
            status: { not: IssueStatus.CLOSED },
            locationNote: point.name,
            temperatureReadingId: { not: null },
          },
        });

        if (!existingOpenIssue) {
          await prisma.issue.create({
            data: {
              dailyRunId: run.id,
              temperatureReadingId: reading.id,
              departmentId: point.departmentId,
              locationNote: point.name,
              description: `อุณหภูมิผิดเกณฑ์: วัดได้ ${tempCelsius}°C (เกณฑ์ ${rangeStr})${actionNote ? ` - ${actionNote}` : ""}`,
              reportedById: user.id,
              assigneeId: assigneeId || null,
              status: IssueStatus.PENDING_FIX,
              logs: {
                create: {
                  actorId: user.id,
                  status: IssueStatus.PENDING_FIX,
                  note: `บันทึกอุณหภูมิผิดเกณฑ์ ${tempCelsius}°C`,
                },
              },
            },
          });
        }
      }
    }

    // Sync T01_MEAT_TEMP daily task status cleanly
    const tempTask = await prisma.dailyTask.findFirst({
      where: {
        dailyRunId: run.id,
        template: { code: "T01_MEAT_TEMP" },
      },
    });
    if (tempTask) {
      const activePointsCount = await prisma.inspectionPoint.count({
        where: { isActive: true, pointType: "MEAT_TABLE" },
      });
      const latestReadings = await prisma.temperatureReading.findMany({
        where: { dailyRunId: run.id },
        orderBy: { recordedAt: "desc" },
      });
      const latestMap = new Map<string, (typeof latestReadings)[number]>();
      for (const r of latestReadings) {
        if (!latestMap.has(r.pointId)) latestMap.set(r.pointId, r);
      }
      const checkedAll = latestMap.size >= activePointsCount && activePointsCount > 0;
      const anyOut = Array.from(latestMap.values()).some((r) => r.isOutOfRange);

      if (checkedAll && !anyOut && canInspect(user)) {
        await prisma.dailyTask.update({
          where: { id: tempTask.id },
          data: {
            workStatus: WorkStatus.COMPLETED,
            inspectionResult: InspectionResult.PASSED,
            inspectedById: user.id,
            inspectedAt: new Date(),
          },
        });
      } else if (checkedAll && !canInspect(user)) {
        await prisma.dailyTask.update({
          where: { id: tempTask.id },
          data: {
            workStatus: WorkStatus.WAITING_REVIEW,
            staffSubmittedById: user.id,
            staffSubmittedAt: new Date(),
          },
        });
      } else if (anyOut) {
        await prisma.dailyTask.update({
          where: { id: tempTask.id },
          data: {
            workStatus: WorkStatus.IN_PROGRESS,
            inspectionResult: InspectionResult.ISSUE_FOUND,
          },
        });
      } else {
        await prisma.dailyTask.update({
          where: { id: tempTask.id },
          data: { workStatus: WorkStatus.IN_PROGRESS },
        });
      }
    }

    await prisma.auditLog.create({
      data: {
        actorId: user.id,
        entityType: "TemperatureReading",
        entityId: reading.id,
        action: isRecheck ? "TEMP_RECHECK" : "TEMP_RECORD",
        summary: `${point.name}: ${tempCelsius}°C (${isOutOfRange ? "ผิดเกณฑ์" : "อยู่ในเกณฑ์"})`,
      },
    });

    return NextResponse.json({ reading });
  } catch (err) {
    console.error("POST /api/temperatures error:", err);
    return NextResponse.json({ error: "บันทึกอุณหภูมิไม่สำเร็จ" }, { status: 500 });
  }
}
