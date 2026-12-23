"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  ShieldAlert,
  Layers,
  Thermometer,
  ClipboardList,
  Users,
  Lock,
  Trash2,
  RefreshCw,
  Calendar,
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  History,
  RotateCcw,
} from "lucide-react";
import { useApp } from "@/components/AppContext";
import { formatThaiDate, formatThaiTime } from "@/lib/date";
import { IssueStatusBadge } from "@/components/StatusBadges";

type AdminData = {
  masterCounts: {
    users: number;
    departments: number;
    points: number;
    templates: number;
  };
  historyCounts: {
    dailyRuns: number;
    tasks: number;
    inspectionLogs: number;
    temperatures: number;
    issues: number;
    handovers: number;
    safeCounts: number;
    notifications: number;
    auditLogs: number;
  };
  dailyRuns: {
    id: string;
    runDate: string;
    dutyUser: { id: string; name: string } | null;
    _count: {
      tasks: number;
      tempReadings: number;
      issues: number;
      handovers: number;
      safeCountLogs: number;
    };
  }[];
  recentTemps: {
    id: string;
    tempCelsius: number;
    isOutOfRange: boolean;
    isRecheck: boolean;
    recordedAt: string;
    point: { id: string; name: string };
    recordedBy: { id: string; name: string };
    dailyRun: { runDate: string };
  }[];
  recentIssues: {
    id: string;
    locationNote: string;
    description: string;
    status: string;
    reportedAt: string;
    department: { id: string; name: string } | null;
    reportedBy: { id: string; name: string };
    dailyRun: { runDate: string };
  }[];
  recentHandovers: {
    id: string;
    note: string;
    createdAt: string;
    fromUser: { id: string; name: string };
    toUser: { id: string; name: string };
    dailyRun: { runDate: string };
  }[];
  recentSafeCounts: {
    id: string;
    status: string;
    startedAt: string | null;
    completedAt: string | null;
    note: string | null;
    manager: { id: string; name: string };
    actingDutyUser: { id: string; name: string } | null;
    dailyRun: { runDate: string };
  }[];
  recentAudits: {
    id: string;
    entityType: string;
    action: string;
    summary: string;
    createdAt: string;
    actor: { id: string; name: string } | null;
  }[];
};

type AdminTab = "days" | "temps" | "issues" | "other" | "audit";

