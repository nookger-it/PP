"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Settings,
  Thermometer,
  ClipboardList,
  Users,
  Layers,
  Plus,
  Save,
  Trash2,
  ShieldAlert,
  X,
} from "lucide-react";
import type { RoleType, TaskCategory } from "@prisma/client";
import { useApp } from "@/components/AppContext";
import { RoleBadges } from "@/components/StatusBadges";

type PointDTO = {
  id: string;
  code: string;
  name: string;
  minTemp: number | null;
  maxTemp: number | null;
  sopNote: string | null;
  sortOrder: number;
  isActive: boolean;
};

type SubItemDTO = {
  id: string;
  label: string;
  departmentId: string | null;
  department: { id: string; name: string; color?: string } | null;
};

type TemplateDTO = {
  id: string;
  code: string;
  title: string;
  description: string | null;
  category: TaskCategory;
  targetTimeStr: string | null;
  allowMultipleRounds: boolean;
  sortOrder: number;
  isActive: boolean;
  subItems: SubItemDTO[];
};

type UserAdminDTO = {
  id: string;
  name: string;
  employeeCode: string;
  roles: RoleType[];
  departmentId: string | null;
  isActive: boolean;
  department: { id: string; name: string } | null;
};

type DeptAdminDTO = {
  id: string;
  code: string;
  name: string;
  color: string;
  sortOrder: number;
};

const DEPT_COLORS = [
  "#dc2626",
  "#0284c7",
  "#16a34a",
  "#d97706",
  "#9333ea",
  "#0f766e",
  "#db2777",
  "#475569",
];

