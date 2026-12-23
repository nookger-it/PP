"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Settings, Thermometer, ClipboardList, Users, Plus, Save, ShieldAlert } from "lucide-react";
import type { RoleType } from "@prisma/client";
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

type TemplateDTO = {
  id: string;
  code: string;
  title: string;
  category: string;
  targetTimeStr: string | null;
  isActive: boolean;
  subItems: { id: string; label: string; department: { id: string; name: string } | null }[];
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

function SettingsContent() {
  const searchParams = useSearchParams();
  const { departments, canInspect, isManager, showToast, refreshAuth } = useApp();

  const [tab, setTab] = useState<"points" | "templates" | "users">(
    (searchParams.get("tab") as "points" | "templates" | "users") || "points"
  );
  const [points, setPoints] = useState<PointDTO[]>([]);
  const [templates, setTemplates] = useState<TemplateDTO[]>([]);
  const [adminUsers, setAdminUsers] = useState<UserAdminDTO[]>([]);
  const [loading, setLoading] = useState(true);

  // Add new Meat table form
  const [newPointName, setNewPointName] = useState("");
  const [newPointMin, setNewPointMin] = useState("0");
  const [newPointMax, setNewPointMax] = useState("4");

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

  const savePoint = async (p: PointDTO) => {
    const res = await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "POINT", ...p }),
    });
    if (res.ok) {
      showToast(`บันทึกโต๊ะ "${p.name}" เรียบร้อยแล้ว`);
      fetchSettings();
    } else {
      showToast("บันทึกโต๊ะไม่สำเร็จ", "error");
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
      showToast("เพิ่มโต๊ะตรวจอุณหภูมิ Meat เรียบร้อยแล้ว");
      setNewPointName("");
      fetchSettings();
    } else {
      showToast("เพิ่มโต๊ะไม่สำเร็จ", "error");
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
        targetTimeStr: t.targetTimeStr,
        isActive: t.isActive,
      }),
    });
    if (res.ok) {
      showToast(`อัปเดตแม่แบบ "${t.title}" แล้ว`);
      fetchSettings();
    } else {
      showToast("บันทึกไม่สำเร็จ", "error");
    }
  };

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

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
        <h2 className="font-bold text-base md:text-lg text-slate-900 flex items-center gap-2">
          <Settings className="w-5 h-5 text-teal-700" />
          ตั้งค่าระบบ (ใช้งานและแก้ไขได้ครบทุกอุปกรณ์)
        </h2>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab("points")}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs md:text-sm font-bold cursor-pointer ${
              tab === "points" ? "bg-teal-700 text-white" : "bg-slate-100 text-slate-700"
            }`}
          >
            <Thermometer className="w-4 h-4" />
            โต๊ะอุณหภูมิ Meat ({points.length})
          </button>

          <button
            type="button"
            onClick={() => setTab("templates")}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs md:text-sm font-bold cursor-pointer ${
              tab === "templates" ? "bg-teal-700 text-white" : "bg-slate-100 text-slate-700"
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            แม่แบบงาน & เวลาเป้าหมาย ({templates.length})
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
      ) : tab === "points" ? (
        <div className="space-y-4">
          {/* Add new Meat Table */}
          <form
            onSubmit={addPoint}
            className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end"
          >
            <div className="md:col-span-6">
              <label className="block text-xs font-bold text-slate-600 mb-1">
                เพิ่มโต๊ะ/จุดตรวจอุณหภูมิ Meat ใหม่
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

          {/* Points List (Adaptive Cards/Rows) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
            {points.map((p, idx) => (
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
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : tab === "templates" ? (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs divide-y divide-slate-100">
          {templates.map((t, idx) => (
            <div key={t.id} className="p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex-1 min-w-0 space-y-1">
                <input
                  type="text"
                  value={t.title}
                  onChange={(e) => {
                    const next = [...templates];
                    next[idx] = { ...t, title: e.target.value };
                    setTemplates(next);
                  }}
                  className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm font-bold text-slate-900"
                />
                <div className="text-[11px] text-slate-500">
                  ประเภท: {t.category} • รายการย่อย: {t.subItems.map((s) => s.label).join(", ")}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="flex items-center gap-1 text-xs">
                  <span className="text-slate-500">เวลาเป้า:</span>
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
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {isManager ? (
            <form
              onSubmit={addUser}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3"
            >
              <h3 className="font-bold text-sm text-slate-900">เพิ่มผู้ใช้งานใหม่ (รองรับหลายบทบาทในคนเดียว)</h3>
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
                  placeholder="รหัสพนักงาน เช่น STF06 *"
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
                    <label key={r} className="inline-flex items-center gap-1.5 cursor-pointer font-semibold">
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
              การเพิ่ม/แก้ไขสิทธิ์ผู้ใช้งานจำกัดเฉพาะบทบาทผู้จัดการ
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {adminUsers.map((u) => (
              <div
                key={u.id}
                className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-slate-900">{u.name}</div>
                    <div className="text-xs text-slate-500">
                      {u.employeeCode} • {u.department?.name ?? "ส่วนกลาง"}
                    </div>
                  </div>
                  <RoleBadges roles={u.roles} />
                </div>
                {isManager && (
                  <div className="space-y-2 pt-2 border-t border-slate-100 text-xs">
                    <div className="flex flex-wrap gap-2 items-center">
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
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function SettingsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-400">กำลังโหลดตั้งค่า...</div>}>
      <SettingsContent />
    </Suspense>
  );
}
