"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Thermometer,
  AlertOctagon,
  Clock,
  ClipboardList,
  AlertTriangle,
  Copy,
  RefreshCw,
  UserCheck,
  ArrowRight,
  PlusCircle,
  Shield,
  CalendarPlus,
} from "lucide-react";
import { useApp } from "@/components/AppContext";
import { formatThaiDate, formatThaiTime } from "@/lib/date";
import { IssueStatusBadge, WorkStatusBadge } from "@/components/StatusBadges";

type DashboardData = {
  run: {
    id: string;
    runDate: string;
    dutyUser: { id: string; name: string; employeeCode: string } | null;
    actingDutyUser: { id: string; name: string; employeeCode: string } | null;
    notes: string | null;
  };
  kpis: {
    morningPassed: number;
    morningTotal: number;
    tempChecked: number;
    tempTotal: number;
    tempOutOfRange: number;
    waitingReview: number;
    overdue: number;
    openIssues: number;
  };
  overdueTasks: {
    id: string;
    title: string;
    parentTitle: string;
    targetTimeStr: string | null;
    workStatus: string;
    department: { id: string; name: string; color: string } | null;
    assignee: { id: string; name: string } | null;
  }[];
  waitingReviewTasks: {
    id: string;
    title: string;
    parentTitle: string;
    targetTimeStr: string | null;
    workStatus: string;
    department: { id: string; name: string; color: string } | null;
    assignee: { id: string; name: string } | null;
  }[];
  tempOutOfRangeList: {
    id: string;
    tempCelsius: number;
    actionNote: string | null;
    recordedAt: string;
    point: { id: string; name: string; minTemp: number | null; maxTemp: number | null };
    assignee: { id: string; name: string } | null;
  }[];
  intradayRounds: {
    key: string;
    parentTitle: string;
    roundNumber: number;
    total: number;
    passed: number;
    waitingReview: number;
    issueFound: number;
    isAdHoc: boolean;
  }[];
  openIssues: {
    id: string;
    locationNote: string;
    description: string;
    status: string;
    dueTimeStr: string | null;
    reportedAt: string;
    department: { id: string; name: string; color: string } | null;
    assignee: { id: string; name: string } | null;
    dailyRun: { runDate: string };
  }[];
  deptSummary: {
    id: string;
    code: string;
    name: string;
    color: string;
    total: number;
    passed: number;
    waitingReview: number;
    overdue: number;
    openIssues: number;
  }[];
  morningTaskReport?: {
    id: string;
    title: string;
    parentTitle: string;
    departmentName: string | null;
    workStatus: string;
    inspectionResult: string;
    inspectedAt: string | null;
    latestNote: string | null;
    reason: string | null;
  }[];
  intradayTaskReport?: {
    id: string;
    title: string;
    parentTitle: string;
    roundNumber: number;
    departmentName: string | null;
    workStatus: string;
    inspectionResult: string;
    inspectedAt: string | null;
    latestNote: string | null;
    reason: string | null;
  }[];
  allMeatTemps?: {
    id: string;
    sortOrder: number;
    name: string;
    minTemp: number | null;
    maxTemp: number | null;
    tempCelsius: number | null;
    isOutOfRange: boolean;
    recordedAt: string | null;
  }[];
};

