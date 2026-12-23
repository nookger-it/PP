import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canInspect, getSessionUser, isManager } from "@/lib/auth";
import { InputType, RoleType, TaskCategory } from "@prisma/client";

export const dynamic = "force-dynamic";

const ALL_DEPT_TEMPLATE_PREFIXES: Record<string, string> = {
  T02_TRASH_BAG: "ใส่ถุงขยะ - ",
  T10_QUALITY_ALL: "คุณภาพสินค้า - ",
  T11_CLEANING: "ความสะอาด - ",
  T13_SMELL_CHECK: "ตรวจกลิ่น - ",
};

function shortDeptLabel(name: string): string {
  return name.replace(/\s*\([^)]*\)\s*/g, "").trim() || name.trim();
}

async function syncDepartmentToAllDeptTemplates(dept: { id: string; code: string; name: string }) {
  if (dept.code === "COMMON") return 0;
  const templates = await prisma.checklistTemplate.findMany({
    where: { code: { in: Object.keys(ALL_DEPT_TEMPLATE_PREFIXES) } },
    include: { subItems: { select: { departmentId: true, sortOrder: true } } },
  });
  let added = 0;
  const displayName = shortDeptLabel(dept.name);
  for (const tpl of templates) {
    const exists = tpl.subItems.some((s) => s.departmentId === dept.id);
    if (exists) continue;
    const maxSort = tpl.subItems.reduce((m, s) => Math.max(m, s.sortOrder), 0);
    const prefix = ALL_DEPT_TEMPLATE_PREFIXES[tpl.code] ?? `${tpl.title} - `;
    await prisma.checklistTemplateSubItem.create({
      data: {
        templateId: tpl.id,
        label: `${prefix}${displayName}`,
        departmentId: dept.id,
        sortOrder: maxSort + 1,
        isActive: true,
      },
    });
    added++;
  }
  return added;
}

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
            include: { department: { select: { id: true, name: true, color: true } } },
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

    // -------------------------------------------------------------------------
    // 0. DEPARTMENT: Create, Update (with auto-sync to all-dept templates), or Sync All
    // -------------------------------------------------------------------------
    if (entity === "SYNC_DEPARTMENTS") {
      const depts = await prisma.department.findMany({
        where: { code: { not: "COMMON" } },
        orderBy: { sortOrder: "asc" },
      });
      let totalAdded = 0;
      for (const d of depts) {
        totalAdded += await syncDepartmentToAllDeptTemplates(d);
      }
      return NextResponse.json({ ok: true, addedCount: totalAdded });
    }

    if (entity === "DEPARTMENT") {
      const { id, name, code, color, sortOrder, syncToTemplates } = body as {
        id?: string;
        name: string;
        code?: string;
        color?: string;
        sortOrder?: number;
        syncToTemplates?: boolean;
      };

      if (!name?.trim()) {
        return NextResponse.json({ error: "กรุณาระบุชื่อแผนก" }, { status: 400 });
      }

      if (id) {
        const before = await prisma.department.findUnique({ where: { id } });
        const updated = await prisma.department.update({
          where: { id },
          data: {
            name: name.trim(),
            ...(color ? { color } : {}),
            ...(sortOrder !== undefined ? { sortOrder: Number(sortOrder) } : {}),
          },
        });

        // Auto-update sub-item labels if the department was renamed
        if (before && before.name !== updated.name) {
          const oldShort = shortDeptLabel(before.name);
          const newShort = shortDeptLabel(updated.name);
          if (oldShort !== newShort) {
            const linkedSubs = await prisma.checklistTemplateSubItem.findMany({
              where: { departmentId: id },
            });
            for (const sub of linkedSubs) {
              if (sub.label.includes(oldShort)) {
                await prisma.checklistTemplateSubItem.update({
                  where: { id: sub.id },
                  data: { label: sub.label.replace(oldShort, newShort) },
                });
              }
            }
          }
        }

        return NextResponse.json({ department: updated });
      } else {
        const maxOrder = await prisma.department.aggregate({ _max: { sortOrder: true } });
        const nextOrder = (maxOrder._max.sortOrder ?? 0) + 1;
        const cleanCodeBase =
          code?.trim().replace(/[^a-zA-Z0-9_-]/g, "").toUpperCase() ||
          name
            .trim()
            .replace(/[^a-zA-Z0-9]/g, "")
            .toUpperCase()
            .slice(0, 10) ||
          `DEPT_${String(nextOrder).padStart(2, "0")}`;

        const exists = await prisma.department.findUnique({ where: { code: cleanCodeBase } });
        const finalCode = exists ? `${cleanCodeBase}_${Date.now().toString().slice(-3)}` : cleanCodeBase;

        const created = await prisma.department.create({
          data: {
            code: finalCode,
            name: name.trim(),
            color: color || "#0f766e",
            sortOrder: sortOrder ?? nextOrder,
          },
        });

        // Automatically add to all-department Checklist templates unless explicitly disabled
        let syncedTemplatesCount = 0;
        if (syncToTemplates !== false) {
          syncedTemplatesCount = await syncDepartmentToAllDeptTemplates(created);
        }

        return NextResponse.json({ department: created, syncedTemplatesCount });
      }
    }

    // -------------------------------------------------------------------------
    // 1. POINT (Meat Temperature Tables): Create or Update
    // -------------------------------------------------------------------------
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

      if (!name?.trim()) {
        return NextResponse.json({ error: "กรุณาระบุชื่อตู้/จุดตรวจ" }, { status: 400 });
      }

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
        const maxOrder = await prisma.inspectionPoint.aggregate({
          where: { pointType: "MEAT_TABLE" },
          _max: { sortOrder: true },
        });
        const nextOrder = (maxOrder._max.sortOrder ?? 0) + 1;
        const created = await prisma.inspectionPoint.create({
          data: {
            departmentId: meatDept.id,
            code: (code?.trim() || `MEAT-${String(nextOrder).padStart(2, "0")}-${Date.now().toString().slice(-3)}`).toUpperCase(),
            name: name.trim(),
            pointType: "MEAT_TABLE",
            minTemp: minTemp ?? 0,
            maxTemp: maxTemp ?? 4,
            sopNote: sopNote?.trim() || null,
            sortOrder: sortOrder ?? nextOrder,
            isActive: true,
          },
        });
        return NextResponse.json({ point: created });
      }
    }

    // -------------------------------------------------------------------------
    // 2. TEMPLATE (Checklist Templates): Create or Update
    // -------------------------------------------------------------------------
    if (entity === "TEMPLATE") {
      const {
        id,
        title,
        description,
        category,
        targetTimeStr,
        allowMultipleRounds,
        sortOrder,
        isActive,
        subItems,
      } = body as {
        id?: string;
        title: string;
        description?: string | null;
        category?: TaskCategory;
        targetTimeStr?: string | null;
        allowMultipleRounds?: boolean;
        sortOrder?: number;
        isActive?: boolean;
        subItems?: { label: string; departmentId?: string | null }[];
      };

      if (!title?.trim()) {
        return NextResponse.json({ error: "กรุณาระบุชื่อแม่แบบงาน" }, { status: 400 });
      }

      if (id) {
        const updated = await prisma.checklistTemplate.update({
          where: { id },
          data: {
            title: title.trim(),
            ...(description !== undefined ? { description: description?.trim() || null } : {}),
            ...(category && Object.values(TaskCategory).includes(category) ? { category } : {}),
            ...(targetTimeStr !== undefined ? { targetTimeStr: targetTimeStr?.trim() || null } : {}),
            ...(allowMultipleRounds !== undefined ? { allowMultipleRounds } : {}),
            ...(sortOrder !== undefined ? { sortOrder: Number(sortOrder) } : {}),
            ...(isActive !== undefined ? { isActive } : {}),
          },
        });
        return NextResponse.json({ template: updated });
      } else {
        const maxOrder = await prisma.checklistTemplate.aggregate({
          _max: { sortOrder: true },
        });
        const nextOrder = (maxOrder._max.sortOrder ?? 0) + 1;
        const cat =
          category && Object.values(TaskCategory).includes(category)
            ? category
            : TaskCategory.MORNING;

        const validSubs = (subItems ?? []).filter((s) => s.label?.trim());
        const created = await prisma.checklistTemplate.create({
          data: {
            code: `T_CUSTOM_${Date.now()}`,
            title: title.trim(),
            description: description?.trim() || null,
            category: cat,
            inputType: InputType.STANDARD,
            targetTimeStr: targetTimeStr?.trim() || null,
            allowMultipleRounds: Boolean(allowMultipleRounds) || cat === TaskCategory.INTRADAY,
            sortOrder: sortOrder ?? nextOrder,
            isActive: true,
            subItems: {
              create:
                validSubs.length > 0
                  ? validSubs.map((s, idx) => ({
                      label: s.label.trim(),
                      departmentId: s.departmentId || null,
                      sortOrder: idx + 1,
                    }))
                  : [
                      {
                        label: title.trim(),
                        departmentId: null,
                        sortOrder: 1,
                      },
                    ],
            },
          },
          include: { subItems: true },
        });
        return NextResponse.json({ template: created });
      }
    }

    // -------------------------------------------------------------------------
    // 3. SUBITEM (Checklist Points / Sub-items): Create or Update
    // -------------------------------------------------------------------------
    if (entity === "SUBITEM") {
      const { id, templateId, label, departmentId } = body as {
        id?: string;
        templateId?: string;
        label: string;
        departmentId?: string | null;
      };
      if (!label?.trim()) {
        return NextResponse.json({ error: "กรุณาระบุชื่อจุดที่จะทำ" }, { status: 400 });
      }
      if (id) {
        const updated = await prisma.checklistTemplateSubItem.update({
          where: { id },
          data: {
            label: label.trim(),
            ...(departmentId !== undefined ? { departmentId: departmentId || null } : {}),
          },
          include: { department: { select: { id: true, name: true, color: true } } },
        });
        return NextResponse.json({ subItem: updated });
      }
      if (!templateId) {
        return NextResponse.json({ error: "กรุณาระบุแม่แบบงาน" }, { status: 400 });
      }
      const maxSub = await prisma.checklistTemplateSubItem.aggregate({
        where: { templateId },
        _max: { sortOrder: true },
      });
      const created = await prisma.checklistTemplateSubItem.create({
        data: {
          templateId,
          label: label.trim(),
          departmentId: departmentId || null,
          sortOrder: (maxSub._max.sortOrder ?? 0) + 1,
          isActive: true,
        },
        include: { department: { select: { id: true, name: true, color: true } } },
      });
      return NextResponse.json({ subItem: created });
    }

    // -------------------------------------------------------------------------
    // 4. USER: Create or Update (Manager only)
    // -------------------------------------------------------------------------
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

      if (!name?.trim()) {
        return NextResponse.json({ error: "กรุณาระบุชื่อผู้ใช้งาน" }, { status: 400 });
      }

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
        const exists = await prisma.user.findUnique({
          where: { employeeCode: employeeCode.trim().toUpperCase() },
        });
        if (exists) {
          return NextResponse.json({ error: "รหัสพนักงานนี้มีอยู่ในระบบแล้ว" }, { status: 400 });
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

export async function DELETE(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user || !canInspect(user)) {
      return NextResponse.json({ error: "ไม่มีสิทธิ์ลบข้อมูลตั้งค่า" }, { status: 403 });
    }

    const body = await request.json();
    const { entity, id } = body as { entity: string; id: string };

    if (!entity || !id) {
      return NextResponse.json({ error: "ข้อมูลไม่ครบถ้วน" }, { status: 400 });
    }

    if (entity === "DEPARTMENT") {
      const linkedPoints = await prisma.inspectionPoint.count({
        where: { departmentId: id },
      });
      if (linkedPoints > 0) {
        return NextResponse.json(
          { error: `ไม่สามารถลบแผนกนี้ได้ เนื่องจากยังมีจุดตรวจอุณหภูมิผูกอยู่ ${linkedPoints} จุด` },
          { status: 400 }
        );
      }

      await prisma.user.updateMany({ where: { departmentId: id }, data: { departmentId: null } });
      await prisma.checklistTemplateSubItem.deleteMany({
        where: { departmentId: id },
      });
      await prisma.dailyTask.updateMany({ where: { departmentId: id }, data: { departmentId: null } });
      await prisma.issue.updateMany({ where: { departmentId: id }, data: { departmentId: null } });

      await prisma.department.delete({ where: { id } });
      return NextResponse.json({ ok: true });
    }

    if (entity === "POINT") {
      await prisma.inspectionPoint.delete({ where: { id } });
      return NextResponse.json({ ok: true });
    }

    if (entity === "TEMPLATE") {
      // Unlink existing daily tasks so historical/today tasks don't break on FK
      await prisma.dailyTask.updateMany({
        where: { templateId: id },
        data: { templateId: null },
      });
      await prisma.checklistTemplate.delete({ where: { id } });
      return NextResponse.json({ ok: true });
    }

    if (entity === "SUBITEM") {
      await prisma.checklistTemplateSubItem.delete({ where: { id } });
      return NextResponse.json({ ok: true });
    }

    if (entity === "USER") {
      if (!isManager(user)) {
        return NextResponse.json({ error: "เฉพาะผู้จัดการเท่านั้นที่ลบผู้ใช้งานได้" }, { status: 403 });
      }
      if (id === user.id) {
        return NextResponse.json(
          { error: "ไม่สามารถลบบัญชีที่กำลังใช้งานอยู่ได้" },
          { status: 400 }
        );
      }

      const target = await prisma.user.findUnique({ where: { id } });
      if (!target) {
        return NextResponse.json({ error: "ไม่พบผู้ใช้งานนี้" }, { status: 404 });
      }

      // Guard: never delete the last active MANAGER
      if (target.roles.includes(RoleType.MANAGER)) {
        const managerCount = await prisma.user.count({
          where: { isActive: true, roles: { has: RoleType.MANAGER } },
        });
        if (managerCount <= 1) {
          return NextResponse.json(
            { error: "ต้องเหลือผู้จัดการในระบบอย่างน้อย 1 คน" },
            { status: 400 }
          );
        }
      }

      // Safely reassign or nullify references to the current manager before deleting
      await prisma.dailyRun.updateMany({ where: { dutyUserId: id }, data: { dutyUserId: user.id } });
      await prisma.dailyRun.updateMany({ where: { actingDutyUserId: id }, data: { actingDutyUserId: null } });
      await prisma.dailyTask.updateMany({ where: { assigneeId: id }, data: { assigneeId: null } });
      await prisma.dailyTask.updateMany({ where: { staffSubmittedById: id }, data: { staffSubmittedById: null } });
      await prisma.dailyTask.updateMany({ where: { inspectedById: id }, data: { inspectedById: null } });
      await prisma.inspectionLog.updateMany({ where: { inspectorId: id }, data: { inspectorId: user.id } });
      await prisma.temperatureReading.updateMany({ where: { recordedById: id }, data: { recordedById: user.id } });
      await prisma.temperatureReading.updateMany({ where: { assigneeId: id }, data: { assigneeId: null } });
      await prisma.issue.updateMany({ where: { reportedById: id }, data: { reportedById: user.id } });
      await prisma.issue.updateMany({ where: { assigneeId: id }, data: { assigneeId: null } });
      await prisma.issue.updateMany({ where: { closedById: id }, data: { closedById: user.id } });
      await prisma.issueLog.updateMany({ where: { actorId: id }, data: { actorId: user.id } });
      await prisma.handover.updateMany({ where: { fromUserId: id }, data: { fromUserId: user.id } });
      await prisma.handover.updateMany({ where: { toUserId: id }, data: { toUserId: user.id } });
      await prisma.safeCountLog.updateMany({ where: { managerId: id }, data: { managerId: user.id } });
      await prisma.safeCountLog.updateMany({ where: { actingDutyUserId: id }, data: { actingDutyUserId: null } });
      await prisma.notification.deleteMany({ where: { userId: id } });
      await prisma.auditLog.updateMany({ where: { actorId: id }, data: { actorId: null } });

      await prisma.user.delete({ where: { id } });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Entity ไม่ถูกต้อง" }, { status: 400 });
  } catch (err) {
    console.error("DELETE /api/settings error:", err);
    return NextResponse.json({ error: "ลบรายการไม่สำเร็จ" }, { status: 500 });
  }
}