function SettingsContent() {
  const searchParams = useSearchParams();
  const { user: currentUser, departments, canInspect, isManager, showToast, refreshAuth } = useApp();

  const [tab, setTab] = useState<"departments" | "points" | "templates" | "users">(
    (searchParams.get("tab") as "departments" | "points" | "templates" | "users") || "points"
  );
  const [adminDepts, setAdminDepts] = useState<DeptAdminDTO[]>([]);
  const [points, setPoints] = useState<PointDTO[]>([]);
  const [templates, setTemplates] = useState<TemplateDTO[]>([]);
  const [adminUsers, setAdminUsers] = useState<UserAdminDTO[]>([]);
  const [loading, setLoading] = useState(true);

  // Add new Department form (used both in Departments tab & inline quick-add in Templates tab)
  const [newDeptName, setNewDeptName] = useState("");
  const [newDeptCode, setNewDeptCode] = useState("");
  const [newDeptColor, setNewDeptColor] = useState("#0f766e");
  const [quickDeptName, setQuickDeptName] = useState("");

  // Two-tap inline delete confirmation key (`POINT:<id>`, `TEMPLATE:<id>`, `USER:<id>`)
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  // Add new Meat Table form
  const [newPointName, setNewPointName] = useState("");
  const [newPointMin, setNewPointMin] = useState("0");
  const [newPointMax, setNewPointMax] = useState("4");

  // Add new Template form
  const [newTplTitle, setNewTplTitle] = useState("");
  const [newTplDesc, setNewTplDesc] = useState("");
  const [newTplCategory, setNewTplCategory] = useState<TaskCategory>("MORNING");
  const [newTplTime, setNewTplTime] = useState("");
  const [newTplMultiRound, setNewTplMultiRound] = useState(false);
  const [newTplDeptIds, setNewTplDeptIds] = useState<string[]>([]);

  // Per-template inline "Add Sub-item" inputs
  const [subInputs, setSubInputs] = useState<Record<string, { label: string; departmentId: string }>>({});

  // Add new user form
  const [newUserName, setNewUserName] = useState("");
  const [newUserCode, setNewUserCode] = useState("");
  const [newUserPin, setNewUserPin] = useState("");
  const [newUserDept, setNewUserDept] = useState("");
  const [newUserRoles, setNewUserRoles] = useState<RoleType[]>(["STAFF"]);
  const [pinEdits, setPinEdits] = useState<Record<string, string>>({});

  const fetchSettings = useCallback(async () => {
    if (!canInspect) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/settings", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setAdminDepts(data.departments ?? []);
        setPoints(data.points ?? []);
        setTemplates(data.templates ?? []);
        setAdminUsers(data.users ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [canInspect]);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  if (!canInspect) {
    return (
      <div className="max-w-lg mx-auto mt-10 bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-3">
        <ShieldAlert className="w-10 h-10 text-rose-600 mx-auto" />
        <h2 className="font-bold text-lg">เฉพาะดิวตี้และผู้จัดการเท่านั้น</h2>
        <p className="text-sm text-slate-500">คุณไม่มีสิทธิ์แก้ไขการตั้งค่าระบบ</p>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // DEPARTMENTS CRUD
  // ---------------------------------------------------------------------------
  const addDepartment = async (e?: React.FormEvent, inlineName?: string) => {
    e?.preventDefault();
    const nameToUse = (inlineName ?? newDeptName).trim();
    if (!nameToUse) {
      showToast("กรุณาพิมพ์ชื่อแผนก", "error");
      return;
    }
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entity: "DEPARTMENT",
        name: nameToUse,
        code: inlineName ? undefined : newDeptCode || undefined,
        color: newDeptColor,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      const syncedMsg =
        data.syncedTemplatesCount > 0
          ? ` และซิงก์เข้าแม่แบบ Checklist แล้ว ${data.syncedTemplatesCount} งาน`
          : "";
      showToast(`เพิ่มแผนก "${data.department.name}" เรียบร้อยแล้ว${syncedMsg}`);
      if (inlineName) {
        setQuickDeptName("");
        setNewTplDeptIds((prev) => [...prev, data.department.id]);
      } else {
        setNewDeptName("");
        setNewDeptCode("");
      }
      await Promise.all([fetchSettings(), refreshAuth()]);
    } else {
      showToast(data.error || "เพิ่มแผนกไม่สำเร็จ", "error");
    }
  };

  const syncDepartmentsToTemplates = async () => {
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "SYNC_DEPARTMENTS" }),
    });
    const data = await res.json();
    if (res.ok) {
      showToast(
        data.addedCount > 0
          ? `ซิงก์แผนกเข้าแม่แบบ Checklist แล้ว ${data.addedCount} จุด`
          : "ทุกแผนกซิงก์เข้าแม่แบบ Checklist ครบถ้วนอยู่แล้ว"
      );
      await Promise.all([fetchSettings(), refreshAuth()]);
    } else {
      showToast("ซิงก์ไม่สำเร็จ", "error");
    }
  };

  const saveDepartment = async (d: DeptAdminDTO) => {
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "DEPARTMENT", ...d }),
    });
    if (res.ok) {
      showToast(`บันทึกแผนก "${d.name}" แล้ว`);
      await Promise.all([fetchSettings(), refreshAuth()]);
    } else {
      showToast("บันทึกแผนกไม่สำเร็จ", "error");
    }
  };

  const deleteDepartment = async (d: DeptAdminDTO) => {
    const res = await fetch("/api/settings", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "DEPARTMENT", id: d.id }),
    });
    const data = await res.json();
    if (res.ok) {
      showToast(`ลบแผนก "${d.name}" เรียบร้อยแล้ว`);
      setConfirmDeleteKey(null);
      await Promise.all([fetchSettings(), refreshAuth()]);
    } else {
      showToast(data.error || "ลบแผนกไม่สำเร็จ", "error");
    }
  };

  // ---------------------------------------------------------------------------
  // POINTS CRUD
  // ---------------------------------------------------------------------------
  const savePoint = async (p: PointDTO) => {
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "POINT", ...p }),
    });
    if (res.ok) {
      showToast(`บันทึกตู้ "${p.name}" เรียบร้อยแล้ว`);
      fetchSettings();
    } else {
      showToast("บันทึกตู้ไม่สำเร็จ", "error");
    }
  };

  const addPoint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPointName.trim()) return;
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entity: "POINT",
        name: newPointName,
        minTemp: newPointMin !== "" ? parseFloat(newPointMin) : null,
        maxTemp: newPointMax !== "" ? parseFloat(newPointMax) : null,
      }),
    });
    if (res.ok) {
      showToast("เพิ่มตู้ตรวจอุณหภูมิ Meat เรียบร้อยแล้ว");
      setNewPointName("");
      fetchSettings();
    } else {
      showToast("เพิ่มตู้ไม่สำเร็จ", "error");
    }
  };

  const deletePoint = async (p: PointDTO) => {
    const res = await fetch("/api/settings", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "POINT", id: p.id }),
    });
    if (res.ok) {
      showToast(`ลบตู้ "${p.name}" เรียบร้อยแล้ว`);
      setConfirmDeleteKey(null);
      fetchSettings();
    } else {
      const data = await res.json();
      showToast(data.error || "ลบตู้ไม่สำเร็จ", "error");
    }
  };

  // ---------------------------------------------------------------------------
  // TEMPLATES & SUB-ITEMS CRUD
  // ---------------------------------------------------------------------------
  const addTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTplTitle.trim()) return;

    const initialSubs =
      newTplDeptIds.length > 0
        ? newTplDeptIds.map((deptId) => {
            const d = departments.find((x) => x.id === deptId);
            return {
              label: `${newTplTitle.trim()} - ${d?.name ?? ""}`,
              departmentId: deptId,
            };
          })
        : [{ label: newTplTitle.trim(), departmentId: null }];

    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entity: "TEMPLATE",
        title: newTplTitle,
        description: newTplDesc || null,
        category: newTplCategory,
        targetTimeStr: newTplTime || null,
        allowMultipleRounds: newTplMultiRound,
        subItems: initialSubs,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      showToast(`เพิ่มแม่แบบงาน "${newTplTitle.trim()}" เรียบร้อยแล้ว`);
      setNewTplTitle("");
      setNewTplDesc("");
      setNewTplTime("");
      setNewTplMultiRound(false);
      setNewTplDeptIds([]);
      fetchSettings();
    } else {
      showToast(data.error || "เพิ่มแม่แบบไม่สำเร็จ", "error");
    }
  };

  const saveTemplate = async (t: TemplateDTO) => {
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entity: "TEMPLATE",
        id: t.id,
        title: t.title,
        category: t.category,
        targetTimeStr: t.targetTimeStr,
        allowMultipleRounds: t.allowMultipleRounds,
        sortOrder: t.sortOrder,
        isActive: t.isActive,
      }),
    });
    if (res.ok) {
      showToast(`บันทึกแม่แบบ "${t.title}" แล้ว`);
      fetchSettings();
    } else {
      showToast("บันทึกแม่แบบไม่สำเร็จ", "error");
    }
  };

  const deleteTemplate = async (t: TemplateDTO) => {
    const res = await fetch("/api/settings", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "TEMPLATE", id: t.id }),
    });
    if (res.ok) {
      showToast(`ลบแม่แบบ "${t.title}" เรียบร้อยแล้ว`);
      setConfirmDeleteKey(null);
      fetchSettings();
    } else {
      const data = await res.json();
      showToast(data.error || "ลบแม่แบบไม่สำเร็จ", "error");
    }
  };

  const addSubItem = async (templateId: string, customLabel?: string, customDeptId?: string) => {
    const draft = subInputs[templateId];
    const labelToUse = (customLabel ?? draft?.label ?? "").trim();
    const deptToUse = customDeptId !== undefined ? customDeptId : draft?.departmentId || "";
    if (!labelToUse) {
      showToast("กรุณากรอกชื่อจุดที่จะทำ", "error");
      return;
    }
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entity: "SUBITEM",
        templateId,
        label: labelToUse,
        departmentId: deptToUse || null,
      }),
    });
    if (res.ok) {
      showToast(`เพิ่มจุด "${labelToUse}" เรียบร้อยแล้ว`);
      if (!customLabel) {
        setSubInputs((prev) => ({ ...prev, [templateId]: { label: "", departmentId: "" } }));
      }
      fetchSettings();
    } else {
      showToast("เพิ่มจุดไม่สำเร็จ", "error");
    }
  };

  const updateSubItem = async (sub: SubItemDTO) => {
    if (!sub.label.trim()) return;
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entity: "SUBITEM",
        id: sub.id,
        label: sub.label,
        departmentId: sub.departmentId || null,
      }),
    });
    if (res.ok) {
      showToast(`บันทึกชื่อจุด "${sub.label}" แล้ว`);
      fetchSettings();
    } else {
      showToast("บันทึกชื่อจุดไม่สำเร็จ", "error");
    }
  };

  const deleteSubItem = async (subId: string) => {
    const res = await fetch("/api/settings", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "SUBITEM", id: subId }),
    });
    if (res.ok) {
      showToast("ลบจุดนี้ออกแล้ว");
      fetchSettings();
    } else {
      showToast("ลบจุดไม่สำเร็จ", "error");
    }
  };

  // ---------------------------------------------------------------------------
  // USERS CRUD
  // ---------------------------------------------------------------------------
  const addUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entity: "USER",
        name: newUserName,
        employeeCode: newUserCode,
        pin: newUserPin,
        departmentId: newUserDept || null,
        roles: newUserRoles,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      showToast("เพิ่มผู้ใช้งานใหม่เรียบร้อยแล้ว");
      setNewUserName("");
      setNewUserCode("");
      setNewUserPin("");
      setNewUserRoles(["STAFF"]);
      fetchSettings();
      refreshAuth();
    } else {
      showToast(data.error || "เพิ่มผู้ใช้งานไม่สำเร็จ", "error");
    }
  };

  const saveUserDetails = async (u: UserAdminDTO) => {
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entity: "USER",
        id: u.id,
        name: u.name,
        departmentId: u.departmentId,
        roles: u.roles,
      }),
    });
    if (res.ok) {
      showToast(`บันทึกข้อมูลของ ${u.name} แล้ว`);
      fetchSettings();
      refreshAuth();
    } else {
      showToast("บันทึกข้อมูลผู้ใช้ไม่สำเร็จ", "error");
    }
  };

  const toggleUserRole = async (u: UserAdminDTO, role: RoleType) => {
    const nextRoles = u.roles.includes(role)
      ? u.roles.filter((r) => r !== role)
      : [...u.roles, role];
    if (nextRoles.length === 0) return;
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entity: "USER",
        id: u.id,
        name: u.name,
        departmentId: u.departmentId,
        roles: nextRoles,
      }),
    });
    if (res.ok) {
      showToast(`อัปเดตสิทธิ์ของ ${u.name} แล้ว`);
      fetchSettings();
      refreshAuth();
    }
  };

  const updateUserPin = async (u: UserAdminDTO) => {
    const pinVal = (pinEdits[u.id] ?? "").trim();
    if (pinVal.length < 4) {
      showToast("กรุณากรอกรหัส PIN อย่างน้อย 4 หลัก", "error");
      return;
    }
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entity: "USER",
        id: u.id,
        name: u.name,
        departmentId: u.departmentId,
        roles: u.roles,
        pin: pinVal,
      }),
    });
    if (res.ok) {
      showToast(`เปลี่ยนรหัส PIN ของ ${u.name} เรียบร้อยแล้ว`);
      setPinEdits((prev) => ({ ...prev, [u.id]: "" }));
    } else {
      showToast("เปลี่ยนรหัส PIN ไม่สำเร็จ", "error");
    }
  };

  const deleteUser = async (u: UserAdminDTO) => {
    const res = await fetch("/api/settings", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "USER", id: u.id }),
    });
    const data = await res.json();
    if (res.ok) {
      showToast(`ลบผู้ใช้งาน "${u.name}" เรียบร้อยแล้ว`);
      setConfirmDeleteKey(null);
      fetchSettings();
      refreshAuth();
    } else {
      showToast(data.error || "ลบผู้ใช้งานไม่สำเร็จ", "error");
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div>
          <h2 className="font-bold text-base md:text-lg text-slate-900 flex items-center gap-2">
            <Settings className="w-5 h-5 text-teal-700" />
            ตั้งค่าระบบ (เพิ่ม / แก้ไข / ลบ ได้ครบทุกอุปกรณ์)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            จัดการแผนก, ตู้อุณหภูมิ Meat, แม่แบบงานและจุดที่จะทำ, และผู้ใช้งานได้ทันทีทั้งบน PC, iPad และมือถือ
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab("departments")}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs md:text-sm font-bold cursor-pointer ${
              tab === "departments" ? "bg-teal-700 text-white" : "bg-slate-100 text-slate-700"
            }`}
          >
            <Layers className="w-4 h-4" />
            แผนก ({adminDepts.length})
          </button>

          <button
            type="button"
            onClick={() => setTab("points")}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs md:text-sm font-bold cursor-pointer ${
              tab === "points" ? "bg-teal-700 text-white" : "bg-slate-100 text-slate-700"
            }`}
          >
            <Thermometer className="w-4 h-4" />
            ตู้อุณหภูมิ Meat ({points.length})
          </button>

          <button
            type="button"
            onClick={() => setTab("templates")}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs md:text-sm font-bold cursor-pointer ${
              tab === "templates" ? "bg-teal-700 text-white" : "bg-slate-100 text-slate-700"
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            แม่แบบงาน & จุดที่จะทำ ({templates.length})
          </button>

          <button
            type="button"
            onClick={() => setTab("users")}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs md:text-sm font-bold cursor-pointer ${
              tab === "users" ? "bg-teal-700 text-white" : "bg-slate-100 text-slate-700"
            }`}
          >
            <Users className="w-4 h-4" />
            ผู้ใช้งาน & สิทธิ์ ({adminUsers.length})
          </button>
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-400">
          กำลังโหลดการตั้งค่า...
        </div>
      ) : tab === "departments" ? (
        /* ===================================================================
           TAB 0: DEPARTMENTS (ADD / EDIT / COLOR / DELETE)
           =================================================================== */
        <div className="space-y-4">
          <form
            onSubmit={(e) => addDepartment(e)}
            className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3"
          >
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-teal-700" />
              พิมพ์เพิ่มแผนกใหม่
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
              <div className="md:col-span-6">
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  ชื่อแผนก *
                </label>
                <input
                  type="text"
                  required
                  value={newDeptName}
                  onChange={(e) => setNewDeptName(e.target.value)}
                  placeholder="เช่น อาหารแช่แข็ง / ผักตัดแต่ง / โซนเครื่องดื่ม"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  รหัสย่อ (ไม่บังคับ)
                </label>
                <input
                  type="text"
                  value={newDeptCode}
                  onChange={(e) => setNewDeptCode(e.target.value)}
                  placeholder="เช่น FROZEN"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="md:col-span-3">
                <button
                  type="submit"
                  className="w-full h-10 rounded-xl bg-teal-700 text-white text-sm font-bold inline-flex items-center justify-center gap-1 hover:bg-teal-800 cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> เพิ่มแผนก
                </button>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-500 font-semibold">สีประจำแผนก:</span>
                {DEPT_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNewDeptColor(c)}
                    className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                      newDeptColor === c ? "ring-2 ring-offset-2 ring-slate-900 scale-110" : ""
                    }`}
                    style={{ backgroundColor: c }}
                    aria-label={`เลือกสี ${c}`}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={syncDepartmentsToTemplates}
                className="px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-800 text-xs font-bold hover:bg-sky-100 cursor-pointer"
              >
                ซิงก์ทุกแผนกเข้าแม่แบบ Checklist
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              เมื่อเพิ่มหรือเปลี่ยนชื่อแผนก ระบบจะซิงก์เข้าแม่แบบงานทุกแผนก (ใส่ถุงขยะ, คุณภาพสินค้า, ความสะอาด, ตรวจกลิ่น) และอัปเดตตัวเลือกแผนกในทุกหน้าให้อัตโนมัติ
            </p>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {adminDepts.map((d, idx) => {
              const delKey = `DEPT:${d.id}`;
              return (
                <div
                  key={d.id}
                  className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs space-y-2.5"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={d.color}
                      onChange={(e) => {
                        const next = [...adminDepts];
                        next[idx] = { ...d, color: e.target.value };
                        setAdminDepts(next);
                      }}
                      className="w-8 h-8 rounded-lg border border-slate-200 cursor-pointer shrink-0 p-0.5"
                      title="เปลี่ยนสีแผนก"
                    />
                    <input
                      type="number"
                      value={d.sortOrder}
                      onChange={(e) => {
                        const next = [...adminDepts];
                        next[idx] = { ...d, sortOrder: Number(e.target.value) };
                        setAdminDepts(next);
                      }}
                      className="w-12 rounded-lg border border-slate-300 px-1.5 py-1.5 text-xs text-center font-bold shrink-0"
                      title="ลำดับ"
                    />
                    <input
                      type="text"
                      value={d.name}
                      onChange={(e) => {
                        const next = [...adminDepts];
                        next[idx] = { ...d, name: e.target.value };
                        setAdminDepts(next);
                      }}
                      className="flex-1 min-w-0 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-bold text-slate-900"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-slate-400">รหัส: {d.code}</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => saveDepartment(adminDepts[idx])}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-bold hover:bg-teal-800 cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" /> บันทึก
                      </button>
                      {confirmDeleteKey === delKey ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => deleteDepartment(d)}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 cursor-pointer"
                          >
                            ยืนยันลบ
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(null)}
                            className="px-2 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-xs cursor-pointer"
                          >
                            ยกเลิก
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(delKey)}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="ลบแผนกนี้"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : tab === "points" ? (
        /* ===================================================================
           TAB 1: MEAT TEMPERATURE TABLES (ADD / EDIT / DELETE)
           =================================================================== */
        <div className="space-y-4">
          <form
            onSubmit={addPoint}
            className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end"
          >
            <div className="md:col-span-6">
              <label className="block text-xs font-bold text-slate-600 mb-1">
                เพิ่มตู้/จุดตรวจอุณหภูมิ Meat ใหม่
              </label>
              <input
                type="text"
                required
                value={newPointName}
                onChange={(e) => setNewPointName(e.target.value)}
                placeholder="เช่น Meat 21 - ตู้แช่เนื้อแช่แข็ง"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-600 mb-1">ต่ำสุด (°C)</label>
              <input
                type="number"
                step="0.5"
                value={newPointMin}
                onChange={(e) => setNewPointMin(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-600 mb-1">สูงสุด (°C)</label>
              <input
                type="number"
                step="0.5"
                value={newPointMax}
                onChange={(e) => setNewPointMax(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <button
                type="submit"
                className="w-full h-10 rounded-xl bg-teal-700 text-white text-sm font-bold inline-flex items-center justify-center gap-1 hover:bg-teal-800 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> เพิ่มจุดตรวจ
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
            {points.map((p, idx) => {
              const delKey = `POINT:${p.id}`;
              return (
                <div
                  key={p.id}
                  className={`bg-white rounded-2xl border p-3.5 shadow-xs space-y-2.5 ${
                    p.isActive ? "border-slate-200" : "border-slate-200 opacity-60"
                  }`}
                >
                  <div className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="number"
                      value={p.sortOrder}
                      onChange={(e) => {
                        const next = [...points];
                        next[idx] = { ...p, sortOrder: Number(e.target.value) };
                        setPoints(next);
                      }}
                      className="col-span-2 rounded-lg border border-slate-300 px-2 py-1.5 text-xs text-center font-bold"
                      title="ลำดับเดินตรวจ"
                    />
                    <input
                      type="text"
                      value={p.name}
                      onChange={(e) => {
                        const next = [...points];
                        next[idx] = { ...p, name: e.target.value };
                        setPoints(next);
                      }}
                      className="col-span-10 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-semibold"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 justify-between">
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="text-slate-500">เกณฑ์:</span>
                      <input
                        type="number"
                        step="0.5"
                        value={p.minTemp ?? ""}
                        onChange={(e) => {
                          const next = [...points];
                          next[idx] = {
                            ...p,
                            minTemp: e.target.value === "" ? null : parseFloat(e.target.value),
                          };
                          setPoints(next);
                        }}
                        className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                      />
                      <span>ถึง</span>
                      <input
                        type="number"
                        step="0.5"
                        value={p.maxTemp ?? ""}
                        onChange={(e) => {
                          const next = [...points];
                          next[idx] = {
                            ...p,
                            maxTemp: e.target.value === "" ? null : parseFloat(e.target.value),
                          };
                          setPoints(next);
                        }}
                        className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                      />
                      <span>°C</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={p.isActive}
                          onChange={(e) => {
                            const next = [...points];
                            next[idx] = { ...p, isActive: e.target.checked };
                            setPoints(next);
                          }}
                        />
                        ใช้งาน
                      </label>
                      <button
                        type="button"
                        onClick={() => savePoint(points[idx])}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-bold hover:bg-teal-800 cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" /> บันทึก
                      </button>

                      {confirmDeleteKey === delKey ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => deletePoint(p)}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 cursor-pointer"
                          >
                            ยืนยันลบ
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(null)}
                            className="px-2 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-xs cursor-pointer"
                          >
                            ยกเลิก
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(delKey)}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="ลบจุดตรวจนี้"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : tab === "templates" ? (
        /* ===================================================================
           TAB 2: CHECKLIST TEMPLATES & SUB-ITEMS (ADD / EDIT / DELETE)
           =================================================================== */
        <div className="space-y-4">
          <form
            onSubmit={addTemplate}
            className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3"
          >
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-teal-700" />
              เพิ่มแม่แบบงาน Checklist ใหม่
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              <div className="md:col-span-5">
                <label className="block text-xs font-bold text-slate-600 mb-1">ชื่องาน *</label>
                <input
                  type="text"
                  required
                  value={newTplTitle}
                  onChange={(e) => setNewTplTitle(e.target.value)}
                  placeholder="เช่น ตรวจน้ำแข็งตู้ Seafood / เช็กเครื่องชั่ง"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-xs font-bold text-slate-600 mb-1">ประเภทงาน</label>
                <select
                  value={newTplCategory}
                  onChange={(e) => setNewTplCategory(e.target.value as TaskCategory)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="MORNING">งานช่วงเช้า</option>
                  <option value="INTRADAY">งานระหว่างวัน</option>
                  {isManager && <option value="MANAGER_ONLY">งานเฉพาะผู้จัดการ</option>}
                </select>
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  เวลาเป้าหมาย (ไม่บังคับ)
                </label>
                <input
                  type="time"
                  value={newTplTime}
                  onChange={(e) => setNewTplTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                คำอธิบายเพิ่มเติม (ไม่บังคับ)
              </label>
              <input
                type="text"
                value={newTplDesc}
                onChange={(e) => setNewTplDesc(e.target.value)}
                placeholder="เช่น รายละเอียดการตรวจตาม SOP ของสาขา"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-bold text-slate-600">
                แตกเป็นรายการย่อยตามแผนก (ไม่เลือก = สร้างเป็นรายการเดียว)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {departments.map((d) => {
                  const picked = newTplDeptIds.includes(d.id);
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() =>
                        setNewTplDeptIds((prev) =>
                          picked ? prev.filter((x) => x !== d.id) : [...prev, d.id]
                        )
                      }
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold border cursor-pointer ${
                        picked
                          ? "bg-teal-700 text-white border-teal-700"
                          : "bg-slate-50 text-slate-700 border-slate-300"
                      }`}
                    >
                      {picked ? "✓ " : "+ "}
                      {d.name}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-1.5 pt-1 max-w-md">
                <input
                  type="text"
                  value={quickDeptName}
                  onChange={(e) => setQuickDeptName(e.target.value)}
                  placeholder="พิมพ์เพิ่มแผนกใหม่ด่วน เช่น อาหารแช่แข็ง..."
                  className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => addDepartment(undefined, quickDeptName)}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-bold hover:bg-slate-900 cursor-pointer shrink-0"
                >
                  + เพิ่มแผนก
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newTplMultiRound}
                  onChange={(e) => setNewTplMultiRound(e.target.checked)}
                />
                รองรับสร้างหลายรอบระหว่างวัน
              </label>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-teal-700 text-white text-xs md:text-sm font-bold inline-flex items-center gap-1 hover:bg-teal-800 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> เพิ่มแม่แบบงาน
              </button>
            </div>
          </form>

          <div className="space-y-3">
            {templates.map((t, idx) => {
              const delKey = `TEMPLATE:${t.id}`;
              const subDraft = subInputs[t.id] ?? { label: "", departmentId: "" };
              return (
                <div
                  key={t.id}
                  className={`bg-white rounded-2xl border p-4 shadow-xs space-y-3 ${
                    t.isActive ? "border-slate-200" : "border-slate-200 opacity-60"
                  }`}
                >
                  <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <input
                        type="number"
                        value={t.sortOrder}
                        onChange={(e) => {
                          const next = [...templates];
                          next[idx] = { ...t, sortOrder: Number(e.target.value) };
                          setTemplates(next);
                        }}
                        className="w-14 rounded-lg border border-slate-300 px-2 py-1.5 text-xs text-center font-bold shrink-0"
                        title="ลำดับ"
                      />
                      <input
                        type="text"
                        value={t.title}
                        onChange={(e) => {
                          const next = [...templates];
                          next[idx] = { ...t, title: e.target.value };
                          setTemplates(next);
                        }}
                        className="flex-1 min-w-0 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-bold text-slate-900"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <select
                        value={t.category}
                        onChange={(e) => {
                          const next = [...templates];
                          next[idx] = { ...t, category: e.target.value as TaskCategory };
                          setTemplates(next);
                        }}
                        className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs bg-white"
                      >
                        <option value="MORNING">งานช่วงเช้า</option>
                        <option value="INTRADAY">งานระหว่างวัน</option>
                        {isManager && <option value="MANAGER_ONLY">เฉพาะผู้จัดการ</option>}
                      </select>

                      <div className="flex items-center gap-1 text-xs">
                        <span className="text-slate-500">เป้า:</span>
                        <input
                          type="time"
                          value={t.targetTimeStr ?? ""}
                          onChange={(e) => {
                            const next = [...templates];
                            next[idx] = { ...t, targetTimeStr: e.target.value || null };
                            setTemplates(next);
                          }}
                          className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                        />
                      </div>

                      <label className="inline-flex items-center gap-1 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={t.isActive}
                          onChange={(e) => {
                            const next = [...templates];
                            next[idx] = { ...t, isActive: e.target.checked };
                            setTemplates(next);
                          }}
                        />
                        เปิดใช้
                      </label>

                      <button
                        type="button"
                        onClick={() => saveTemplate(templates[idx])}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-bold hover:bg-teal-800 cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" /> บันทึก
                      </button>

                      {confirmDeleteKey === delKey ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => deleteTemplate(t)}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 cursor-pointer"
                          >
                            ยืนยันลบ
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(null)}
                            className="px-2 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-xs cursor-pointer"
                          >
                            ยกเลิก
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(delKey)}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="ลบแม่แบบงานนี้"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Points ("จุดที่จะทำ") Manager: Inline Edit + Quick Add by Dept + Custom Add + Delete */}
                  <div className="pt-2.5 border-t border-slate-100 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700">
                        จุดที่จะทำของงานนี้ ({t.subItems.length} จุด)
                      </span>
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-[11px] text-slate-400">เพิ่มด่วนตามแผนก:</span>
                        {departments.map((d) => (
                          <button
                            key={d.id}
                            type="button"
                            onClick={() => addSubItem(t.id, `${t.title} - ${d.name}`, d.id)}
                            className="px-2 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-teal-800 text-[11px] font-semibold hover:bg-teal-100 cursor-pointer"
                          >
                            + {d.name}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      {t.subItems.map((sub, subIdx) => (
                        <div
                          key={sub.id}
                          className="flex flex-col sm:flex-row sm:items-center gap-1.5 p-2 rounded-xl bg-slate-50 border border-slate-200/80"
                        >
                          <input
                            type="text"
                            value={sub.label}
                            onChange={(e) => {
                              const next = [...templates];
                              const nextSubs = [...t.subItems];
                              nextSubs[subIdx] = { ...sub, label: e.target.value };
                              next[idx] = { ...t, subItems: nextSubs };
                              setTemplates(next);
                            }}
                            className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800"
                          />
                          <div className="flex items-center gap-1.5">
                            <select
                              value={sub.departmentId ?? ""}
                              onChange={(e) => {
                                const next = [...templates];
                                const nextSubs = [...t.subItems];
                                nextSubs[subIdx] = { ...sub, departmentId: e.target.value || null };
                                next[idx] = { ...t, subItems: nextSubs };
                                setTemplates(next);
                              }}
                              className="flex-1 sm:w-36 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                            >
                              <option value="">ส่วนกลาง</option>
                              {departments.map((d) => (
                                <option key={d.id} value={d.id}>
                                  {d.name}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => updateSubItem(templates[idx].subItems[subIdx])}
                              className="px-2.5 py-1 rounded-lg bg-teal-700 text-white text-[11px] font-bold hover:bg-teal-800 cursor-pointer shrink-0"
                            >
                              บันทึกจุด
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteSubItem(sub.id)}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer shrink-0"
                              title="ลบจุดนี้"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-1.5">
                      <input
                        type="text"
                        value={subDraft.label}
                        onChange={(e) =>
                          setSubInputs((prev) => ({
                            ...prev,
                            [t.id]: { ...subDraft, label: e.target.value },
                          }))
                        }
                        placeholder="พิมพ์เพิ่มจุดใหม่ เช่น ตู้เย็น Bakery จุดที่ 3 / โซนเนื้อ..."
                        className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <select
                        value={subDraft.departmentId}
                        onChange={(e) =>
                          setSubInputs((prev) => ({
                            ...prev,
                            [t.id]: { ...subDraft, departmentId: e.target.value },
                          }))
                        }
                        className="sm:w-40 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                      >
                        <option value="">-- แผนก (ไม่บังคับ) --</option>
                        {departments.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => addSubItem(t.id)}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-bold hover:bg-slate-900 cursor-pointer shrink-0"
                      >
                        + เพิ่มจุดใหม่
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* ===================================================================
           TAB 3: USERS & ROLES (ADD / EDIT / PIN / DELETE)
           =================================================================== */
        <div className="space-y-4">
          {isManager ? (
            <form
              onSubmit={addUser}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3"
            >
              <h3 className="font-bold text-sm text-slate-900">
                เพิ่มผู้ใช้งานใหม่ (รองรับหลายบทบาทในคนเดียว)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <input
                  type="text"
                  required
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  placeholder="ชื่อ-นามสกุล / ชื่อเล่น *"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  required
                  value={newUserCode}
                  onChange={(e) => setNewUserCode(e.target.value)}
                  placeholder="รหัสพนักงาน เช่น STF01 *"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  required
                  value={newUserPin}
                  onChange={(e) => setNewUserPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="รหัส PIN (4-6 หลัก) *"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <select
                  value={newUserDept}
                  onChange={(e) => setNewUserDept(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="">-- แผนก --</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-3 text-xs">
                  {(["STAFF", "DUTY", "MANAGER"] as RoleType[]).map((r) => (
                    <label
                      key={r}
                      className="inline-flex items-center gap-1.5 cursor-pointer font-semibold"
                    >
                      <input
                        type="checkbox"
                        checked={newUserRoles.includes(r)}
                        onChange={(e) =>
                          setNewUserRoles((prev) =>
                            e.target.checked
                              ? [...prev, r]
                              : prev.filter((x) => x !== r)
                          )
                        }
                      />
                      {r === "STAFF" ? "พนักงาน" : r === "DUTY" ? "ดิวตี้" : "ผู้จัดการ"}
                    </label>
                  ))}
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-bold hover:bg-teal-800 cursor-pointer"
                >
                  + เพิ่มผู้ใช้งาน
                </button>
              </div>
            </form>
          ) : (
            <div className="bg-amber-50 rounded-2xl border border-amber-200 p-3 text-xs text-amber-900">
              การเพิ่ม/แก้ไข/ลบผู้ใช้งานจำกัดเฉพาะบทบาทผู้จัดการ
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {adminUsers.map((u, idx) => {
              const delKey = `USER:${u.id}`;
              const isSelf = currentUser?.id === u.id;
              return (
                <div
                  key={u.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0 space-y-1.5">
                      {isManager ? (
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={u.name}
                            onChange={(e) => {
                              const next = [...adminUsers];
                              next[idx] = { ...u, name: e.target.value };
                              setAdminUsers(next);
                            }}
                            className="flex-1 min-w-0 rounded-lg border border-slate-300 px-2.5 py-1 text-sm font-bold text-slate-900"
                          />
                          <button
                            type="button"
                            onClick={() => saveUserDetails(adminUsers[idx])}
                            className="px-2.5 py-1 rounded-lg bg-teal-700 text-white text-xs font-bold hover:bg-teal-800 cursor-pointer shrink-0"
                          >
                            บันทึก
                          </button>
                        </div>
                      ) : (
                        <div className="font-bold text-sm text-slate-900">{u.name}</div>
                      )}
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono">{u.employeeCode}</span>
                        {isManager ? (
                          <select
                            value={u.departmentId ?? ""}
                            onChange={(e) => {
                              const next = [...adminUsers];
                              next[idx] = { ...u, departmentId: e.target.value || null };
                              setAdminUsers(next);
                              saveUserDetails(next[idx]);
                            }}
                            className="rounded-md border border-slate-200 px-2 py-0.5 text-xs bg-slate-50"
                          >
                            <option value="">ส่วนกลาง</option>
                            {departments.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span>• {u.department?.name ?? "ส่วนกลาง"}</span>
                        )}
                      </div>
                    </div>
                    <RoleBadges roles={u.roles} />
                  </div>

                  {isManager && (
                    <div className="space-y-2 pt-2 border-t border-slate-100 text-xs">
                      <div className="flex flex-wrap gap-2 items-center justify-between">
                        <div className="flex flex-wrap gap-1.5 items-center">
                          <span className="text-slate-400">สลับสิทธิ์:</span>
                          {(["STAFF", "DUTY", "MANAGER"] as RoleType[]).map((r) => (
                            <button
                              key={r}
                              type="button"
                              onClick={() => toggleUserRole(u, r)}
                              className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold cursor-pointer ${
                                u.roles.includes(r)
                                  ? "bg-teal-50 border-teal-400 text-teal-800"
                                  : "bg-white border-slate-200 text-slate-400"
                              }`}
                            >
                              {r === "STAFF" ? "พนักงาน" : r === "DUTY" ? "ดิวตี้" : "ผู้จัดการ"}
                            </button>
                          ))}
                        </div>

                        {!isSelf && (
                          confirmDeleteKey === delKey ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => deleteUser(u)}
                                className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold hover:bg-rose-700 cursor-pointer"
                              >
                                ยืนยันลบ
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(null)}
                                className="px-2 py-1 rounded-lg bg-slate-100 text-slate-600 text-[11px] cursor-pointer"
                              >
                                ยกเลิก
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(delKey)}
                              className="inline-flex items-center gap-1 text-rose-600 hover:bg-rose-50 px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> ลบผู้ใช้
                            </button>
                          )
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          type="password"
                          inputMode="numeric"
                          value={pinEdits[u.id] ?? ""}
                          onChange={(e) =>
                            setPinEdits((prev) => ({
                              ...prev,
                              [u.id]: e.target.value.replace(/\D/g, "").slice(0, 6),
                            }))
                          }
                          placeholder="ตั้ง PIN ใหม่ (4-6 หลัก)"
                          className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => updateUserPin(u)}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-bold hover:bg-slate-900 cursor-pointer shrink-0"
                        >
                          เปลี่ยน PIN
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={<div className="p-8 text-center text-sm text-slate-400">กำลังโหลดตั้งค่า...</div>}
    >
      <SettingsContent />
    </Suspense>
  );
}
