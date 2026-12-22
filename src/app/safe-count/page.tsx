"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Lock, Play, CheckCircle2, ShieldAlert, UserCheck } from "lucide-react";
import { useApp } from "@/components/AppContext";
import { formatThaiTime } from "@/lib/date";

type SafeLog = {
  id: string;
  status: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED";
  startedAt: string | null;
  completedAt: string | null;
  note: string | null;
  manager: { id: string; name: string };
  actingDutyUser: { id: string; name: string } | null;
};

export default function SafeCountPage() {
  const { selectedDate, users, isManager, showToast, refreshBadges } = useApp();
  const [logs, setLogs] = useState<SafeLog[]>([]);
  const [actingDutyUserId, setActingDutyUserId] = useState("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const fetchSafe = useCallback(async () => {
    if (!isManager) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(`/api/safe-count?date=${selectedDate}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setLogs(data.logs ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedDate, isManager]);

  useEffect(() => {
    fetchSafe();
  }, [fetchSafe]);

  if (!isManager) {
    return (
      <div className="max-w-lg mx-auto mt-10 bg-white rounded-3xl border border-slate-200 p-8 text-center shadow-xs space-y-3">
        <div className="w-14 h-14 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h2 className="font-bold text-lg text-slate-900">จำกัดสิทธิ์เฉพาะผู้จัดการ</h2>
        <p className="text-sm text-slate-500">
          ข้อมูลงานนับเซฟและเวลาปฏิบัติงานสงวนสิทธิ์เฉพาะผู้จัดการ พนักงานและดิวตี้ทั่วไปจะเห็นเฉพาะชื่อผู้ดูแลหน้างานปัจจุบันบนหน้า Dashboard เท่านั้น
        </p>
      </div>
    );
  }

  const activeSession = logs.find((l) => l.status === "IN_PROGRESS");

  const handleStart = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/safe-count", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: selectedDate,
          action: "START",
          actingDutyUserId: actingDutyUserId || null,
          note,
        }),
      });
      if (res.ok) {
        showToast("บันทึกเริ่มนับเซฟและแจ้งผู้ดูแลหน้างานแทนบน Dashboard แล้ว");
        setNote("");
        await fetchSafe();
        refreshBadges();
      } else {
        showToast("บันทึกไม่สำเร็จ", "error");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleComplete = async (logId: string) => {
    setBusy(true);
    try {
      const res = await fetch("/api/safe-count", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: selectedDate,
          action: "COMPLETE",
          logId,
          note: note || undefined,
        }),
      });
      if (res.ok) {
        showToast("บันทึกนับเซฟเสร็จเรียบร้อย และคืนสถานะผู้ดูแลหน้างานแล้ว");
        setNote("");
        await fetchSafe();
        refreshBadges();
      } else {
        showToast("บันทึกไม่สำเร็จ", "error");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div className="bg-gradient-to-r from-purple-900 to-slate-900 text-white rounded-2xl p-5 shadow-md space-y-1.5">
        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white/15 text-xs font-bold">
          <Lock className="w-3.5 h-3.5" /> เฉพาะผู้จัดการ (Manager Only)
        </div>
        <h2 className="text-lg md:text-xl font-bold">งานนับเซฟและการมอบหมายผู้ดูแลหน้างานแทน</h2>
        <p className="text-xs md:text-sm text-purple-100/80">
          เก็บเฉพาะข้อมูลบริหารงาน (ผู้จัดการ เวลาเริ่ม–เสร็จ และผู้ดูแลหน้างานแทน) ไม่เก็บยอดเงินหรือรายละเอียดภายในเซฟ
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        {/* Control Card */}
        <div className="md:col-span-6 bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
          {activeSession ? (
            <>
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 space-y-1">
                <div className="text-xs font-bold text-amber-800">กำลังนับเซฟ</div>
                <div className="text-sm font-bold text-slate-900">
                  เริ่มเวลา {formatThaiTime(activeSession.startedAt)} โดย {activeSession.manager.name}
                </div>
                {activeSession.actingDutyUser && (
                  <div className="text-xs text-amber-900 flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5" />
                    ผู้ดูแลหน้างานแทนขณะนี้: <b>{activeSession.actingDutyUser.name}</b>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  หมายเหตุปิดรอบ (ไม่บังคับ — ห้ามกรอกยอดเงิน)
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="เช่น เสร็จเรียบร้อย กลับดูแลหน้างานแล้ว"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() => handleComplete(activeSession.id)}
                className="w-full h-12 rounded-xl bg-emerald-600 text-white font-bold text-sm flex items-center justify-center gap-2 hover:bg-emerald-700 cursor-pointer"
              >
                <CheckCircle2 className="w-5 h-5" />
                บันทึกนับเซฟเสร็จสิ้น
              </button>
            </>
          ) : (
            <>
              <h3 className="font-bold text-sm text-slate-900">เริ่มรอบนับเซฟ</h3>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  มอบหมายผู้ดูแลหน้างานแผนกแทนระหว่างนับเซฟ
                </label>
                <select
                  value={actingDutyUserId}
                  onChange={(e) => setActingDutyUserId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
                >
                  <option value="">-- ไม่ระบุผู้ดูแลแทน --</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  หน้า Dashboard ของพนักงานจะแสดงเฉพาะชื่อผู้ดูแลแทน โดยไม่แสดงว่ากำลังนับเซฟ
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">หมายเหตุ (ไม่บังคับ)</label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="เช่น รอบเช้า"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                />
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleStart}
                className="w-full h-12 rounded-xl bg-purple-700 text-white font-bold text-sm flex items-center justify-center gap-2 hover:bg-purple-800 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                เริ่มนับเซฟ
              </button>
            </>
          )}
        </div>

        {/* History Card */}
        <div className="md:col-span-6 bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2.5">
          <h3 className="font-bold text-sm text-slate-900">ประวัติการนับเซฟวันนี้</h3>
          {loading ? (
            <p className="text-xs text-slate-400">กำลังโหลด...</p>
          ) : logs.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">ยังไม่มีรายการนับเซฟวันนี้</p>
          ) : (
            logs.map((l) => (
              <div key={l.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">{l.manager.name}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                      l.status === "COMPLETED"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {l.status === "COMPLETED" ? "เสร็จสิ้น" : "กำลังดำเนินการ"}
                  </span>
                </div>
                <div className="text-slate-600">
                  เริ่ม: {formatThaiTime(l.startedAt)} • เสร็จ: {formatThaiTime(l.completedAt)}
                </div>
                {l.actingDutyUser && (
                  <div className="text-slate-500">ผู้ดูแลหน้างานแทน: {l.actingDutyUser.name}</div>
                )}
                {l.note && <div className="text-slate-500">หมายเหตุ: {l.note}</div>}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
