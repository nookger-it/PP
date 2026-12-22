"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Thermometer,
  AlertOctagon,
  CheckCircle2,
  History,
  Save,
  Settings,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { useApp } from "@/components/AppContext";
import { formatThaiTime } from "@/lib/date";

type TempReading = {
  id: string;
  tempCelsius: number;
  minTempSnapshot: number | null;
  maxTempSnapshot: number | null;
  isOutOfRange: boolean;
  isRecheck: boolean;
  actionNote: string | null;
  recordedAt: string;
  recordedBy: { id: string; name: string };
  assignee: { id: string; name: string } | null;
};

type TempRow = {
  point: {
    id: string;
    code: string;
    name: string;
    minTemp: number | null;
    maxTemp: number | null;
    sopNote: string | null;
    sortOrder: number;
  };
  latest: TempReading | null;
  history: TempReading[];
};

function TemperatureContent() {
  const searchParams = useSearchParams();
  const { selectedDate, users, canInspect, showToast, refreshBadges } = useApp();

  const [rows, setRows] = useState<TempRow[]>([]);
  const [summary, setSummary] = useState({ total: 0, checked: 0, outOfRange: 0, inRange: 0 });
  const [filter, setFilter] = useState<string>(searchParams.get("filter") || "ALL");
  const [loading, setLoading] = useState(true);

  // Per-point input state (never prefilled with yesterday's values!)
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [assignees, setAssignees] = useState<Record<string, string>>({});
  const [expandedHistory, setExpandedHistory] = useState<Record<string, boolean>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const fetchTemps = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/temperatures?date=${selectedDate}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setRows(data.rows ?? []);
        setSummary(data.summary ?? { total: 0, checked: 0, outOfRange: 0, inRange: 0 });
      }
    } finally {
      setLoading(false);
    }
  }, [selectedDate]);

  useEffect(() => {
    setInputs({});
    setNotes({});
    fetchTemps();
  }, [fetchTemps]);

  const handleRecord = async (row: TempRow, nextPointId?: string) => {
    const raw = (inputs[row.point.id] ?? "").trim();
    const val = parseFloat(raw);
    if (raw === "" || Number.isNaN(val)) {
      showToast("กรุณากรอกค่าอุณหภูมิจริงเป็นตัวเลข (°C)", "error");
      return;
    }

    const willBeOut =
      (row.point.minTemp !== null && val < row.point.minTemp) ||
      (row.point.maxTemp !== null && val > row.point.maxTemp);

    setSavingId(row.point.id);
    try {
      const res = await fetch("/api/temperatures", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: selectedDate,
          pointId: row.point.id,
          tempCelsius: val,
          actionNote: notes[row.point.id] || undefined,
          assigneeId: assignees[row.point.id] || undefined,
          createIssueIfOutOfRange: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "บันทึกไม่สำเร็จ", "error");
      } else {
        showToast(
          willBeOut
            ? `⚠️ ${row.point.name}: ${val}°C ผิดเกณฑ์! แจ้งเตือนและเปิดรายการติดตามแล้ว`
            : `✓ บันทึก ${row.point.name}: ${val}°C เรียบร้อย`,
          willBeOut ? "error" : "success"
        );
        setInputs((prev) => ({ ...prev, [row.point.id]: "" }));
        setNotes((prev) => ({ ...prev, [row.point.id]: "" }));
        await fetchTemps();
        refreshBadges();
        if (nextPointId && inputRefs.current[nextPointId]) {
          inputRefs.current[nextPointId]?.focus();
        }
      }
    } finally {
      setSavingId(null);
    }
  };

  const filteredRows = rows.filter((r) => {
    if (filter === "UNCHECKED") return r.latest === null;
    if (filter === "OUT") return Boolean(r.latest?.isOutOfRange);
    if (filter === "OK") return Boolean(r.latest && !r.latest.isOutOfRange);
    return true;
  });

  return (
    <div className="space-y-4">
      {/* Header Summary Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="font-bold text-base md:text-lg text-slate-900 flex items-center gap-2">
              <Thermometer className="w-5 h-5 text-sky-600" />
              ฟอร์มตรวจอุณหภูมิทุกโต๊ะ Meat (เรียงตามลำดับเดินตรวจจริง)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              ต้องกรอกค่าที่วัดจริงทุกวัน (ไม่ดึงค่าเมื่อวานอัตโนมัติ) • ตรวจซ้ำจะเก็บเป็นประวัติเพิ่มโดยไม่ลบค่าครั้งแรก
            </p>
          </div>

          {canInspect && (
            <Link
              href="/settings?tab=points"
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold shrink-0"
            >
              <Settings className="w-4 h-4" />
              ปรับจำนวน/ชื่อโต๊ะและเกณฑ์ °C
            </Link>
          )}
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <button
            type="button"
            onClick={() => setFilter("ALL")}
            className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
              filter === "ALL" ? "border-teal-600 bg-teal-50/70" : "border-slate-200 bg-slate-50"
            }`}
          >
            <div className="text-[11px] font-semibold text-slate-500">ตรวจแล้ว / ทั้งหมด</div>
            <div className="text-xl font-bold text-slate-900">
              {summary.checked} / {summary.total}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilter("UNCHECKED")}
            className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
              filter === "UNCHECKED"
                ? "border-slate-800 bg-slate-100"
                : "border-slate-200 bg-slate-50"
            }`}
          >
            <div className="text-[11px] font-semibold text-slate-500">ยังไม่บันทึก</div>
            <div className="text-xl font-bold text-slate-800">
              {summary.total - summary.checked}
            </div>
          </button>

          <button
            type="button"
            onClick={() => setFilter("OK")}
            className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
              filter === "OK"
                ? "border-emerald-600 bg-emerald-50"
                : "border-slate-200 bg-slate-50"
            }`}
          >
            <div className="text-[11px] font-semibold text-emerald-700">อยู่ในเกณฑ์</div>
            <div className="text-xl font-bold text-emerald-700">{summary.inRange}</div>
          </button>

          <button
            type="button"
            onClick={() => setFilter("OUT")}
            className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
              filter === "OUT"
                ? "border-rose-600 bg-rose-50"
                : summary.outOfRange > 0
                ? "border-rose-300 bg-rose-50/70"
                : "border-slate-200 bg-slate-50"
            }`}
          >
            <div className="text-[11px] font-semibold text-rose-700">ผิดเกณฑ์ SOP</div>
            <div className="text-xl font-bold text-rose-700">{summary.outOfRange}</div>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-400">
          กำลังโหลดรายการโต๊ะ Meat...
        </div>
      ) : (
        <>
          {/* =================================================================
              1. PC / DESKTOP HIGH-DENSITY MATRIX TABLE (>= 1280px)
                 Supports Tab / Enter keyboard rapid data entry for all 20 tables!
             ================================================================= */}
          <div className="hidden xl:block bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                <tr>
                  <th className="py-3 px-3 text-left w-14">#</th>
                  <th className="py-3 px-3 text-left">จุดตรวจ / โต๊ะ Meat</th>
                  <th className="py-3 px-3 text-left w-28">เกณฑ์ (°C)</th>
                  <th className="py-3 px-3 text-left w-44">ค่าล่าสุดวันนี้</th>
                  <th className="py-3 px-3 text-left w-40">กรอกค่าใหม่ / ตรวจซ้ำ</th>
                  <th className="py-3 px-3 text-left">หมายเหตุ / ผู้รับผิดชอบเมื่อผิดเกณฑ์</th>
                  <th className="py-3 px-3 text-right w-32">บันทึก</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map((row, idx) => {
                  const nextId = filteredRows[idx + 1]?.point.id;
                  const valNum = parseFloat(inputs[row.point.id] ?? "");
                  const previewOut =
                    !Number.isNaN(valNum) &&
                    ((row.point.minTemp !== null && valNum < row.point.minTemp) ||
                      (row.point.maxTemp !== null && valNum > row.point.maxTemp));

                  return (
                    <React.Fragment key={row.point.id}>
                      <tr
                        className={`${
                          row.latest?.isOutOfRange
                            ? "bg-rose-50/60"
                            : row.latest
                            ? "bg-emerald-50/20"
                            : "hover:bg-slate-50"
                        }`}
                      >
                        <td className="py-2.5 px-3 font-mono text-xs text-slate-400">
                          {String(row.point.sortOrder).padStart(2, "0")}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-900">{row.point.name}</div>
                          <div className="text-[11px] text-slate-400">{row.point.code}</div>
                        </td>
                        <td className="py-2.5 px-3 text-xs font-semibold text-slate-600">
                          {row.point.minTemp ?? "-"} ถึง {row.point.maxTemp ?? "-"}°C
                        </td>
                        <td className="py-2.5 px-3">
                          {row.latest ? (
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`font-bold text-base ${
                                    row.latest.isOutOfRange ? "text-rose-700" : "text-emerald-700"
                                  }`}
                                >
                                  {row.latest.tempCelsius}°C
                                </span>
                                {row.latest.isOutOfRange ? (
                                  <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">
                                    ผิดเกณฑ์
                                  </span>
                                ) : (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                                    ปกติ
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {formatThaiTime(row.latest.recordedAt)} • {row.latest.recordedBy.name}
                                {row.history.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedHistory((p) => ({
                                        ...p,
                                        [row.point.id]: !p[row.point.id],
                                      }))
                                    }
                                    className="ml-2 text-teal-700 underline cursor-pointer"
                                  >
                                    ประวัติ ({row.history.length})
                                  </button>
                                )}
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">ยังไม่บันทึกวันนี้</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-1">
                            <input
                              ref={(el) => {
                                inputRefs.current[row.point.id] = el;
                              }}
                              type="number"
                              step="0.1"
                              inputMode="decimal"
                              value={inputs[row.point.id] ?? ""}
                              onChange={(e) =>
                                setInputs((p) => ({ ...p, [row.point.id]: e.target.value }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleRecord(row, nextId);
                                }
                              }}
                              placeholder={row.latest ? "ค่าตรวจซ้ำ" : "กรอก °C"}
                              className={`w-28 px-2.5 py-1.5 rounded-lg border text-sm font-bold ${
                                previewOut
                                  ? "border-rose-500 bg-rose-50 text-rose-800"
                                  : "border-slate-300 bg-white"
                              }`}
                            />
                            <span className="text-xs text-slate-400">°C</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={notes[row.point.id] ?? ""}
                              onChange={(e) =>
                                setNotes((p) => ({ ...p, [row.point.id]: e.target.value }))
                              }
                              placeholder="การดำเนินการ / หมายเหตุ..."
                              className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                            />
                            <select
                              value={assignees[row.point.id] ?? ""}
                              onChange={(e) =>
                                setAssignees((p) => ({ ...p, [row.point.id]: e.target.value }))
                              }
                              className="w-36 px-2 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                            >
                              <option value="">ผู้รับผิดชอบ</option>
                              {users.map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            disabled={savingId === row.point.id || !(inputs[row.point.id] ?? "").trim()}
                            onClick={() => handleRecord(row, nextId)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-bold hover:bg-teal-800 disabled:opacity-40 cursor-pointer"
                          >
                            <Save className="w-3.5 h-3.5" />
                            {row.latest ? "ตรวจซ้ำ" : "บันทึก"}
                          </button>
                        </td>
                      </tr>

                      {expandedHistory[row.point.id] && row.history.length > 0 && (
                        <tr className="bg-slate-50">
                          <td colSpan={7} className="px-6 py-2.5">
                            <div className="text-xs font-bold text-slate-600 mb-1.5">
                              ประวัติการวัดทั้งหมดวันนี้ ({row.point.name}) — ไม่ลบค่าเดิม:
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {row.history.map((h) => (
                                <div
                                  key={h.id}
                                  className={`px-2.5 py-1.5 rounded-lg border text-xs ${
                                    h.isOutOfRange
                                      ? "bg-rose-50 border-rose-200 text-rose-800"
                                      : "bg-white border-slate-200 text-slate-700"
                                  }`}
                                >
                                  <b>{h.tempCelsius}°C</b> ({formatThaiTime(h.recordedAt)} •{" "}
                                  {h.recordedBy.name}
                                  {h.isRecheck ? " • ตรวจซ้ำ" : ""})
                                  {h.actionNote ? ` — ${h.actionNote}` : ""}
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* =================================================================
              2. MOBILE (1-Col Quick Walk) & TABLET / iPAD (2-Col Touch Grid)
             ================================================================= */}
          <div className="xl:hidden grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredRows.map((row) => {
              const valNum = parseFloat(inputs[row.point.id] ?? "");
              const previewOut =
                !Number.isNaN(valNum) &&
                ((row.point.minTemp !== null && valNum < row.point.minTemp) ||
                  (row.point.maxTemp !== null && valNum > row.point.maxTemp));

              return (
                <div
                  key={row.point.id}
                  className={`rounded-2xl border p-3.5 shadow-xs space-y-3 ${
                    row.latest?.isOutOfRange
                      ? "bg-rose-50/70 border-rose-300"
                      : row.latest
                      ? "bg-white border-emerald-200"
                      : "bg-white border-slate-200"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-mono text-slate-400">
                        #{String(row.point.sortOrder).padStart(2, "0")} • เกณฑ์{" "}
                        {row.point.minTemp ?? "-"} ถึง {row.point.maxTemp ?? "-"}°C
                      </div>
                      <h3 className="font-bold text-sm text-slate-900">{row.point.name}</h3>
                    </div>

                    {row.latest ? (
                      <div className="text-right shrink-0">
                        <div
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl font-bold text-sm ${
                            row.latest.isOutOfRange
                              ? "bg-rose-600 text-white"
                              : "bg-emerald-100 text-emerald-800"
                          }`}
                        >
                          {row.latest.isOutOfRange ? (
                            <AlertOctagon className="w-3.5 h-3.5" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          {row.latest.tempCelsius}°C
                        </div>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          {formatThaiTime(row.latest.recordedAt)} • {row.latest.recordedBy.name}
                        </div>
                      </div>
                    ) : (
                      <span className="px-2 py-1 rounded-lg bg-slate-100 text-slate-500 text-[11px] font-semibold shrink-0">
                        ยังไม่วัด
                      </span>
                    )}
                  </div>

                  {/* Quick Decimal Input + Save */}
                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <input
                        type="number"
                        step="0.1"
                        inputMode="decimal"
                        value={inputs[row.point.id] ?? ""}
                        onChange={(e) =>
                          setInputs((p) => ({ ...p, [row.point.id]: e.target.value }))
                        }
                        placeholder={row.latest ? "กรอกค่าตรวจซ้ำ (°C)" : "กรอกค่าที่วัดจริง (°C)"}
                        className={`w-full h-12 pl-3 pr-9 rounded-xl border-2 font-bold text-base ${
                          previewOut
                            ? "border-rose-500 bg-rose-50 text-rose-900"
                            : "border-slate-200 bg-slate-50 focus:bg-white focus:border-teal-600 focus:outline-none"
                        }`}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                        °C
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={savingId === row.point.id || !(inputs[row.point.id] ?? "").trim()}
                      onClick={() => handleRecord(row)}
                      className={`h-12 px-4 rounded-xl font-bold text-sm text-white shrink-0 active:scale-95 disabled:opacity-40 cursor-pointer ${
                        previewOut ? "bg-rose-600" : "bg-teal-700"
                      }`}
                    >
                      {row.latest ? "ตรวจซ้ำ" : "บันทึก"}
                    </button>
                  </div>

                  {/* Out-of-range action note & assignee prompt */}
                  {(previewOut || row.latest?.isOutOfRange) && (
                    <div className="p-2.5 rounded-xl bg-white border border-rose-200 space-y-2">
                      <div className="text-[11px] font-bold text-rose-700">
                        ⚠️ นอกเกณฑ์ SOP: ระบุการดำเนินการ / ผู้รับผิดชอบ
                      </div>
                      <input
                        type="text"
                        value={notes[row.point.id] ?? ""}
                        onChange={(e) =>
                          setNotes((p) => ({ ...p, [row.point.id]: e.target.value }))
                        }
                        placeholder="หมายเหตุ เช่น แจ้งช่าง / ย้ายสินค้า..."
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm"
                      />
                      <select
                        value={assignees[row.point.id] ?? ""}
                        onChange={(e) =>
                          setAssignees((p) => ({ ...p, [row.point.id]: e.target.value }))
                        }
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-sm bg-white"
                      >
                        <option value="">-- เลือกผู้รับผิดชอบแก้ไข --</option>
                        {users.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Recheck History Accordion */}
                  {row.history.length > 0 && (
                    <div className="pt-1 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedHistory((p) => ({
                            ...p,
                            [row.point.id]: !p[row.point.id],
                          }))
                        }
                        className="w-full flex items-center justify-between text-xs font-semibold text-slate-500 py-1 cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-1">
                          <History className="w-3.5 h-3.5" />
                          ประวัติวันนี้ ({row.history.length} ครั้ง)
                        </span>
                        {expandedHistory[row.point.id] ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>
                      {expandedHistory[row.point.id] && (
                        <div className="mt-1.5 space-y-1">
                          {row.history.map((h) => (
                            <div
                              key={h.id}
                              className="text-xs px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between gap-2"
                            >
                              <span className={h.isOutOfRange ? "text-rose-700 font-bold" : "text-slate-700 font-semibold"}>
                                {h.tempCelsius}°C {h.isRecheck ? "(ตรวจซ้ำ)" : "(ครั้งแรก)"}
                              </span>
                              <span className="text-[11px] text-slate-400">
                                {formatThaiTime(h.recordedAt)} • {h.recordedBy.name}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

export default function TemperaturePage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-400">กำลังโหลดหน้าอุณหภูมิ...</div>}>
      <TemperatureContent />
    </Suspense>
  );
}