export default function DashboardPage() {
  const {
    selectedDate,
    departments,
    users,
    canInspect,
    isManager,
    showToast,
    refreshBadges,
  } = useApp();

  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [departmentId, setDepartmentId] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [category, setCategory] = useState("");
  const [editingDuty, setEditingDuty] = useState(false);
  const [dutyChoice, setDutyChoice] = useState("");
  const [actingChoice, setActingChoice] = useState("");

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ date: selectedDate });
      if (departmentId) qs.set("departmentId", departmentId);
      if (assigneeId) qs.set("assigneeId", assigneeId);
      if (category) qs.set("category", category);

      const res = await fetch(`/api/dashboard?${qs.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        setData(json);
        setDutyChoice(json.run?.dutyUser?.id ?? "");
        setActingChoice(json.run?.actingDutyUser?.id ?? "");
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [selectedDate, departmentId, assigneeId, category]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const handleSaveDuty = async () => {
    const res = await fetch("/api/dashboard", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date: selectedDate,
        dutyUserId: dutyChoice || null,
        actingDutyUserId: actingChoice || null,
      }),
    });
    if (res.ok) {
      setEditingDuty(false);
      showToast("อัปเดตผู้ดูแลหน้างานเรียบร้อยแล้ว");
      fetchDashboard();
      refreshBadges();
    } else {
      showToast("ไม่สามารถอัปเดตผู้ดูแลได้", "error");
    }
  };

  const handleCopySummary = async () => {
    if (!data) return;

    const statusIcon = (workStatus: string, result: string) => {
      if (result === "PASSED") return "✅ ผ่าน";
      if (result === "ISSUE_FOUND") return "🔴 พบปัญหา";
      if (result === "CANNOT_INSPECT") return "⛔ ตรวจไม่ได้";
      if (result === "NOT_APPLICABLE") return "➖ ไม่เกี่ยวข้อง";
      if (workStatus === "WAITING_REVIEW") return "🟡 รอตรวจยืนยัน";
      if (workStatus === "IN_PROGRESS") return "🔵 กำลังทำ";
      return "⚪ ยังไม่ตรวจ";
    };

    const lines = [
      `📋 สรุปดิวตี้แผนกอาหารสด (${formatThaiDate(data.run.runDate)})`,
      `ผู้ดูแล: ${data.run.dutyUser?.name ?? "-"}${data.run.actingDutyUser ? ` (ดูแลแทน: ${data.run.actingDutyUser.name})` : ""}`,
      `✅ งานเช้าตรวจผ่าน: ${data.kpis.morningPassed}/${data.kpis.morningTotal}`,
      `🌡️ อุณหภูมิ Meat: ตรวจแล้ว ${data.kpis.tempChecked}/${data.kpis.tempTotal} (ผิดเกณฑ์ ${data.kpis.tempOutOfRange})`,
      `🟡 รอตรวจยืนยัน: ${data.kpis.waitingReview} | 🔴 เกินเวลา: ${data.kpis.overdue} | ⚠️ ปัญหาค้าง: ${data.kpis.openIssues}`,
    ];

    // 1. Morning checklist item breakdown
    const morningList = data.morningTaskReport ?? [];
    if (morningList.length > 0) {
      lines.push("", `📝 รายการตรวจงานเช้า (${data.kpis.morningPassed}/${data.kpis.morningTotal}):`);
      morningList.forEach((t, idx) => {
        const st = statusIcon(t.workStatus, t.inspectionResult);
        const timePart = t.inspectedAt ? ` (${formatThaiTime(t.inspectedAt)})` : "";
        const customNote =
          t.latestNote && t.latestNote !== "ตรวจผ่าน" && t.latestNote !== "ตรวจซ้ำผ่าน"
            ? ` • หมายเหตุ: ${t.latestNote}`
            : t.reason
            ? ` • เหตุผล: ${t.reason}`
            : "";
        lines.push(`${idx + 1}. ${t.title} — ${st}${timePart}${customNote}`);
      });
    }

    // 2. Intraday checklist item breakdown (if any)
    const intradayList = data.intradayTaskReport ?? [];
    if (intradayList.length > 0) {
      lines.push("", `🔄 รายการงานระหว่างวัน (${intradayList.length} รายการ):`);
      intradayList.forEach((t, idx) => {
        const st = statusIcon(t.workStatus, t.inspectionResult);
        const timePart = t.inspectedAt ? ` (${formatThaiTime(t.inspectedAt)})` : "";
        const customNote =
          t.latestNote && t.latestNote !== "ตรวจผ่าน" && t.latestNote !== "ตรวจซ้ำผ่าน"
            ? ` • หมายเหตุ: ${t.latestNote}`
            : "";
        lines.push(`${idx + 1}. ${t.title} — ${st}${timePart}${customNote}`);
      });
    }

    // 3. Per-cabinet Meat temperatures
    const meatTemps = data.allMeatTemps ?? [];
    if (meatTemps.length > 0) {
      lines.push("", `🌡️ อุณหภูมิตู้ Meat (${data.kpis.tempChecked}/${data.kpis.tempTotal} ตู้):`);
      meatTemps.forEach((p, idx) => {
        const num = String(idx + 1).padStart(2, "0");
        if (p.tempCelsius !== null) {
          const badge = p.isOutOfRange ? "🔴 ผิดเกณฑ์" : "ปกติ";
          lines.push(`${num}. ${p.name}: ${p.tempCelsius}°C (${badge})`);
        } else {
          lines.push(`${num}. ${p.name}: ยังไม่บันทึก`);
        }
      });
    }

    // 4. Open issues
    if (data.openIssues.length > 0) {
      lines.push("", `⚠️ ปัญหาที่ยังไม่ปิด (${data.openIssues.length}):`);
      data.openIssues.forEach((i, idx) => {
        lines.push(`${idx + 1}. ${i.locationNote}: ${i.description} (ผู้แก้: ${i.assignee?.name ?? "ยังไม่ระบุ"})`);
      });
    }

    const reportText = lines.join("\n");
    try {
      await navigator.clipboard.writeText(reportText);
      showToast("คัดลอกสรุปแบบละเอียดแล้ว พร้อมวางส่งไลน์ได้ทันที");
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = reportText;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        showToast("คัดลอกสรุปแบบละเอียดแล้ว พร้อมวางส่งไลน์ได้ทันที");
      } catch {
        showToast("คัดลอกไม่สำเร็จ", "error");
      }
    }
  };

  const kpis = data?.kpis;
  const dutyCandidates = users.filter((u) => u.roles.includes("DUTY") || u.roles.includes("MANAGER"));

  return (
    <div className="space-y-4 md:space-y-5">
      {/* Top Duty Status Banner + Filters (Adaptive: Stacks cleanly on Mobile, 2 rows on Tablet, Single bar on PC) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 md:p-4 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 text-xs md:text-sm font-semibold">
              <UserCheck className="w-4 h-4 text-teal-700" />
              <span>ดิวตี้ประจำวัน: {data?.run.dutyUser?.name ?? "ยังไม่กำหนด"}</span>
            </div>

            {data?.run.actingDutyUser && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs md:text-sm font-semibold">
                <Shield className="w-4 h-4 text-amber-600" />
                <span>ดูแลหน้างานแทนขณะนี้: {data.run.actingDutyUser.name}</span>
              </div>
            )}

            {canInspect && (
              <button
                type="button"
                onClick={() => setEditingDuty((v) => !v)}
                className="text-xs font-semibold text-teal-700 hover:text-teal-900 underline underline-offset-2 cursor-pointer"
              >
                {editingDuty ? "ยกเลิก" : "เปลี่ยนผู้ดูแล"}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopySummary}
              className="flex-1 md:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs md:text-sm font-semibold cursor-pointer"
            >
              <Copy className="w-4 h-4" />
              คัดลอกสรุปส่งไลน์
            </button>
            <button
              type="button"
              onClick={() => {
                fetchDashboard();
                refreshBadges();
              }}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
              title="รีเฟรชข้อมูล"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* Inline Duty Editor */}
        {editingDuty && canInspect && (
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-2.5 items-end">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                ดิวตี้ประจำวัน
              </label>
              <select
                value={dutyChoice}
                onChange={(e) => setDutyChoice(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">-- ไม่ระบุ --</option>
                {dutyCandidates.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                ผู้ดูแลหน้างานแทน (กรณีมอบหมายชั่วคราว)
              </label>
              <select
                value={actingChoice}
                onChange={(e) => setActingChoice(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">-- ไม่มี --</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={handleSaveDuty}
              className="h-10 rounded-xl bg-teal-700 text-white text-sm font-bold hover:bg-teal-800 cursor-pointer"
            >
              บันทึกผู้ดูแล
            </button>
          </div>
        )}

        {/* Section 7.1 Filters: Department, Assignee, Category */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-100">
          <select
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs md:text-sm font-medium text-slate-700"
            aria-label="กรองตามแผนก"
          >
            <option value="">ทุกแผนก</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                แผนก: {d.name}
              </option>
            ))}
          </select>

          <select
            value={assigneeId}
            onChange={(e) => setAssigneeId(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs md:text-sm font-medium text-slate-700"
            aria-label="กรองตามผู้รับผิดชอบ"
          >
            <option value="">ผู้รับผิดชอบทุกคน</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs md:text-sm font-medium text-slate-700"
            aria-label="กรองตามประเภทงาน"
          >
            <option value="">ทุกประเภทงาน</option>
            <option value="MORNING">งานช่วงเช้า</option>
            <option value="INTRADAY">งานระหว่างวัน</option>
            {isManager && <option value="MANAGER_ONLY">งานผู้จัดการ</option>}
          </select>
        </div>
      </div>

      {/* Empty-day Callout Banner when user hasn't picked today's schedule yet */}
      {!loading &&
        data &&
        data.kpis.morningTotal === 0 &&
        data.intradayRounds.length === 0 && (
          <div className="bg-gradient-to-r from-teal-700 to-teal-800 text-white rounded-2xl p-4 md:p-5 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="font-bold text-base flex items-center gap-2">
                <CalendarPlus className="w-5 h-5" />
                ยังไม่ได้เลือกสร้างตารางงานวันนี้ ({formatThaiDate(data.run.runDate)})
              </div>
              <p className="text-xs md:text-sm text-teal-100">
                เข้าไปติ๊กเลือกเฉพาะงานที่ต้องทำวันนี้ (หรือคัดลอกโครงสร้างจากวันก่อนหน้า) ได้ที่หน้า Checklist
              </p>
            </div>
            <Link
              href="/checklist?setup=1"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white text-teal-800 font-bold text-sm hover:bg-teal-50 shrink-0 shadow-xs"
            >
              เลือกสร้างตารางวันนี้ <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        )}

      {/* Section 7.2 KPI Summary Cards
          Adaptive Grid: Mobile 2 cols (2x3) | Tablet 3 cols (3x2) | PC 6 cols (1 row Bento) */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-2.5 md:gap-3.5">
        <Link
          href="/checklist?category=MORNING"
          className="bg-white rounded-2xl border border-slate-200 p-3.5 md:p-4 hover:border-teal-400 transition-all shadow-xs"
        >
          <div className="flex items-center justify-between text-teal-700 mb-1.5">
            <span className="text-xs font-semibold text-slate-500">งานเช้าตรวจผ่าน</span>
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div className="text-2xl md:text-3xl font-bold text-slate-900">
            {kpis ? `${kpis.morningPassed}/${kpis.morningTotal}` : "-"}
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-teal-600 rounded-full transition-all"
              style={{
                width: `${
                  kpis && kpis.morningTotal > 0
                    ? Math.round((kpis.morningPassed / kpis.morningTotal) * 100)
                    : 0
                }%`,
              }}
            />
          </div>
        </Link>

        <Link
          href="/temperature"
          className="bg-white rounded-2xl border border-slate-200 p-3.5 md:p-4 hover:border-sky-400 transition-all shadow-xs"
        >
          <div className="flex items-center justify-between text-sky-600 mb-1.5">
            <span className="text-xs font-semibold text-slate-500">อุณหภูมิตรวจแล้ว</span>
            <Thermometer className="w-4 h-4" />
          </div>
          <div className="text-2xl md:text-3xl font-bold text-slate-900">
            {kpis ? `${kpis.tempChecked}/${kpis.tempTotal}` : "-"}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">ตู้ Meat วันนี้</p>
        </Link>

        <Link
          href="/temperature?filter=OUT"
          className={`rounded-2xl border p-3.5 md:p-4 transition-all shadow-xs ${
            (kpis?.tempOutOfRange ?? 0) > 0
              ? "bg-rose-50 border-rose-300"
              : "bg-white border-slate-200 hover:border-slate-300"
          }`}
        >
          <div className="flex items-center justify-between text-rose-600 mb-1.5">
            <span className="text-xs font-semibold text-slate-600">อุณหภูมิผิดเกณฑ์</span>
            <AlertOctagon className="w-4 h-4" />
          </div>
          <div
            className={`text-2xl md:text-3xl font-bold ${
              (kpis?.tempOutOfRange ?? 0) > 0 ? "text-rose-700" : "text-slate-900"
            }`}
          >
            {kpis?.tempOutOfRange ?? 0}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">จุดที่อยู่นอก SOP</p>
        </Link>

        <Link
          href="/checklist?filter=WAITING_REVIEW"
          className={`rounded-2xl border p-3.5 md:p-4 transition-all shadow-xs ${
            (kpis?.waitingReview ?? 0) > 0
              ? "bg-amber-50 border-amber-300"
              : "bg-white border-slate-200 hover:border-slate-300"
          }`}
        >
          <div className="flex items-center justify-between text-amber-600 mb-1.5">
            <span className="text-xs font-semibold text-slate-600">รอตรวจยืนยัน</span>
            <ClipboardList className="w-4 h-4" />
          </div>
          <div
            className={`text-2xl md:text-3xl font-bold ${
              (kpis?.waitingReview ?? 0) > 0 ? "text-amber-800" : "text-slate-900"
            }`}
          >
            {kpis?.waitingReview ?? 0}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">พนักงานแจ้งเสร็จ</p>
        </Link>

        <Link
          href="/checklist?filter=OVERDUE"
          className={`rounded-2xl border p-3.5 md:p-4 transition-all shadow-xs ${
            (kpis?.overdue ?? 0) > 0
              ? "bg-rose-50 border-rose-300"
              : "bg-white border-slate-200 hover:border-slate-300"
          }`}
        >
          <div className="flex items-center justify-between text-rose-600 mb-1.5">
            <span className="text-xs font-semibold text-slate-600">งานเกินเวลา</span>
            <Clock className="w-4 h-4" />
          </div>
          <div
            className={`text-2xl md:text-3xl font-bold ${
              (kpis?.overdue ?? 0) > 0 ? "text-rose-700" : "text-slate-900"
            }`}
          >
            {kpis?.overdue ?? 0}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">เลยเป้าหมายวันนี้</p>
        </Link>

        <Link
          href="/issues"
          className={`rounded-2xl border p-3.5 md:p-4 transition-all shadow-xs ${
            (kpis?.openIssues ?? 0) > 0
              ? "bg-orange-50 border-orange-300"
              : "bg-white border-slate-200 hover:border-slate-300"
          }`}
        >
          <div className="flex items-center justify-between text-orange-600 mb-1.5">
            <span className="text-xs font-semibold text-slate-600">ปัญหายังไม่ปิด</span>
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div
            className={`text-2xl md:text-3xl font-bold ${
              (kpis?.openIssues ?? 0) > 0 ? "text-orange-700" : "text-slate-900"
            }`}
          >
            {kpis?.openIssues ?? 0}
          </div>
          <p className="text-[11px] text-slate-500 mt-1">รอแก้ / รอตรวจซ้ำ</p>
        </Link>
      </div>

      {/* Main Bento Grid: Mobile 1 col | Tablet 2 cols | PC 12-col Bento */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-4">
        {/* 1. Urgent & Morning Action Queue */}
        <section className="xl:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-base text-slate-900">
              ต้องติดตามด่วน (เกินเวลา / อุณหภูมิผิดเกณฑ์ / รอตรวจ)
            </h2>
            <Link
              href="/checklist"
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900"
            >
              ไปหน้า Checklist <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {/* Out-of-range Meat temps */}
          {data && data.tempOutOfRangeList.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold text-rose-700 uppercase">
                อุณหภูมิ Meat ผิดเกณฑ์ ({data.tempOutOfRangeList.length})
              </div>
              {data.tempOutOfRangeList.map((r) => (
                <Link
                  key={r.id}
                  href="/temperature"
                  className="flex items-center justify-between gap-3 p-3 rounded-xl bg-rose-50 border border-rose-200 hover:bg-rose-100/70"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-rose-900 truncate">
                      {r.point.name} — {r.tempCelsius}°C
                    </div>
                    <div className="text-xs text-rose-700 truncate">
                      เกณฑ์ {r.point.minTemp ?? "-"}–{r.point.maxTemp ?? "-"}°C • บันทึกเวลา {formatThaiTime(r.recordedAt)}
                      {r.assignee ? ` • ผู้รับผิดชอบ: ${r.assignee.name}` : ""}
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold shrink-0">
                    ตรวจซ้ำ
                  </span>
                </Link>
              ))}
            </div>
          )}

          {/* Waiting Review Tasks */}
          {data && data.waitingReviewTasks.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold text-amber-800 uppercase">
                พนักงานแจ้งเสร็จแล้ว รอตรวจยืนยัน ({data.waitingReviewTasks.length})
              </div>
              <div className="divide-y divide-slate-100 border border-amber-200 rounded-xl overflow-hidden">
                {data.waitingReviewTasks.map((t) => (
                  <Link
                    key={t.id}
                    href={`/checklist?filter=WAITING_REVIEW`}
                    className="flex items-center justify-between gap-2 p-3 bg-amber-50/50 hover:bg-amber-50"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-slate-900 truncate">{t.title}</div>
                      <div className="text-xs text-slate-500">
                        {t.department?.name ?? "ส่วนกลาง"} • ผู้ทำ: {t.assignee?.name ?? "-"}
                      </div>
                    </div>
                    <WorkStatusBadge status={t.workStatus} />
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Overdue Tasks */}
          {data && data.overdueTasks.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold text-rose-700 uppercase">
                งานเลยเวลาเป้าหมาย ({data.overdueTasks.length})
              </div>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {data.overdueTasks.slice(0, 6).map((t) => (
                  <Link
                    key={t.id}
                    href={`/checklist?filter=OVERDUE`}
                    className="flex items-center justify-between gap-2 p-3 hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-slate-900 truncate">{t.title}</div>
                      <div className="text-xs text-slate-500">
                        {t.department?.name ?? "ส่วนกลาง"} • ผู้รับผิดชอบ: {t.assignee?.name ?? "-"}
                      </div>
                    </div>
                    <span className="px-2 py-1 rounded-lg bg-rose-100 text-rose-800 text-xs font-bold shrink-0">
                      เป้า {t.targetTimeStr}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {data &&
            data.tempOutOfRangeList.length === 0 &&
            data.waitingReviewTasks.length === 0 &&
            data.overdueTasks.length === 0 && (
              <div className="py-10 text-center text-sm text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                ไม่มีรายการเกินเวลา อุณหภูมิผิดเกณฑ์ หรือรอตรวจค้างในขณะนี้
              </div>
            )}
        </section>

        {/* 2. Department Breakdown (Meat, Seafood, Produce, Bakery, Decila, ส่วนกลาง) */}
        <section className="xl:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-base text-slate-900">ภาพรวมรายแผนก</h2>
            <span className="text-xs text-slate-400">แตะเพื่อกรอง Checklist</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-2.5">
            {data?.deptSummary.map((d) => {
              const pct = d.total > 0 ? Math.round((d.passed / d.total) * 100) : 0;
              return (
                <Link
                  key={d.id}
                  href={`/checklist?departmentId=${d.id}`}
                  className="p-3 rounded-xl border border-slate-200 hover:border-teal-400 hover:bg-teal-50/30 transition-all block"
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: d.color }}
                      />
                      <span className="font-bold text-sm text-slate-900 truncate">{d.name}</span>
                    </div>
                    <span className="text-xs font-bold text-slate-700 shrink-0">
                      {d.passed}/{d.total} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden mb-1.5">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${pct}%`, backgroundColor: d.color }}
                    />
                  </div>
                  <div className="flex flex-wrap gap-2 text-[11px] text-slate-500">
                    {d.waitingReview > 0 && (
                      <span className="text-amber-700 font-semibold">รอตรวจ {d.waitingReview}</span>
                    )}
                    {d.overdue > 0 && (
                      <span className="text-rose-700 font-semibold">เกินเวลา {d.overdue}</span>
                    )}
                    {d.openIssues > 0 && (
                      <span className="text-orange-700 font-semibold">ปัญหาค้าง {d.openIssues}</span>
                    )}
                    {d.waitingReview === 0 && d.overdue === 0 && d.openIssues === 0 && (
                      <span>ปกติ</span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* 3. Intraday Rounds Summary (Cleaning, Replenish, Seal Basket) */}
        <section className="xl:col-span-6 bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-bold text-base text-slate-900">งานระหว่างวัน (แยกตามรอบ)</h2>
              <p className="text-xs text-slate-500">ความสะอาด • เติมสินค้า • ซีนตะกร้าคืนคลัง</p>
            </div>
            <Link
              href="/checklist?category=INTRADAY"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-teal-50 text-teal-800 border border-teal-200 text-xs font-bold hover:bg-teal-100"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              จัดการรอบ
            </Link>
          </div>

          <div className="space-y-2">
            {data?.intradayRounds.length === 0 ? (
              <p className="text-sm text-slate-400 py-6 text-center">ยังไม่มีรอบงานระหว่างวัน</p>
            ) : (
              data?.intradayRounds.map((r) => (
                <Link
                  key={r.key}
                  href="/checklist?category=INTRADAY"
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 hover:border-teal-400"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-slate-900 truncate">
                        {r.parentTitle}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-bold shrink-0">
                        {r.isAdHoc ? "งานเพิ่มเติม" : `รอบที่ ${r.roundNumber}`}
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 flex gap-3">
                      <span>ผ่าน {r.passed}/{r.total}</span>
                      {r.waitingReview > 0 && (
                        <span className="text-amber-700 font-semibold">รอตรวจ {r.waitingReview}</span>
                      )}
                      {r.issueFound > 0 && (
                        <span className="text-rose-700 font-semibold">พบปัญหา {r.issueFound}</span>
                      )}
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                </Link>
              ))
            )}
          </div>
        </section>

        {/* 4. Open Issues Tracking (Remains visible even if source task is checked!) */}
        <section className="xl:col-span-6 bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-bold text-base text-slate-900">ปัญหาที่ต้องแก้ไข (ยังไม่ปิด)</h2>
              <p className="text-xs text-slate-500">แสดงแยกต่างหากจนกว่าดิวตี้จะตรวจยืนยันปิดงาน</p>
            </div>
            <Link
              href="/issues"
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-900"
            >
              ดูทั้งหมด <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="space-y-2">
            {data?.openIssues.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                ไม่มีปัญหาค้างในขณะนี้
              </div>
            ) : (
              data?.openIssues.map((issue) => (
                <Link
                  key={issue.id}
                  href="/issues"
                  className="block p-3 rounded-xl border border-slate-200 hover:border-orange-400 hover:bg-orange-50/30 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-slate-900">{issue.locationNote}</div>
                      <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">
                        {issue.description}
                      </p>
                    </div>
                    <IssueStatusBadge status={issue.status} />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                    <span>แผนก: {issue.department?.name ?? "ส่วนกลาง"}</span>
                    <span>ผู้แก้: {issue.assignee?.name ?? "ยังไม่ระบุ"}</span>
                    {issue.dueTimeStr && (
                      <span className="text-rose-700 font-semibold">เป้าหมาย {issue.dueTimeStr}</span>
                    )}
                    <span>วันที่ {issue.dailyRun.runDate}</span>
                  </div>
                </Link>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
