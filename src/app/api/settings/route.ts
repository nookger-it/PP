import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canInspect, getSessionUser, isManager } from "@/lib/auth";
import { RoleType } from "@prisma/client";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user || !canInspect(user)) {
      return NextResponse.json({ error: "เฉพาะดิวตี้หรือผู้จัดการเท่านั้น" }, { status: 403 });
    }

    const [departments, points, templates, users] = await Promise.all([
      prisma.department.findMany({ orderBy: { sortOrder: "asc" } }),
      prisma.inspectionPoint.findMany({
        where: { pointType: "MEAT_TABLE" },
        orderBy: { sortOrder: "asc" },
      }),
      prisma.checklistTemplate.findMany({
        orderBy: { sortOrder: "asc" },
        include: {
          subItems: {
            include: { department: { select: { id: true, name: true } } },
            orderBy: { sortOrder: "asc" },
          },
        },
      }),
      prisma.user.findMany({
        orderBy: { employeeCode: "asc" },
        select: {
          id: true,
          name: true,
          employeeCode: true,
          roles: true,
          departmentId: true,
          isActive: true,
          department: { select: { id: true, name: true } },
        },
      }),
    ]);

    return NextResponse.json({ departments, points, templates, users });
  } catch (err) {
    console.error("GET /api/settings error:", err);
    return NextResponse.json({ error: "ไม่สามารถโหลดหน้าตั้งค่าได้" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user || !canInspect(user)) {
      return NextResponse.json({ error: "ไม่มีสิทธิ์ตั้งค่าระบบ" }, { status: 403 });
    }

    const body = await request.json();
    const { entity } = body as { entity: string };

    if (entity === "POINT") {
      const { id, code, name, minTemp, maxTemp, sopNote, sortOrder, isActive } = body as {
        id?: string;
        code?: string;
        name: string;
        minTemp?: number | null;
        maxTemp?: number | null;
        sopNote?: string | null;
        sortOrder?: number;
        isActive?: boolean;
      };

      const meatDept = await prisma.department.findUnique({ where: { code: "MEAT" } });
      if (!meatDept) {
        return NextResponse.json({ error: "ไม่พบแผนก Meat" }, { status: 400 });
      }

      if (id) {
        const updated = await prisma.inspectionPoint.update({
          where: { id },
          data: {
            name: name.trim(),
            minTemp: minTemp ?? null,
            maxTemp: maxTemp ?? null,
            sopNote: sopNote?.trim() || null,
            ...(sortOrder !== undefined ? { sortOrder: Number(sortOrder) } : {}),
            ...(isActive !== undefined ? { isActive } : {}),
          },
        });
        return NextResponse.json({ point: updated });
      } else {
        const count = await prisma.inspectionPoint.count({ where: { pointType: "MEAT_TABLE" } });
        const nextNum = String(count + 1).padStart(2, "0");
        const created = await prisma.inspectionPoint.create({
          data: {
            departmentId: meatDept.id,
            code: (code?.trim() || `MEAT-${nextNum}-${Date.now().toString().slice(-3)}`).toUpperCase(),
            name: name.trim(),
            pointType: "MEAT_TABLE",
            minTemp: minTemp ?? 0,
            maxTemp: maxTemp ?? 4,
            sopNote: sopNote?.trim() || null,
            sortOrder: sortOrder ?? count + 1,
            isActive: true,
          },
        });
        return NextResponse.json({ point: created });
      }
    }

    if (entity === "TEMPLATE") {
      const { id, title, targetTimeStr, isActive } = body as {
        id: string;
        title?: string;
        targetTimeStr?: string | null;
        isActive?: boolean;
      };

      const updated = await prisma.checklistTemplate.update({
        where: { id },
        data: {
          ...(title ? { title: title.trim() } : {}),
          ...(targetTimeStr !== undefined ? { targetTimeStr: targetTimeStr?.trim() || null } : {}),
          ...(isActive !== undefined ? { isActive } : {}),
        },
      });
      return NextResponse.json({ template: updated });
    }

    if (entity === "USER") {
      if (!isManager(user)) {
        return NextResponse.json({ error: "เฉพาะผู้จัดการเท่านั้นที่จัดการผู้ใช้งานและสิทธิ์ได้" }, { status: 403 });
      }

      const { id, name, employeeCode, pin, roles, departmentId, isActive } = body as {
        id?: string;
        name: string;
        employeeCode?: string;
        pin?: string;
        roles: RoleType[];
        departmentId?: string | null;
        isActive?: boolean;
      };

      if (id) {
        const updated = await prisma.user.update({
          where: { id },
          data: {
            name: name.trim(),
            roles: roles.length > 0 ? roles : [RoleType.STAFF],
            departmentId: departmentId || null,
            ...(pin?.trim() ? { pin: pin.trim() } : {}),
            ...(isActive !== undefined ? { isActive } : {}),
          },
        });
        return NextResponse.json({ user: updated });
      } else {
        if (!employeeCode?.trim() || !pin?.trim()) {
          return NextResponse.json({ error: "กรุณาระบุรหัสพนักงานและรหัส PIN" }, { status: 400 });
        }
        const created = await prisma.user.create({
          data: {
            name: name.trim(),
            employeeCode: employeeCode.trim().toUpperCase(),
            pin: pin.trim(),
            roles: roles.length > 0 ? roles : [RoleType.STAFF],
            departmentId: departmentId || null,
            isActive: true,
          },
        });
        return NextResponse.json({ user: created });
      }
    }

    return NextResponse.json({ error: "Entity ไม่ถูกต้อง" }, { status: 400 });
  } catch (err) {
    console.error("POST /api/settings error:", err);
    return NextResponse.json({ error: "บันทึกการตั้งค่าไม่สำเร็จ" }, { status: 500 });
  }
}
