"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ArrowLeftRight, Send, ClipboardList, AlertTriangle, CheckCircle2 } from "lucide-react";
import { useApp } from "@/components/AppContext";
import { formatThaiTime } from "@/lib/date";
import { IssueStatusBadge, WorkStatusBadge } from "@/components/StatusBadges";

type HandoverData = {
  run: {
    id: string;
    runDate: string;
    dutyUser: { id: string; name: string } | null;
    actingDutyUser: { id: string; name: string } | null;
  };
  unfinishedTasks: {
    id: string;
    title: string;
    targetTimeStr: string | null;
    workStatus: string;
    department: { id: string; name: string } | null;
    assignee: { id: string; name: string } | null;
  }[];
  openIssues: {
    id: string;
    locationNote: string;
    description: string;
    status: string;
    department: { id: string; name: string } | null;
    assignee: { id: string; name: string } | null;
    dailyRun: { runDate: string };
  }[];
  handovers: {
    id: string;
    note: string;
    unfinishedTaskCount: number;
    openIssueCount: number;
    createdAt: string;
    fromUser: { id: string; name: string };
    toUser: { id: string; name: string };
  }[];
};

export default function HandoverPage() {
  const { selectedDate, users, canInspect, showToast, refreshBadges } = useApp();
  const [data, setData] = useState<HandoverData | null>(null);
  const [loading, setLoading] = useState(true);
  const [toUserId, setToUserId] = useState("");
  const [note, setNote] = useState("");
  const [setAsActingOnly, setSetAsActingOnly] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const fetchHandover = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/handover?date=${selectedDate}`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedDate]);

  useEffect(() => {
    fetchHandover();
  }, [fetchHandover]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!toUserId || !note.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/handover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: selectedDate,
          toUserId,
          note,
          setAsActingOnly,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        showToast(json.error || "บันทึกส่งต่องานไม่สำเร็จ", "error");
      } else {
        showToast("บันทึกการส่งต่องานค้างเรียบร้อยแล้ว (รายการค้างทั้งหมดยังคงอยู่ครบ)");
        setNote("");
        await fetchHandover();
        refreshBadges();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="font-bold text-base md:text-lg text-slate-900 flex items-center gap-2">
            <ArrowLeftRight className="w-5 h-5 text-teal-700" />
            ส่งต่องานค้างให้ผู้ดูแลคนถัดไป
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            ระบบรวบรวมงานไม่เสร็จและปัญหาที่ยังไม่ปิดให้อัตโนมัติ งานค้างจะไม่หายเมื่อเปลี่ยนผู้ดูแล
          </p>
        </div>
        <div className="text-xs bg-teal-50 border border-teal-200 text-teal-900 px-3 py-2 rounded-xl font-semibold">
          ดิวตี้ปัจจุบัน: {data?.run.dutyUser?.name ?? "-"}
          {data?.run.actingDutyUser ? ` • ดูแลแทน: ${data.run.actingDutyUser.name}` : ""}
        </div>
      </div>

      {/* Adaptive Grid: Mobile 1 col | Tablet & PC 12-col split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Handover Form + History */}
        <div className="lg:col-span-5 space-y-4">
          {canInspect ? (
            <form
              onSubmit={handleSubmit}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3"
            >
              <h3 className="font-bold text-sm text-slate-900">สร้างบันทึกส่งต่องานค้าง</h3>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  ส่งต่อให้ผู้ดูแลคนถัดไป *
                </label>
                <select
                  required
                  value={toUserId}
                  onChange={(e) => setToUserId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
                >
                  <option value="">-- เลือกผู้รับมอบงาน --</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.employeeCode})
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={setAsActingOnly}
                  onChange={(e) => setSetAsActingOnly(e.target.checked)}
                  className="rounded border-slate-300 w-4 h-4"
                />
                <span>ตั้งเป็นผู้ดูแลแทนชั่วคราว (ไม่เปลี่ยนชื่อดิวตี้หลัก)</span>
              </label>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  หมายเหตุส่งต่อ / สิ่งที่ต้องตามต่อ *
                </label>
                <textarea
                  required
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="เช่น ฝากตามซีนตะกร้า Meat รอบบ่าย และตรวจซ้ำโต๊ะ Meat 04 หลังช่างปรับตู้..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-xl bg-teal-700 text-white font-bold text-sm flex items-center justify-center gap-2 hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                {submitting ? "กำลังบันทึก..." : "ยืนยันส่งต่องานค้าง"}
              </button>
            </form>
          ) : (
            <div className="bg-amber-50 rounded-2xl border border-amber-200 p-4 text-xs text-amber-900">
              เฉพาะดิวตี้หรือผู้จัดการเท่านั้นที่สามารถบันทึกส่งต่องานได้ คุณสามารถดูรายการงานค้างและประวัติส่งต่อทางด้านข้าง
            </div>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2.5">
            <h3 className="font-bold text-sm text-slate-900">ประวัติการส่งต่องานวันนี้</h3>
            {!data || data.handovers.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">ยังไม่มีการส่งต่องานในวันนี้</p>
            ) : (
              data.handovers.map((h) => (
                <div key={h.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">
                      {h.fromUser.name} → {h.toUser.name}
                    </span>
                    <span className="text-[11px] text-slate-400">{formatThaiTime(h.createdAt)}</span>
                  </div>
                  <p className="text-slate-700">{h.note}</p>
                  <div className="text-[11px] text-slate-500">
                    งานค้าง ณ เวลาส่ง: {h.unfinishedTaskCount} รายการ • ปัญหาค้าง: {h.openIssueCount} รายการ
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right: Auto-aggregated Unfinished Tasks & Open Issues */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-orange-600" />
                ปัญหาที่ยังไม่ปิด ({data?.openIssues.length ?? 0})
              </h3>
            </div>
            {loading ? (
              <p className="text-xs text-slate-400">กำลังโหลด...</p>
            ) : data?.openIssues.length === 0 ? (
              <div className="p-4 rounded-xl bg-emerald-50 text-emerald-800 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" /> ไม่มีปัญหาค้าง
              </div>
            ) : (
              <div className="space-y-2">
                {data?.openIssues.map((i) => (
                  <div key={i.id} className="p-3 rounded-xl border border-orange-200 bg-orange-50/40 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">{i.locationNote}</span>
                      <IssueStatusBadge status={i.status} />
                    </div>
                    <p className="text-slate-700 mt-1">{i.description}</p>
                    <div className="text-[11px] text-slate-500 mt-1">
                      ผู้แก้: {i.assignee?.name ?? "ยังไม่ระบุ"} • วันที่ {i.dailyRun.runDate}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
              <ClipboardList className="w-4 h-4 text-teal-700" />
              รายการ Checklist ที่ยังไม่ตรวจผ่าน ({data?.unfinishedTasks.length ?? 0})
            </h3>
            {data?.unfinishedTasks.length === 0 ? (
              <div className="p-4 rounded-xl bg-emerald-50 text-emerald-800 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" /> ตรวจผ่านครบทุกรายการแล้ว
              </div>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden max-h-[380px] overflow-y-auto">
                {data?.unfinishedTasks.map((t) => (
                  <div key={t.id} className="p-3 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 truncate">{t.title}</div>
                      <div className="text-[11px] text-slate-500">
                        {t.department?.name ?? "ส่วนกลาง"} • ผู้รับผิดชอบ: {t.assignee?.name ?? "-"}
                        {t.targetTimeStr ? ` • เป้า ${t.targetTimeStr}` : ""}
                      </div>
                    </div>
                    <WorkStatusBadge status={t.workStatus} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
