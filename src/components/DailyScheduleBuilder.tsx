"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarPlus,
  CalendarDays,
  CheckSquare,
  Square,
  Copy,
  Trash2,
  X,
  Clock,
  CheckCircle2,
  Search,
  Plus,
  Settings,
  MapPin,
} from "lucide-react";
import { formatThaiDate, getTodayBangkok } from "@/lib/date";

export type BuilderSubItem = {
  id: string;
  label: string;
  departmentId: string | null;
  department: { id: string; code: string; name: string; color: string } | null;
  alreadyAdded: boolean;
};

export type BuilderTemplate = {
  id: string;
  code: string;
  title: string;
  description: string | null;
  category: "MORNING" | "INTRADAY" | "MANAGER_ONLY";
  inputType: string;
  targetTimeStr: string | null;
  allowMultipleRounds: boolean;
  sortOrder: number;
  subItems: BuilderSubItem[];
};

export type UpcomingDayInfo = {
  date: string;
  taskCount: number;
};

type DepartmentOption = {
  id: string;
  code: string;
  name: string;
  color: string;
};

type Props = {
  selectedDate: string;
  templates: BuilderTemplate[];
  departments: DepartmentOption[];
  upcomingSchedule: UpcomingDayInfo[];
  previousRunDate: string | null;
  totalTasksInDay: number;
  initialAdvanceMode?: boolean;
  isModal?: boolean;
  onClose?: () => void;
  onBuilt: (message: string, targetDates?: string[]) => Promise<void>;
  onRefreshTemplates: () => Promise<void>;
  onError: (message: string) => void;
};

function addDays(baseDateStr: string, offset: number): string {
  const [y, m, d] = baseDateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offset, 12, 0, 0));
  return dt.toISOString().slice(0, 10);
}

function shortDayLabel(dateStr: string, todayStr: string): string {
  if (dateStr === todayStr) return "วันนี้";
  if (dateStr === addDays(todayStr, 1)) return "พรุ่งนี้";
  if (dateStr === addDays(todayStr, 2)) return "มะรืน";
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(dt);
}

