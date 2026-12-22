"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Plus,
  Play,
  Send,
  CheckCircle2,
  RotateCcw,
  X,
  History,
} from "lucide-react";
import { useApp } from "@/components/AppContext";
import { IssueStatusBadge } from "@/components/StatusBadges";
import { PhotoUploader } from "@/components/PhotoUploader";
import { formatThaiTime } from "@/lib/date";

type IssueItem = {
  id: string;
  locationNote: string;
  description: string;
  status: "PENDING_FIX" | "FIXING" | "WAITING_RECHECK" | "CLOSED";
  dueTimeStr: string | null;
  reportedAt: string;
  beforePhoto: string | null;
  afterPhoto: string | null;
  fixNote: string | null;
  fixedAt: string | null;
  closedAt: string | null;
  dailyRun: { runDate: string };
  dailyTask: { id: string; title: string; parentTitle: string } | null;
  department: { id: string; code: string; name: string; color: string } | null;
  reportedBy: { id: string; name: string };
  assignee: { id: string; name: string } | null;
  closedBy: { id: string; name: string } | null;
  logs: {
    id: string;
    status: string;
    note: string | null;
    photoUrl: string | null;
    createdAt: string;
    actor: { id: string; name: string };
  }[];
};

export default function IssuesPage() {
  const { selectedDate, departments, users, canInspect, showToast, refreshBadges } = useApp();

  const [statusFilter, setStatusFilter] = useState("OPEN");
  const [departmentId, setDepartmentId] = useState("");
  const [issues, setIssues] = useState<IssueItem[]>([]);
  const [counts, setCounts] = useState({
    OPEN: 0,
    PENDING_FIX: 0,
    FIXING: 0,
    WAITING_RECHECK: 0,
    CLOSED: 0,
  });
  const [loading, setLoading] = useState(true);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  // Action inputs
  const [actionNote, setActionNote] = useState("");
  const [actionPhoto, setActionPhoto] = useState("");
  const [busy, setBusy] = useState(false);

  // Create issue modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newDeptId, setNewDeptId] = useState("");
  const [newLocation, setNewLocation] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newAssigneeId, setNewAssigneeId] = useState("");
  const [newDueTime, setNewDueTime] = useState("");
  const [newPhoto, setNewPhoto] = useState("");

  const fetchIssues = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ status: statusFilter });
      if (departmentId) qs.set("departmentId", departmentId);
      const res = await fetch(`/api/issues?${qs.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setIssues(data.issues ?? []);
        setCounts(data.counts ?? counts);
      }
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, departmentId]);

  useEffect(() => {
    fetchIssues();
  }, [fetchIssues]);

  const selected = issues.find((i) => i.id === selectedId) ?? issues[0] ?? null;

  const runAction = async (
    issueId: string,
    payload: Record<string, unknown>,
    successMsg: string
  ) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/issues/${issueId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "ดำเนินการไม่สำเร็จ", "error");
      } else {
        showToast(successMsg);
        setActionNote("");
        setActionPhoto("");
        await fetchIssues();
        refreshBadges();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCreateIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch("/api/issues", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: selectedDate,
          departmentId: newDeptId || undefined,
          locationNote: newLocation,
          description: newDesc,
          assigneeId: newAssigneeId || undefined,
          dueTimeStr: newDueTime || undefined,
          beforePhoto: newPhoto || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "แจ้งปัญหาไม่สำเร็จ", "error");
      } else {
        showToast("บันทึกแจ้งปัญหาและมอบหมายเรียบร้อยแล้ว");
        setCreateOpen(false);
        setNewLocation("");
        setNewDesc("");
        setNewDueTime("");
        setNewPhoto("");
        setStatusFilter("OPEN");
        await fetchIssues();
        refreshBadges();
      }
    } finally {
      setBusy(false);
    }
  };

  const renderDetail = (item: IssueItem | null, isMobile = false) => {
    if (!item) {
      return (
        <div className="p-10 text-center text-sm text-slate-400">
          เลือกรายการปัญหาเพื่อดูรายละเอียดและอัปเดตสถานะ
        </div>
      );
    }

    return (
      <div className="flex flex-col h-full">
        <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 mb-1">
              <IssueStatusBadge status={item.status} />
              {item.department && (
                <span
                  className="px-2 py-0.5 rounded-md text-[11px] font-bold text-white"
                  style={{ backgroundColor: item.department.color }}
                >
                  {item.department.name}
                </span>
              )}
              {item.dueTimeStr && (
                <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 text-[11px] font-bold">
                  เป้าแก้ไข {item.dueTimeStr}
                </span>
              )}
            </div>
            <h3 className="font-bold text-base text-slate-900">{item.locationNote}</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              แจ้งโดย {item.reportedBy.name} • วันที่ {item.dailyRun.runDate} เวลา{" "}
              {formatThaiTime(item.reportedAt)}
            </p>
          </div>
          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileSheetOpen(false)}
              className="p-2 rounded-full bg-slate-200 text-slate-600 shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="p-3.5 rounded-xl bg-rose-50/60 border border-rose-200 text-sm text-slate-900">
            <div className="text-xs font-bold text-rose-800 mb-1">รายละเอียดปัญหา</div>
            {item.description}
            {item.dailyTask && (
              <div className="text-xs text-slate-500 mt-2">
                งานต้นทาง: {item.dailyTask.parentTitle} — {item.dailyTask.title}
              </div>
            )}
          </div>

          {/* Assignee */}
          <div className="p-3 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-600">ผู้รับผิดชอบแก้ไข</span>
            {canInspect && item.status !== "CLOSED" ? (
              <select
                value={item.assignee?.id ?? ""}
                onChange={(e) =>
                  runAction(
                    item.id,
                    { action: "REASSIGN", assigneeId: e.target.value || null },
                    "เปลี่ยนผู้รับผิดชอบแก้ไขแล้ว"
                  )
                }
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
              >
                <option value="">-- ยังไม่กำหนด --</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-sm font-bold text-slate-900">
                {item.assignee?.name ?? "ยังไม่ระบุ"}
              </span>
            )}
          </div>

          {/* Before / After Photos */}
          {(item.beforePhoto || item.afterPhoto) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {item.beforePhoto && (
                <div className="space-y-1">
                  <div className="text-xs font-bold text-slate-600">รูปก่อนแก้ไข</div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.beforePhoto}
                    alt="ก่อนแก้"
                    className="w-full max-h-44 object-contain rounded-xl border border-slate-200 bg-slate-50"
                  />
                </div>
              )}
              {item.afterPhoto && (
                <div className="space-y-1">
                  <div className="text-xs font-bold text-emerald-700">รูปหลังแก้ไข</div>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.afterPhoto}
                    alt="หลังแก้"
                    className="w-full max-h-44 object-contain rounded-xl border border-emerald-200 bg-slate-50"
                  />
                </div>
              )}
            </div>
          )}

          {/* Action Workspace (if not CLOSED) */}
          {item.status !== "CLOSED" ? (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="text-xs font-bold text-slate-700">บันทึกการดำเนินการ / ตรวจซ้ำ</div>
              <textarea
                rows={2}
                value={actionNote}
                onChange={(e) => setActionNote(e.target.value)}
                placeholder="บันทึกผลการแก้ไข หรือหมายเหตุการตรวจซ้ำ..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
              <PhotoUploader
                value={actionPhoto}
                onChange={setActionPhoto}
                label="แนบรูปหลังแก้ไข / หลักฐานตรวจซ้ำ (ไม่บังคับ)"
              />

              <div className="grid grid-cols-2 gap-2">
                {item.status === "PENDING_FIX" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      runAction(
                        item.id,
                        { action: "START_FIX", note: actionNote || undefined },
                        "เปลี่ยนสถานะเป็นกำลังแก้ไขแล้ว"
                      )
                    }
                    className="min-h-[44px] rounded-xl bg-sky-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-sky-700 cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    เริ่มแก้ไข
                  </button>
                )}

                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runAction(
                      item.id,
                      {
                        action: "SUBMIT_FIX",
                        note: actionNote || undefined,
                        photoUrl: actionPhoto || undefined,
                      },
                      "แจ้งแก้ไขเสร็จแล้ว (รอตรวจซ้ำจากดิวตี้)"
                    )
                  }
                  className="min-h-[44px] rounded-xl bg-amber-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-amber-600 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  แจ้งแก้ไขเสร็จ
                </button>

                {canInspect && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runAction(
                          item.id,
                          {
                            action: "CLOSE",
                            note: actionNote || undefined,
                            photoUrl: actionPhoto || undefined,
                          },
                          "ดิวตี้ตรวจซ้ำยืนยันปิดปัญหาเรียบร้อย"
                        )
                      }
                      className="min-h-[46px] rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-emerald-700 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      ตรวจซ้ำผ่าน (ปิดปัญหา)
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runAction(
                          item.id,
                          {
                            action: "REJECT_FIX",
                            note: actionNote || "ยังไม่ผ่านการตรวจซ้ำ กรุณาแก้ไขเพิ่ม",
                            photoUrl: actionPhoto || undefined,
                          },
                          "ส่งกลับให้แก้ไขเพิ่มเติมแล้ว"
                        )
                      }
                      className="min-h-[46px] rounded-xl bg-rose-50 text-rose-700 border border-rose-300 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-rose-100 cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      ส่งกลับแก้ไขเพิ่ม
                    </button>
                  </>
                )}
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
              ✅ ปิดปัญหาเรียบร้อยแล้วโดย <b>{item.closedBy?.name ?? "-"}</b> เวลา{" "}
              {formatThaiTime(item.closedAt)}
            </div>
          )}

          {/* Issue Log Timeline */}
          <div className="pt-3 border-t border-slate-200 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600">
              <History className="w-4 h-4" />
              ประวัติการติดตามปัญหา ({item.logs.length})
            </div>
            <div className="space-y-1.5">
              {item.logs.map((log) => (
                <div key={log.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <IssueStatusBadge status={log.status} />
                    <span className="text-[10px] text-slate-400">
                      {formatThaiTime(log.createdAt)} • {log.actor.name}
                    </span>
                  </div>
                  {log.note && <p className="text-slate-700 mt-1">{log.note}</p>}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const tabs = [
    { key: "OPEN", label: "ยังไม่ปิด", count: counts.OPEN },
    { key: "PENDING_FIX", label: "รอแก้ไข", count: counts.PENDING_FIX },
    { key: "FIXING", label: "กำลังแก้ไข", count: counts.FIXING },
    { key: "WAITING_RECHECK", label: "รอตรวจซ้ำ", count: counts.WAITING_RECHECK },
    { key: "CLOSED", label: "ปิดแล้ว", count: counts.CLOSED },
  ];

  return (
    <div className="space-y-4">
      {/* Header & Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <h2 className="font-bold text-base md:text-lg text-slate-900 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-orange-600" />
              ติดตามปัญหาค้างและการตรวจซ้ำ
            </h2>
            <p className="text-xs text-slate-500">
              ปัญหายังแสดงต่อเนื่องจนกว่าดิวตี้จะตรวจซ้ำและยืนยันปิดปัญหา
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-600 text-white text-xs md:text-sm font-bold hover:bg-rose-700 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            แจ้งปัญหาใหม่
          </button>
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setStatusFilter(t.key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border cursor-pointer ${
                  statusFilter === t.key
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-600 border-slate-200"
                }`}
              >
                <span>{t.label}</span>
                <span
                  className={`px-1.5 rounded-full text-[10px] font-bold ${
                    statusFilter === t.key ? "bg-white/20" : "bg-slate-100"
                  }`}
                >
                  {t.count}
                </span>
              </button>
            ))}
          </div>

          <select
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs md:text-sm"
          >
            <option value="">ทุกแผนก</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                แผนก: {d.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Adaptive Master-Detail Split View */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
        <div className="md:col-span-5 xl:col-span-6 space-y-2.5">
          {loading ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-400">
              กำลังโหลดรายการปัญหา...
            </div>
          ) : issues.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-400">
              ไม่พบรายการปัญหาในสถานะนี้
            </div>
          ) : (
            issues.map((item) => {
              const active = selected?.id === item.id;
              return (
                <div
                  key={item.id}
                  onClick={() => {
                    setSelectedId(item.id);
                    setActionNote("");
                    setActionPhoto("");
                    setMobileSheetOpen(true);
                  }}
                  className={`p-3.5 rounded-2xl border transition-all cursor-pointer bg-white shadow-xs ${
                    active
                      ? "border-teal-600 ring-1 ring-teal-500/30"
                      : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold text-sm text-slate-900">{item.locationNote}</div>
                    <IssueStatusBadge status={item.status} />
                  </div>
                  <p className="text-xs text-slate-600 mt-1 line-clamp-2">{item.description}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                    <span>{item.department?.name ?? "ส่วนกลาง"}</span>
                    <span>• ผู้แก้: {item.assignee?.name ?? "ยังไม่ระบุ"}</span>
                    {item.dueTimeStr && (
                      <span className="text-rose-700 font-bold">• เป้า {item.dueTimeStr}</span>
                    )}
                    <span>• {item.dailyRun.runDate}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="hidden md:block md:col-span-7 xl:col-span-6 sticky top-20 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden max-h-[calc(100dvh-100px)]">
          {renderDetail(selected, false)}
        </div>
      </div>

      {/* Mobile Bottom Sheet */}
      {mobileSheetOpen && selected && (
        <div className="md:hidden fixed inset-0 z-50 flex flex-col justify-end bg-slate-900/50 backdrop-blur-xs">
          <div className="flex-1" onClick={() => setMobileSheetOpen(false)} />
          <div className="bg-white rounded-t-3xl shadow-2xl h-[88dvh] overflow-hidden safe-pb">
            {renderDetail(selected, true)}
          </div>
        </div>
      )}

      {/* Modal: New Issue */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 md:p-4">
          <form
            onSubmit={handleCreateIssue}
            className="w-full md:max-w-lg bg-white rounded-t-3xl md:rounded-2xl shadow-2xl overflow-hidden max-h-[90dvh] flex flex-col safe-pb"
          >
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-base">แจ้งปัญหาหน้างานใหม่</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 space-y-3 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">แผนก</label>
                  <select
                    value={newDeptId}
                    onChange={(e) => setNewDeptId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">-- ส่วนกลาง --</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    จุดที่พบปัญหา *
                  </label>
                  <input
                    type="text"
                    required
                    value={newLocation}
                    onChange={(e) => setNewLocation(e.target.value)}
                    placeholder="เช่น หน้าร้านโซนปลา / หลังร้าน"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  รายละเอียดปัญหา *
                </label>
                <textarea
                  required
                  rows={3}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="ระบุสิ่งที่พบและสิ่งที่ต้องแก้ไข..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    ผู้รับผิดชอบแก้ไข
                  </label>
                  <select
                    value={newAssigneeId}
                    onChange={(e) => setNewAssigneeId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">-- ยังไม่ระบุ --</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    เวลาเป้าหมายแก้ไข
                  </label>
                  <input
                    type="time"
                    value={newDueTime}
                    onChange={(e) => setNewDueTime(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <PhotoUploader value={newPhoto} onChange={setNewPhoto} label="รูปก่อนแก้ไข (ไม่บังคับ)" />
            </div>

            <div className="p-4 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 text-sm font-semibold cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2.5 rounded-xl bg-rose-600 text-white text-sm font-bold hover:bg-rose-700 cursor-pointer"
              >
                บันทึกแจ้งปัญหา
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