export default function AdminPage() {
  const { isManager, showToast, refreshBadges } = useApp();
  const [data, setData] = useState<AdminData | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<AdminTab>("days");
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  const [resetPhrase, setResetPhrase] = useState("");
  const [busy, setBusy] = useState(false);

  const fetchAdmin = useCallback(async () => {
    if (!isManager) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/admin", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }, [isManager]);

  useEffect(() => {
    fetchAdmin();
  }, [fetchAdmin]);

  if (!isManager) {
    return (
      <div className="max-w-lg mx-auto mt-10 bg-white rounded-3xl border border-slate-200 p-8 text-center shadow-xs space-y-3">
        <div className="w-14 h-14 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h2 className="font-bold text-lg text-slate-900">เฉพาะแอดมินและผู้จัดการเท่านั้น</h2>
        <p className="text-sm text-slate-500">
          ศูนย์จัดการระบบและเครื่องมือลบประวัติสงวนสิทธิ์เฉพาะผู้ที่มีบทบาทผู้จัดการ (Manager) เท่านั้น
        </p>
      </div>
    );
  }

  const runDelete = async (scope: string, id?: string) => {
    setBusy(true);
    try {
      const res = await fetch("/api/admin", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope, id }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.error || "ลบข้อมูลไม่สำเร็จ", "error");
      } else {
        showToast(json.message || "ลบข้อมูลเรียบร้อยแล้ว");
        setConfirmKey(null);
        if (scope === "RESET_ALL_HISTORY") setResetPhrase("");
        await fetchAdmin();
        refreshBadges();
      }
    } finally {
      setBusy(false);
    }
  };

  const quickSettings = [
    {
      href: "/settings?tab=departments",
      title: "จัดการแผนก",
      count: `${data?.masterCounts.departments ?? "-"} แผนก`,
      desc: "เพิ่ม/แก้ไข/ลบ แผนกและสีประจำแผนก",
      icon: Layers,
      cls: "text-teal-700 bg-teal-50 border-teal-200",
    },
    {
      href: "/settings?tab=points",
      title: "ตู้อุณหภูมิ Meat",
      count: `${data?.masterCounts.points ?? "-"} ตู้`,
      desc: "เพิ่ม/ลบตู้ ปรับลำดับและเกณฑ์ °C",
      icon: Thermometer,
      cls: "text-sky-700 bg-sky-50 border-sky-200",
    },
    {
      href: "/settings?tab=templates",
      title: "แม่แบบงาน & จุดที่จะทำ",
      count: `${data?.masterCounts.templates ?? "-"} แม่แบบ`,
      desc: "เพิ่ม/ลบงาน จุดย่อย และเวลาเป้าหมาย",
      icon: ClipboardList,
      cls: "text-emerald-700 bg-emerald-50 border-emerald-200",
    },
    {
      href: "/settings?tab=users",
      title: "ผู้ใช้งาน สิทธิ์ & PIN",
      count: `${data?.masterCounts.users ?? "-"} ผู้ใช้`,
      desc: "เพิ่ม/ลบผู้ใช้ กำหนดสิทธิ์ เปลี่ยน PIN",
      icon: Users,
      cls: "text-indigo-700 bg-indigo-50 border-indigo-200",
    },
    {
      href: "/safe-count",
      title: "งานนับเซฟ (ผู้จัดการ)",
      count: `${data?.historyCounts.safeCounts ?? 0} รายการ`,
      desc: "บันทึกเริ่ม-เสร็จ และผู้ดูแลแทน",
      icon: Lock,
      cls: "text-purple-700 bg-purple-50 border-purple-200",
    },
  ];

  const tabs: { key: AdminTab; label: string; count: number }[] = [
    { key: "days", label: "ลบประวัติรายวัน", count: data?.historyCounts.dailyRuns ?? 0 },
    { key: "temps", label: "อุณหภูมิ Meat", count: data?.historyCounts.temperatures ?? 0 },
    { key: "issues", label: "ปัญหาค้าง/ปิด", count: data?.historyCounts.issues ?? 0 },
    {
      key: "other",
      label: "ส่งต่อ / นับเซฟ / แจ้งเตือน",
      count:
        (data?.historyCounts.handovers ?? 0) +
        (data?.historyCounts.safeCounts ?? 0) +
        (data?.historyCounts.notifications ?? 0),
    },
    { key: "audit", label: "ประวัติระบบ (Audit)", count: data?.historyCounts.auditLogs ?? 0 },
  ];

  return (
    <div className="space-y-4 md:space-y-5">
      {/* Admin Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-teal-900 to-slate-900 text-white rounded-2xl p-4 md:p-5 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-white/15 text-[11px] font-bold">
            <ShieldCheck className="w-3.5 h-3.5" /> ศูนย์ควบคุมแอดมิน / ผู้จัดการ
          </div>
          <h2 className="text-lg md:text-xl font-bold">
            ตั้งค่าทุกส่วนของระบบ & จัดการลบประวัติที่ทำผิดหรือทดสอบ
          </h2>
          <p className="text-xs text-teal-100/80">
            เลือกลบได้ทั้งแบบเจาะจงรายวัน, ลบทีละรายการที่กรอกผิด, หรือล้างประวัติทดสอบทั้งหมดโดยคงข้อมูลตั้งค่าหลักไว้ครบ
          </p>
        </div>

        <button
          type="button"
          onClick={fetchAdmin}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          รีเฟรชข้อมูล
        </button>
      </div>

      {/* Section 1: All Settings Shortcut Cards (Adaptive 1 / 2 / 5 cols) */}
      <div className="space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 px-1">
          ศูนย์รวมการตั้งค่าทั้งหมด
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-2.5">
          {quickSettings.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="bg-white rounded-2xl border border-slate-200 p-3.5 hover:border-teal-500 hover:shadow-sm transition-all flex flex-col justify-between gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className={`p-2 rounded-xl border ${item.cls}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-bold text-slate-700">{item.count}</span>
                </div>
                <div>
                  <div className="font-bold text-sm text-slate-900">{item.title}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{item.desc}</div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Section 2: History Cleanup & Inspection Workspace */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 space-y-3">
          <div>
            <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
              <Trash2 className="w-5 h-5 text-rose-600" />
              จัดการและลบประวัติการทำงาน (ลบจุดที่ทำผิด / ลบข้อมูลทดสอบ)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              ประวัติปัจจุบันในระบบ: ตาราง {data?.historyCounts.dailyRuns ?? 0} วัน • งาน{" "}
              {data?.historyCounts.tasks ?? 0} รายการ • ผลตรวจ {data?.historyCounts.inspectionLogs ?? 0} • อุณหภูมิ{" "}
              {data?.historyCounts.temperatures ?? 0} • ปัญหา {data?.historyCounts.issues ?? 0}
            </p>
          </div>

          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  setTab(t.key);
                  setConfirmKey(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                  tab === t.key
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                <span>{t.label}</span>
                <span
                  className={`px-1.5 rounded-full text-[10px] ${
                    tab === t.key ? "bg-white/20 text-white" : "bg-white text-slate-700"
                  }`}
                >
                  {t.count}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="p-4">
          {loading ? (
            <div className="py-10 text-center text-sm text-slate-400">กำลังโหลดข้อมูล...</div>
          ) : tab === "days" ? (
            /* TAB A: Delete by specific Date */
            <div className="space-y-2.5">
              {!data || data.dailyRuns.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  ไม่มีประวัติตารางงานรายวันในระบบ
                </div>
              ) : (
                data.dailyRuns.map((run) => {
                  const key = `DAY:${run.id}`;
                  return (
                    <div
                      key={run.id}
                      className="p-3.5 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                          <Calendar className="w-4 h-4 text-teal-700" />
                          <span>
                            {formatThaiDate(run.runDate)} ({run.runDate})
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2 text-xs text-slate-600">
                          <span>งาน {run._count.tasks} จุด</span>
                          <span>• อุณหภูมิ {run._count.tempReadings} ครั้ง</span>
                          <span>• ปัญหา {run._count.issues} รายการ</span>
                          <span>• ส่งต่อ {run._count.handovers}</span>
                          <span>• นับเซฟ {run._count.safeCountLogs}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {confirmKey === key ? (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => runDelete("DAILY_RUN", run.id)}
                              className="px-3 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 cursor-pointer"
                            >
                              ยืนยันลบทั้งวันนี้
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmKey(null)}
                              className="px-3 py-2 rounded-xl bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                            >
                              ยกเลิก
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmKey(key)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold hover:bg-rose-100 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            ลบประวัติวันนี้
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : tab === "temps" ? (
            /* TAB B: Delete individual wrong Temp Readings or clear all */
            <div className="space-y-3">
              {data && data.recentTemps.length > 0 && (
                <div className="flex justify-end">
                  {confirmKey === "ALL_TEMPS" ? (
                    <div className="inline-flex gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => runDelete("CLEAR_ALL_TEMPS")}
                        className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
                      >
                        ยืนยันล้างอุณหภูมิทั้งหมด
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmKey(null)}
                        className="px-3 py-1.5 rounded-xl bg-slate-200 text-xs font-semibold cursor-pointer"
                      >
                        ยกเลิก
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmKey("ALL_TEMPS")}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold hover:bg-rose-100 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> ล้างประวัติอุณหภูมิทั้งหมด
                    </button>
                  )}
                </div>
              )}

              {!data || data.recentTemps.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  ไม่มีประวัติการบันทึกอุณหภูมิ
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {data.recentTemps.map((t) => (
                    <div
                      key={t.id}
                      className="p-3 flex items-center justify-between gap-2 text-xs hover:bg-slate-50"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900">
                          {t.point.name} —{" "}
                          <span className={t.isOutOfRange ? "text-rose-700" : "text-emerald-700"}>
                            {t.tempCelsius}°C
                          </span>
                          {t.isRecheck && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px]">
                              ตรวจซ้ำ
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          วันที่ {t.dailyRun.runDate} เวลา {formatThaiTime(t.recordedAt)} • โดย{" "}
                          {t.recordedBy.name}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => runDelete("TEMP_READING", t.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white font-bold shrink-0 cursor-pointer transition-colors"
                      >
                        ลบค่านี้
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : tab === "issues" ? (
            /* TAB C: Delete individual Issues or clear all */
            <div className="space-y-3">
              {data && data.recentIssues.length > 0 && (
                <div className="flex justify-end">
                  {confirmKey === "ALL_ISSUES" ? (
                    <div className="inline-flex gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => runDelete("CLEAR_ALL_ISSUES")}
                        className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
                      >
                        ยืนยันล้างปัญหาทั้งหมด
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmKey(null)}
                        className="px-3 py-1.5 rounded-xl bg-slate-200 text-xs font-semibold cursor-pointer"
                      >
                        ยกเลิก
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmKey("ALL_ISSUES")}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold hover:bg-rose-100 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> ล้างรายการปัญหาทั้งหมด
                    </button>
                  )}
                </div>
              )}

              {!data || data.recentIssues.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  ไม่มีรายการปัญหาในระบบ
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {data.recentIssues.map((i) => (
                    <div
                      key={i.id}
                      className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-slate-50"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-slate-900">{i.locationNote}</span>
                          <IssueStatusBadge status={i.status} />
                        </div>
                        <p className="text-slate-600 line-clamp-1">{i.description}</p>
                        <div className="text-[11px] text-slate-400">
                          วันที่ {i.dailyRun.runDate} เวลา {formatThaiTime(i.reportedAt)} •{" "}
                          {i.department?.name ?? "ส่วนกลาง"} • โดย {i.reportedBy.name}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => runDelete("ISSUE", i.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white font-bold shrink-0 self-end sm:self-center cursor-pointer transition-colors"
                      >
                        ลบปัญหานี้
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : tab === "other" ? (
            /* TAB D: Handovers, Safe Counts, Notifications */
            <div className="space-y-4">
              {/* Quick Category Clears */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
                  <div className="text-xs">
                    <div className="font-bold text-slate-800 inline-flex items-center gap-1">
                      <Bell className="w-3.5 h-3.5 text-teal-700" /> การแจ้งเตือน
                    </div>
                    <div className="text-slate-500">{data?.historyCounts.notifications ?? 0} รายการ</div>
                  </div>
                  <button
                    type="button"
                    disabled={busy || (data?.historyCounts.notifications ?? 0) === 0}
                    onClick={() => runDelete("CLEAR_NOTIFICATIONS")}
                    className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold disabled:opacity-40 cursor-pointer"
                  >
                    ล้างทั้งหมด
                  </button>
                </div>

                <div className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
                  <div className="text-xs">
                    <div className="font-bold text-slate-800 inline-flex items-center gap-1">
                      <ArrowLeftRight className="w-3.5 h-3.5 text-teal-700" /> ส่งต่องานค้าง
                    </div>
                    <div className="text-slate-500">{data?.historyCounts.handovers ?? 0} รายการ</div>
                  </div>
                  <button
                    type="button"
                    disabled={busy || (data?.historyCounts.handovers ?? 0) === 0}
                    onClick={() => runDelete("CLEAR_ALL_HANDOVERS")}
                    className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold disabled:opacity-40 cursor-pointer"
                  >
                    ล้างทั้งหมด
                  </button>
                </div>

                <div className="p-3 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
                  <div className="text-xs">
                    <div className="font-bold text-slate-800 inline-flex items-center gap-1">
                      <Lock className="w-3.5 h-3.5 text-purple-700" /> ประวัตินับเซฟ
                    </div>
                    <div className="text-slate-500">{data?.historyCounts.safeCounts ?? 0} รายการ</div>
                  </div>
                  <button
                    type="button"
                    disabled={busy || (data?.historyCounts.safeCounts ?? 0) === 0}
                    onClick={() => runDelete("CLEAR_ALL_SAFE_COUNTS")}
                    className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold disabled:opacity-40 cursor-pointer"
                  >
                    ล้างทั้งหมด
                  </button>
                </div>
              </div>

              {/* Handover rows */}
              {data && data.recentHandovers.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="text-xs font-bold text-slate-600">รายการส่งต่องานล่าสุด</h4>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {data.recentHandovers.map((h) => (
                      <div key={h.id} className="p-3 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900">
                            {h.dailyRun.runDate} • {h.fromUser.name} → {h.toUser.name}
                          </div>
                          <p className="text-slate-600 truncate">{h.note}</p>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => runDelete("HANDOVER", h.id)}
                          className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 font-bold shrink-0 cursor-pointer"
                        >
                          ลบ
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Safe count rows */}
              {data && data.recentSafeCounts.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="text-xs font-bold text-slate-600">รายการนับเซฟล่าสุด</h4>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {data.recentSafeCounts.map((s) => (
                      <div key={s.id} className="p-3 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900">
                            {s.dailyRun.runDate} • {s.manager.name} ({s.status})
                          </div>
                          <div className="text-slate-500">
                            เริ่ม {formatThaiTime(s.startedAt)} • เสร็จ {formatThaiTime(s.completedAt)}
                            {s.note ? ` • ${s.note}` : ""}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => runDelete("SAFE_COUNT", s.id)}
                          className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 font-bold shrink-0 cursor-pointer"
                        >
                          ลบ
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* TAB E: System Audit Logs */
            <div className="space-y-3">
              {data && data.recentAudits.length > 0 && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => runDelete("CLEAR_AUDIT_LOGS")}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold hover:bg-rose-100 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> ล้าง Audit Log ทั้งหมด
                  </button>
                </div>
              )}

              {!data || data.recentAudits.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  ยังไม่มีประวัติการเปลี่ยนแปลงในระบบ
                </div>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden max-h-[420px] overflow-y-auto">
                  {data.recentAudits.map((a) => (
                    <div key={a.id} className="p-3 flex items-start justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <History className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="font-bold text-slate-900">{a.summary}</span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {a.action} • โดย {a.actor?.name ?? "ระบบ"}
                        </div>
                      </div>
                      <span className="text-[11px] text-slate-400 shrink-0">
                        {formatThaiTime(a.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Section 3: Danger Zone — Full Operational History Reset (Safe Confirmation) */}
      <div className="bg-rose-50/70 rounded-2xl border-2 border-rose-200 p-4 md:p-5 space-y-3">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <h3 className="font-bold text-base text-rose-900">
              ล้างประวัติการทำงาน / ข้อมูลทดสอบทั้งหมด (Reset Operational History)
            </h3>
            <p className="text-xs text-rose-800/90 mt-0.5">
              จะลบเฉพาะ <b>ตารางงานรายวัน, ผลตรวจ, อุณหภูมิ, ปัญหา, ส่งต่องาน, นับเซฟ, แจ้งเตือน และ Audit Log</b>{" "}
              ทั้งหมดออกเพื่อเริ่มใช้งานใหม่ —{" "}
              <b>ไม่ลบข้อมูลตั้งค่าหลัก</b> (ผู้ใช้งาน, แผนก, ตู้อุณหภูมิ Meat และแม่แบบ Checklist)
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 sm:items-center pt-1">
          <input
            type="text"
            value={resetPhrase}
            onChange={(e) => setResetPhrase(e.target.value)}
            placeholder='พิมพ์คำว่า "ล้างประวัติ" เพื่อยืนยัน'
            className="flex-1 rounded-xl border border-rose-300 bg-white px-3.5 py-2.5 text-sm focus:border-rose-600 focus:outline-none"
          />
          <button
            type="button"
            disabled={busy || resetPhrase.trim() !== "ล้างประวัติ"}
            onClick={() => runDelete("RESET_ALL_HISTORY")}
            className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-rose-600 text-white text-sm font-bold hover:bg-rose-700 disabled:opacity-40 cursor-pointer shrink-0 shadow-xs"
          >
            <RotateCcw className="w-4 h-4" />
            ล้างประวัติทั้งหมดเดี๋ยวนี้
          </button>
        </div>
      </div>
    </div>
  );
}