export function DailyScheduleBuilder({
  selectedDate,
  templates,
  departments,
  upcomingSchedule,
  previousRunDate,
  totalTasksInDay,
  initialAdvanceMode = false,
  isModal = false,
  onClose,
  onBuilt,
  onRefreshTemplates,
  onError,
}: Props) {
  const todayStr = getTodayBangkok();
  const tomorrowStr = addDays(todayStr, 1);

  // Target dates (1 day or multiple advance dates!)
  const [targetDates, setTargetDates] = useState<string[]>(() =>
    initialAdvanceMode ? [tomorrowStr] : [selectedDate]
  );
  const [customDateInput, setCustomDateInput] = useState("");

  // Map of templateId -> selected subItemIds (or ["__SELF__"] if no subItems)
  const [selectedMap, setSelectedMap] = useState<Record<string, string[]>>({});
  const [timeOverrides, setTimeOverrides] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Quick inline "+ เพิ่มจุดที่จะทำ" inside a template card
  const [addingPointForTpl, setAddingPointForTpl] = useState<string | null>(null);
  const [newPointLabel, setNewPointLabel] = useState("");
  const [newPointDeptId, setNewPointDeptId] = useState("");
  const [savingPoint, setSavingPoint] = useState(false);

  // Only treat sub.alreadyAdded as locked when building solely for the currently viewed date
  const isSingleSelectedDate =
    targetDates.length === 1 && targetDates[0] === selectedDate;

  const isSubLocked = (sub: BuilderSubItem) =>
    isSingleSelectedDate && sub.alreadyAdded;

  const toggleTargetDate = (d: string) => {
    setTargetDates((prev) => {
      if (prev.includes(d)) {
        if (prev.length === 1) return prev; // keep at least 1 date selected
        return prev.filter((x) => x !== d);
      }
      return [...prev, d].sort();
    });
  };

  const addCustomDate = (d: string) => {
    if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
    setTargetDates((prev) => (prev.includes(d) ? prev : [...prev, d].sort()));
    setCustomDateInput("");
  };

  const setDateRangePreset = (startOffset: number, daysCount: number) => {
    const arr = Array.from({ length: daysCount }, (_, i) =>
      addDays(todayStr, startOffset + i)
    );
    setTargetDates(arr);
  };

  const getAvailableSubIds = (tpl: BuilderTemplate): string[] => {
    if (tpl.subItems.length === 0) return ["__SELF__"];
    return tpl.subItems.filter((s) => !isSubLocked(s)).map((s) => s.id);
  };

  const toggleTemplate = (tpl: BuilderTemplate) => {
    const avail = getAvailableSubIds(tpl);
    if (avail.length === 0) return;
    setSelectedMap((prev) => {
      const curr = prev[tpl.id] ?? [];
      if (curr.length === avail.length) {
        const next = { ...prev };
        delete next[tpl.id];
        return next;
      }
      return { ...prev, [tpl.id]: avail };
    });
  };

  const toggleSubItem = (tplId: string, subId: string) => {
    setSelectedMap((prev) => {
      const curr = prev[tplId] ?? [];
      const exists = curr.includes(subId);
      const updated = exists ? curr.filter((x) => x !== subId) : [...curr, subId];
      if (updated.length === 0) {
        const next = { ...prev };
        delete next[tplId];
        return next;
      }
      return { ...prev, [tplId]: updated };
    });
  };

  const applyPreset = (filterFn: (t: BuilderTemplate) => boolean) => {
    const next: Record<string, string[]> = {};
    for (const tpl of templates) {
      if (!filterFn(tpl)) continue;
      const avail = getAvailableSubIds(tpl);
      if (avail.length > 0) {
        next[tpl.id] = avail;
      }
    }
    setSelectedMap(next);
  };

  const handleQuickAddPoint = async (tplId: string) => {
    if (!newPointLabel.trim()) {
      onError("กรุณากรอกชื่อจุดที่จะทำ");
      return;
    }
    setSavingPoint(true);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "SUBITEM",
          templateId: tplId,
          label: newPointLabel.trim(),
          departmentId: newPointDeptId || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onError(data.error || "เพิ่มจุดไม่สำเร็จ");
      } else {
        const createdId: string | undefined = data.subItem?.id;
        setNewPointLabel("");
        setNewPointDeptId("");
        setAddingPointForTpl(null);
        await onRefreshTemplates();
        if (createdId) {
          setSelectedMap((prev) => {
            const curr = prev[tplId] ?? [];
            return {
              ...prev,
              [tplId]: curr.includes(createdId) ? curr : [...curr, createdId],
            };
          });
        }
      }
    } finally {
      setSavingPoint(false);
    }
  };

  const handleQuickDeletePoint = async (tplId: string, subId: string) => {
    setSavingPoint(true);
    try {
      const res = await fetch("/api/settings", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity: "SUBITEM", id: subId }),
      });
      if (!res.ok) {
        onError("ลบจุดไม่สำเร็จ");
      } else {
        setSelectedMap((prev) => {
          const curr = prev[tplId] ?? [];
          const nextIds = curr.filter((x) => x !== subId);
          if (nextIds.length === 0) {
            const copy = { ...prev };
            delete copy[tplId];
            return copy;
          }
          return { ...prev, [tplId]: nextIds };
        });
        await onRefreshTemplates();
      }
    } finally {
      setSavingPoint(false);
    }
  };

  const selectedStats = useMemo(() => {
    let tplCount = 0;
    let subCount = 0;
    for (const [, subIds] of Object.entries(selectedMap)) {
      if (subIds.length > 0) {
        tplCount += 1;
        subCount += subIds.length;
      }
    }
    return { tplCount, subCount };
  }, [selectedMap]);

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter((t) => {
      const hay = `${t.title} ${t.description ?? ""} ${t.subItems.map((s) => s.label).join(" ")}`.toLowerCase();
      return hay.includes(q);
    });
  }, [templates, search]);

  const sections: {
    key: string;
    title: string;
    badgeCls: string;
    items: BuilderTemplate[];
  }[] = [
    {
      key: "MORNING",
      title: "งานช่วงเช้า",
      badgeCls: "bg-teal-100 text-teal-800",
      items: filteredTemplates.filter((t) => t.category === "MORNING"),
    },
    {
      key: "INTRADAY",
      title: "งานระหว่างวัน (สร้างรอบเพิ่มภายหลังได้)",
      badgeCls: "bg-sky-100 text-sky-800",
      items: filteredTemplates.filter((t) => t.category === "INTRADAY"),
    },
    {
      key: "MANAGER_ONLY",
      title: "งานเฉพาะผู้จัดการ",
      badgeCls: "bg-purple-100 text-purple-800",
      items: filteredTemplates.filter((t) => t.category === "MANAGER_ONLY"),
    },
  ].filter((sec) => sec.items.length > 0);

  const handleBuild = async () => {
    const selections = Object.entries(selectedMap)
      .filter(([, subIds]) => subIds.length > 0)
      .map(([templateId, subIds]) => ({
        templateId,
        subItemIds: subIds.includes("__SELF__") ? undefined : subIds,
        targetTimeStr:
          timeOverrides[templateId] !== undefined ? timeOverrides[templateId] || null : undefined,
      }));

    if (selections.length === 0) {
      onError("กรุณาติ๊กเลือกอย่างน้อย 1 จุดก่อนสร้างตารางงาน");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dates: targetDates,
          mode: "BUILD_DAY",
          selections,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onError(data.error || "สร้างตารางงานไม่สำเร็จ");
      } else {
        setSelectedMap({});
        const dayMsg =
          targetDates.length > 1
            ? `สร้างตารางงานล่วงหน้า ${targetDates.length} วันเรียบร้อย (รวม ${data.createdCount} จุด)`
            : `เพิ่มรายการเข้าตารางวันที่ ${formatThaiDate(targetDates[0])} แล้ว ${data.createdCount} จุด`;
        await onBuilt(dayMsg, targetDates);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyPrevious = async () => {
    setSubmitting(true);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dates: targetDates,
          mode: "COPY_PREVIOUS",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onError(data.error || "คัดลอกจากวันก่อนหน้าไม่สำเร็จ");
      } else {
        await onBuilt(
          `คัดลอกตารางจาก ${data.copiedFrom} ไปยัง ${targetDates.length} วันแล้ว (รวม ${data.createdCount} จุด)`,
          targetDates
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleClearUnstarted = async () => {
    setSubmitting(true);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: selectedDate,
          mode: "CLEAR_UNSTARTED",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onError(data.error || "ล้างรายการไม่สำเร็จ");
      } else {
        await onBuilt(`ล้างรายการที่ยังไม่เริ่มออกแล้ว ${data.deletedCount} จุด`);
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Extra custom dates chosen beyond the 7-day strip
  const upcomingSet = new Set(upcomingSchedule.map((u) => u.date));
  const extraCustomDates = targetDates.filter((d) => !upcomingSet.has(d));

  const inner = (
    <div
      className={`bg-white flex flex-col overflow-hidden ${
        isModal
          ? "w-full md:max-w-5xl rounded-t-3xl md:rounded-2xl shadow-2xl max-h-[92dvh]"
          : "rounded-2xl border border-slate-200 shadow-xs"
      }`}
    >
      {/* Header */}
      <div className="p-4 border-b border-slate-200 bg-gradient-to-r from-teal-50/80 to-white flex items-start justify-between gap-3">
        <div>
          <h2 className="font-bold text-base md:text-lg text-slate-900 flex items-center gap-2">
            <CalendarPlus className="w-5 h-5 text-teal-700 shrink-0" />
            เลือกสร้างตารางงาน (วันนี้ / ล่วงหน้าหลายวัน)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            เลือกได้ทั้งวันเดียวหรือสร้างล่วงหน้าหลายวันพร้อมกัน • แตะเลือกเฉพาะจุดที่ต้องทำในแต่ละงานได้ทันที
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <Link
            href="/settings?tab=templates"
            className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50"
          >
            <Settings className="w-3.5 h-3.5" />
            ตั้งค่าแม่แบบทั้งหมด
          </Link>
          {isModal && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
              aria-label="ปิด"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Advance Multi-Date Selector Panel */}
      <div className="p-3 md:p-4 border-b border-slate-200 bg-sky-50/50 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-800 inline-flex items-center gap-1.5">
            <CalendarDays className="w-4 h-4 text-sky-700" />
            วันที่ต้องการสร้างตาราง (เลือกแล้ว {targetDates.length} วัน)
          </span>

          {/* Quick Advance Range Presets */}
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setTargetDates([todayStr])}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                targetDates.length === 1 && targetDates[0] === todayStr
                  ? "bg-sky-700 text-white border-sky-700"
                  : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
              }`}
            >
              วันนี้
            </button>
            <button
              type="button"
              onClick={() => setTargetDates([tomorrowStr])}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                targetDates.length === 1 && targetDates[0] === tomorrowStr
                  ? "bg-sky-700 text-white border-sky-700"
                  : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
              }`}
            >
              พรุ่งนี้
            </button>
            <button
              type="button"
              onClick={() => setDateRangePreset(1, 3)}
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white text-sky-800 border border-sky-300 hover:bg-sky-100 cursor-pointer"
            >
              ล่วงหน้า 3 วัน
            </button>
            <button
              type="button"
              onClick={() => setDateRangePreset(1, 7)}
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white text-sky-800 border border-sky-300 hover:bg-sky-100 cursor-pointer"
            >
              ล่วงหน้า 7 วัน
            </button>
          </div>
        </div>

        {/* 7-Day Tap-to-Toggle Pills + Custom Future Date Picker */}
        <div className="flex flex-wrap items-center gap-1.5">
          {upcomingSchedule.map((u) => {
            const picked = targetDates.includes(u.date);
            return (
              <button
                key={u.date}
                type="button"
                onClick={() => toggleTargetDate(u.date)}
                className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                  picked
                    ? "bg-sky-700 text-white border-sky-700 shadow-xs"
                    : "bg-white text-slate-700 border-slate-200 hover:border-sky-400"
                }`}
              >
                <span>{picked ? "✓ " : ""}{shortDayLabel(u.date, todayStr)}</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                    picked
                      ? "bg-white/20 text-white"
                      : u.taskCount > 0
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {u.taskCount > 0 ? `${u.taskCount} จุด` : "ว่าง"}
                </span>
              </button>
            );
          })}

          {/* Custom extra future dates chosen */}
          {extraCustomDates.map((d) => (
            <span
              key={d}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-sky-700 text-white text-xs font-semibold"
            >
              <span>✓ {formatThaiDate(d)}</span>
              {targetDates.length > 1 && (
                <button
                  type="button"
                  onClick={() => toggleTargetDate(d)}
                  className="hover:text-rose-200 cursor-pointer"
                  aria-label="ลบวันที่"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </span>
          ))}

          {/* Add any custom future date */}
          <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-dashed border-sky-400 text-sky-800 text-xs font-bold cursor-pointer hover:bg-sky-50">
            <Plus className="w-3.5 h-3.5" />
            <span>เพิ่มวันอื่น</span>
            <input
              type="date"
              min={todayStr}
              value={customDateInput}
              onChange={(e) => addCustomDate(e.target.value)}
              className="w-0 h-0 opacity-0 absolute"
            />
          </label>
        </div>
      </div>

      {/* Quick Preset Controls + Search */}
      <div className="p-3 md:p-4 border-b border-slate-100 bg-slate-50/70 space-y-2.5">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => applyPreset(() => true)}
            className="px-3 py-1.5 rounded-xl bg-teal-700 text-white text-xs font-bold hover:bg-teal-800 cursor-pointer"
          >
            เลือกทั้งหมด
          </button>
          <button
            type="button"
            onClick={() => applyPreset((t) => t.category === "MORNING")}
            className="px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-100 cursor-pointer"
          >
            เฉพาะงานช่วงเช้า
          </button>
          <button
            type="button"
            onClick={() => applyPreset((t) => t.category === "INTRADAY")}
            className="px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-100 cursor-pointer"
          >
            เฉพาะงานระหว่างวัน
          </button>
          <button
            type="button"
            onClick={() => setSelectedMap({})}
            className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-500 text-xs font-semibold hover:bg-slate-100 cursor-pointer"
          >
            ล้างที่ติ๊ก
          </button>
          {previousRunDate && (
            <button
              type="button"
              disabled={submitting}
              onClick={handleCopyPrevious}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-300 text-sky-800 text-xs font-bold hover:bg-sky-100 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              คัดลอกจาก {previousRunDate}
            </button>
          )}
          {isSingleSelectedDate && totalTasksInDay > 0 && (
            <button
              type="button"
              disabled={submitting}
              onClick={handleClearUnstarted}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold hover:bg-rose-100 cursor-pointer ml-auto"
            >
              <Trash2 className="w-3.5 h-3.5" />
              ล้างงานที่ยังไม่เริ่ม
            </button>
          )}
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาชื่องาน หรือชื่อจุดที่จะทำ..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:border-teal-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Template Picker List — Points ALWAYS VISIBLE for direct selection */}
      <div className={`p-3 md:p-4 space-y-5 overflow-y-auto ${isModal ? "flex-1" : ""}`}>
        {sections.map((sec) => (
          <div key={sec.key} className="space-y-2.5">
            <div className="flex items-center gap-2">
              <span className={`px-2.5 py-0.5 rounded-lg text-xs font-bold ${sec.badgeCls}`}>
                {sec.title}
              </span>
              <span className="text-xs text-slate-400">({sec.items.length} งาน)</span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {sec.items.map((tpl) => {
                const avail = getAvailableSubIds(tpl);
                const chosen = selectedMap[tpl.id] ?? [];
                const allAddedAlready = avail.length === 0;
                const isAllChecked = !allAddedAlready && chosen.length === avail.length;
                const isPartial = chosen.length > 0 && chosen.length < avail.length;
                const timeValue =
                  timeOverrides[tpl.id] !== undefined
                    ? timeOverrides[tpl.id]
                    : tpl.targetTimeStr ?? "";
                const isAddingHere = addingPointForTpl === tpl.id;

                return (
                  <div
                    key={tpl.id}
                    className={`rounded-2xl border-2 p-3.5 transition-all space-y-2.5 ${
                      allAddedAlready
                        ? "border-emerald-200 bg-emerald-50/40"
                        : isAllChecked || isPartial
                        ? "border-teal-600 bg-teal-50/35 shadow-xs"
                        : "border-slate-200 bg-white hover:border-slate-300"
                    }`}
                  >
                    {/* Top Row: Master Checkbox + Title + Target Time */}
                    <div className="flex items-start gap-2.5">
                      <button
                        type="button"
                        disabled={allAddedAlready}
                        onClick={() => toggleTemplate(tpl)}
                        className="mt-0.5 shrink-0 cursor-pointer disabled:cursor-default"
                        aria-label={`เลือกทั้งหมดของ ${tpl.title}`}
                      >
                        {allAddedAlready ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                        ) : isAllChecked ? (
                          <CheckSquare className="w-5 h-5 text-teal-700" />
                        ) : isPartial ? (
                          <CheckSquare className="w-5 h-5 text-amber-600" />
                        ) : (
                          <Square className="w-5 h-5 text-slate-400" />
                        )}
                      </button>

                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            disabled={allAddedAlready}
                            onClick={() => toggleTemplate(tpl)}
                            className="text-left font-bold text-sm text-slate-900 leading-snug cursor-pointer disabled:cursor-default"
                          >
                            {tpl.sortOrder}. {tpl.title}
                          </button>

                          <div className="inline-flex items-center gap-1 text-[11px] text-slate-600 shrink-0">
                            <Clock className="w-3.5 h-3.5 text-slate-400" />
                            <input
                              type="time"
                              disabled={allAddedAlready}
                              value={timeValue}
                              onChange={(e) =>
                                setTimeOverrides((prev) => ({
                                  ...prev,
                                  [tpl.id]: e.target.value,
                                }))
                              }
                              className="rounded-lg border border-slate-200 bg-white px-1.5 py-0.5 text-xs disabled:opacity-60"
                              aria-label="เวลาเป้าหมาย"
                            />
                          </div>
                        </div>

                        {tpl.description && (
                          <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                            {tpl.description}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Points ("จุดที่จะทำ") — Always visible as direct tap-to-pick pills! */}
                    <div className="pt-2 border-t border-slate-200/70 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-slate-500 inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-teal-700" />
                          จุดที่จะทำ ({tpl.subItems.length} จุด)
                          {!allAddedAlready && chosen.length > 0 && (
                            <span className="text-teal-700 font-bold">
                              • เลือก {chosen.length}/{avail.length}
                            </span>
                          )}
                        </span>

                        <button
                          type="button"
                          onClick={() => {
                            setAddingPointForTpl(isAddingHere ? null : tpl.id);
                            setNewPointLabel("");
                            setNewPointDeptId("");
                          }}
                          className="inline-flex items-center gap-0.5 text-[11px] font-bold text-teal-700 hover:text-teal-900 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          เพิ่มจุด
                        </button>
                      </div>

                      {/* Selectable Point Pills */}
                      <div className="flex flex-wrap gap-1.5">
                        {tpl.subItems.map((sub) => {
                          const locked = isSubLocked(sub);
                          const picked = chosen.includes(sub.id);
                          return (
                            <div
                              key={sub.id}
                              className={`inline-flex items-center rounded-xl border text-xs font-semibold transition-all overflow-hidden ${
                                locked
                                  ? "bg-emerald-100 border-emerald-200 text-emerald-800"
                                  : picked
                                  ? "bg-teal-700 border-teal-700 text-white shadow-xs"
                                  : "bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100"
                              }`}
                            >
                              <button
                                type="button"
                                disabled={locked}
                                onClick={() => toggleSubItem(tpl.id, sub.id)}
                                className="px-2.5 py-1.5 inline-flex items-center gap-1 cursor-pointer disabled:cursor-default"
                              >
                                <span>{locked ? "✓" : picked ? "✓" : "+"}</span>
                                <span>{sub.label}</span>
                              </button>
                              {!locked && tpl.subItems.length > 1 && (
                                <button
                                  type="button"
                                  disabled={savingPoint}
                                  onClick={() => handleQuickDeletePoint(tpl.id, sub.id)}
                                  className={`px-1.5 py-1.5 border-l cursor-pointer ${
                                    picked
                                      ? "border-teal-600 text-teal-100 hover:bg-rose-600 hover:text-white"
                                      : "border-slate-200 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                  }`}
                                  title="ลบจุดนี้ออกจากแม่แบบ"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Inline Quick Add Point Form */}
                      {isAddingHere && (
                        <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row gap-1.5">
                          <input
                            type="text"
                            value={newPointLabel}
                            onChange={(e) => setNewPointLabel(e.target.value)}
                            placeholder="ชื่อจุดใหม่ เช่น ตู้เย็น 3 / โซนปลาสด"
                            className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                          <select
                            value={newPointDeptId}
                            onChange={(e) => setNewPointDeptId(e.target.value)}
                            className="sm:w-36 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                          >
                            <option value="">-- แผนก --</option>
                            {departments.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.name}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={savingPoint || !newPointLabel.trim()}
                            onClick={() => handleQuickAddPoint(tpl.id)}
                            className="px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-bold hover:bg-teal-800 disabled:opacity-50 cursor-pointer shrink-0"
                          >
                            บันทึกจุด
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Sticky Footer Action Bar */}
      <div className="p-3.5 md:p-4 border-t border-slate-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 safe-pb">
        <div className="text-xs md:text-sm text-slate-600">
          {selectedStats.subCount > 0 ? (
            <span>
              เลือกไว้ <b className="text-teal-800">{selectedStats.tplCount} งาน</b> (
              <b className="text-teal-800">{selectedStats.subCount} จุด/วัน</b>) •{" "}
              <b className="text-sky-800">
                {targetDates.length > 1
                  ? `ล่วงหน้า ${targetDates.length} วัน`
                  : shortDayLabel(targetDates[0], todayStr)}
              </b>
            </span>
          ) : (
            <span>เลือกวันที่และแตะติ๊กจุดที่ต้องการทำ</span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {isModal && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold cursor-pointer"
            >
              ปิด
            </button>
          )}
          <button
            type="button"
            disabled={submitting || selectedStats.subCount === 0}
            onClick={handleBuild}
            className="flex-1 sm:flex-none px-5 py-2.5 rounded-xl bg-teal-700 text-white text-sm font-bold hover:bg-teal-800 disabled:opacity-40 shadow-xs cursor-pointer"
          >
            {submitting
              ? "กำลังสร้างตาราง..."
              : targetDates.length > 1
              ? `สร้างตารางล่วงหน้า ${targetDates.length} วัน (${selectedStats.subCount * targetDates.length} จุด)`
              : `สร้างตาราง ${shortDayLabel(targetDates[0], todayStr)} (${selectedStats.subCount} จุด)`}
          </button>
        </div>
      </div>
    </div>
  );

  if (isModal) {
    return (
      <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 md:p-4">
        {inner}
      </div>
    );
  }

  return inner;
}
