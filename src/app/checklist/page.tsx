"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Check,
  AlertTriangle,
  Ban,
  MinusCircle,
  Play,
  Send,
  Plus,
  Search,
  Thermometer,
  Clock,
  X,
  RotateCcw,
  Sparkles,
  User as UserIcon,
  History,
  CalendarPlus,
  CalendarDays,
  Trash2,
} from "lucide-react";
import { useApp } from "@/components/AppContext";
import {
  InspectionResultBadge,
  WorkStatusBadge,
} from "@/components/StatusBadges";
import { PhotoUploader } from "@/components/PhotoUploader";
import {
  DailyScheduleBuilder,
  type BuilderTemplate,
  type UpcomingDayInfo,
} from "@/components/DailyScheduleBuilder";
import { formatThaiTime, getTodayBangkok } from "@/lib/date";

type TaskItem = {
  id: string;
  parentTitle: string;
  title: string;
  description: string | null;
  locationLabel: string | null;
  category: "MORNING" | "INTRADAY" | "MANAGER_ONLY";
  inputType: string;
  roundNumber: number;
  isAdHoc: boolean;
  targetTimeStr: string | null;
  workStatus: string;
  inspectionResult: string;
  reason: string | null;
  staffNote: string | null;
  evidencePhoto: string | null;
  staffSubmittedAt: string | null;
  inspectedAt: string | null;
  isOverdue: boolean;
  openIssueCount: number;
  department: { id: string; code: string; name: string; color: string } | null;
  assignee: { id: string; name: string; employeeCode: string } | null;
  staffSubmittedBy: { id: string; name: string } | null;
  inspectedBy: { id: string; name: string } | null;
  inspectionLogs: {
    id: string;
    result: string;
    note: string | null;
    photoUrl: string | null;
    isRecheck: boolean;
    createdAt: string;
    inspector: { id: string; name: string };
  }[];
  issues: {
    id: string;
    description: string;
    status: string;
    assignee: { id: string; name: string } | null;
  }[];
};

type IntradayTpl = { id: string; code: string; title: string };

function ChecklistContent() {
  const searchParams = useSearchParams();
  const {
    selectedDate,
    setSelectedDate,
    departments,
    users,
    canInspect,
    isManager,
    showToast,
    refreshBadges,
  } = useApp();

  const [category, setCategory] = useState<string>(
    searchParams.get("category") || "ALL"
  );
  const [filter, setFilter] = useState<string>(
    searchParams.get("filter") || "ALL"
  );
  const [departmentId, setDepartmentId] = useState<string>(
    searchParams.get("departmentId") || ""
  );
  const [search, setSearch] = useState("");
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [counts, setCounts] = useState({
    all: 0,
    myTasks: 0,
    notStarted: 0,
    inProgress: 0,
    waitingReview: 0,
    overdue: 0,
    issueFound: 0,
  });
  const [intradayTemplates, setIntradayTemplates] = useState<IntradayTpl[]>([]);
  const [builderTemplates, setBuilderTemplates] = useState<BuilderTemplate[]>([]);
  const [upcomingSchedule, setUpcomingSchedule] = useState<UpcomingDayInfo[]>([]);
  const [meatTempSummary, setMeatTempSummary] = useState<{
    total: number;
    checked: number;
    outOfRange: number;
  }>({ total: 0, checked: 0, outOfRange: 0 });
  const [totalTasksInDay, setTotalTasksInDay] = useState<number>(0);
  const [previousRunDate, setPreviousRunDate] = useState<string | null>(null);
  const [builderMode, setBuilderMode] = useState<null | "TODAY" | "ADVANCE">(
    searchParams.get("setup") === "1" ? "TODAY" : null
  );
  const [loading, setLoading] = useState(true);

  // Selected task for Detail Panel (Tablet/PC Split View & Mobile Slide-up Sheet)
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  // Action modal / inline form state inside Detail Panel
  const [actionMode, setActionMode] = useState<
    null | "ISSUE_FOUND" | "CANNOT_INSPECT" | "NOT_APPLICABLE" | "STAFF_SUBMIT"
  >(null);
  const [dutyNote, setDutyNote] = useState("");
  const [formNote, setFormNote] = useState("");
  const [formLocation, setFormLocation] = useState("");
  const [formAssigneeId, setFormAssigneeId] = useState("");
  const [formDueTime, setFormDueTime] = useState("");
  const [formPhoto, setFormPhoto] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  // Create Intraday Round / Ad-Hoc Task modal
  const [createModal, setCreateModal] = useState<null | "ROUND" | "ADHOC">(null);
  const [newTplId, setNewTplId] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newDeptId, setNewDeptId] = useState("");
  const [newLocation, setNewLocation] = useState("");
  const [newAssigneeId, setNewAssigneeId] = useState("");
  const [newTargetTime, setNewTargetTime] = useState("");

  const fetchTasks = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ date: selectedDate, filter });
      if (category !== "ALL") qs.set("category", category);
      if (departmentId) qs.set("departmentId", departmentId);
      if (search.trim()) qs.set("search", search.trim());

      const res = await fetch(`/api/tasks?${qs.toString()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setTasks(data.tasks ?? []);
        setCounts(data.counts ?? counts);
        setIntradayTemplates(data.intradayTemplates ?? []);
        setBuilderTemplates(data.templatesForBuilder ?? []);
        setUpcomingSchedule(data.upcomingSchedule ?? []);
        if (data.meatTempSummary) setMeatTempSummary(data.meatTempSummary);
        setTotalTasksInDay(data.totalTasksInDay ?? 0);
        setPreviousRunDate(data.previousRunDate ?? null);
        if (data.intradayTemplates?.length > 0 && !newTplId) {
          setNewTplId(data.intradayTemplates[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDate, category, filter, departmentId, search]);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  const selectedTask = tasks.find((t) => t.id === selectedTaskId) ?? tasks[0] ?? null;

  const openTaskDetail = (task: TaskItem) => {
    setSelectedTaskId(task.id);
    setActionMode(null);
    setDutyNote("");
    setFormNote("");
    setFormPhoto("");
    setFormLocation(task.locationLabel || task.title);
    setFormAssigneeId(task.assignee?.id || "");
    setFormDueTime("");
    setMobileSheetOpen(true);
  };

  const runTaskAction = async (
    taskId: string,
    payload: Record<string, unknown>,
    successMsg: string
  ) => {
    setBusyId(taskId);
    try {
      const res = await fetch(`/api/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "ดำเนินการไม่สำเร็จ", "error");
      } else {
        showToast(successMsg);
        setActionMode(null);
        setDutyNote("");
        setFormNote("");
        setFormPhoto("");
        await fetchTasks();
        refreshBadges();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveTaskFromDay = async (task: TaskItem) => {
    setBusyId(task.id);
    try {
      const res = await fetch(`/api/tasks/${task.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "นำรายการออกไม่สำเร็จ", "error");
      } else {
        showToast(`นำ "${task.title}" ออกจากตารางวันนี้แล้ว`);
        setMobileSheetOpen(false);
        if (selectedTaskId === task.id) setSelectedTaskId(null);
        await fetchTasks();
        refreshBadges();
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateIntraday = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/tasks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        createModal === "ROUND"
          ? {
              date: selectedDate,
              mode: "NEW_ROUND",
              templateId: newTplId,
              targetTimeStr: newTargetTime || undefined,
            }
          : {
              date: selectedDate,
              mode: "AD_HOC",
              title: newTitle,
              departmentId: newDeptId || undefined,
              locationLabel: newLocation || undefined,
              assigneeId: newAssigneeId || undefined,
              targetTimeStr: newTargetTime || undefined,
            }
      ),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "สร้างรายการไม่สำเร็จ", "error");
      return;
    }
    showToast(
      createModal === "ROUND"
        ? `สร้างรอบที่ ${data.roundNumber} เรียบร้อยแล้ว (ประวัติรอบก่อนยังคงอยู่)`
        : "เพิ่มงานระหว่างวันเรียบร้อยแล้ว"
    );
    setCreateModal(null);
    setNewTitle("");
    setNewLocation("");
    setNewTargetTime("");
    setCategory("INTRADAY");
    await fetchTasks();
    refreshBadges();
  };

  // Group tasks by parentTitle + roundNumber for super clean scanning
  const grouped = tasks.reduce<
    { key: string; title: string; roundNumber: number; category: string; items: TaskItem[] }[]
  >((acc, t) => {
    const key = `${t.parentTitle}__R${t.roundNumber}`;
    let group = acc.find((g) => g.key === key);
    if (!group) {
      group = {
        key,
        title: t.parentTitle,
        roundNumber: t.roundNumber,
        category: t.category,
        items: [],
      };
      acc.push(group);
    }
    group.items.push(t);
    return acc;
  }, []);

  const renderDetailPanel = (task: TaskItem | null, isMobileSheet = false) => {
    if (!task) {
      return (
        <div className="h-full flex items-center justify-center text-sm text-slate-400 p-8 text-center">
          แตะเลือกรายการงานทางซ้ายเพื่อดูรายละเอียด ตรวจงาน หรือดูประวัติ
        </div>
      );
    }

    const isTempGrid = task.inputType === "TEMPERATURE_GRID";
    const isSafeTask = task.inputType === "SAFE_COUNT";

    return (
      <div className="flex flex-col h-full">
        {/* Header */}
        <div className="p-4 border-b border-slate-200 flex items-start justify-between gap-2 bg-slate-50/70">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 mb-1">
              {task.department && (
                <span
                  className="px-2 py-0.5 rounded-md text-[11px] font-bold text-white"
                  style={{ backgroundColor: task.department.color }}
                >
                  {task.department.name}
                </span>
              )}
              {task.category === "INTRADAY" && (
                <span className="px-2 py-0.5 rounded-md bg-sky-100 text-sky-800 text-[11px] font-bold">
                  ระหว่างวัน {task.isAdHoc ? "• เพิ่มเติม" : `• รอบ ${task.roundNumber}`}
                </span>
              )}
              {task.targetTimeStr && (
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold ${
                    task.isOverdue
                      ? "bg-rose-100 text-rose-800"
                      : "bg-slate-200 text-slate-700"
                  }`}
                >
                  <Clock className="w-3 h-3" /> เป้า {task.targetTimeStr}
                </span>
              )}
            </div>
            <h3 className="font-bold text-base text-slate-900">{task.title}</h3>
            {task.description && (
              <p className="text-xs text-slate-500 mt-0.5">{task.description}</p>
            )}
          </div>
          {isMobileSheet && (
            <button
              type="button"
              onClick={() => setMobileSheetOpen(false)}
              className="p-2 rounded-full bg-slate-200 text-slate-600 shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Separated Statuses (Section 9) */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[11px] text-slate-500 mb-1">สถานะการทำงาน</div>
              <WorkStatusBadge status={task.workStatus} />
              {task.staffSubmittedAt && (
                <div className="text-[10px] text-slate-400 mt-1">
                  แจ้งเสร็จ {formatThaiTime(task.staffSubmittedAt)} โดย {task.staffSubmittedBy?.name}
                </div>
              )}
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[11px] text-slate-500 mb-1">ผลการตรวจ (ดิวตี้)</div>
              <InspectionResultBadge result={task.inspectionResult} />
              {task.inspectedAt && (
                <div className="text-[10px] text-slate-400 mt-1">
                  ตรวจ {formatThaiTime(task.inspectedAt)} โดย {task.inspectedBy?.name}
                </div>
              )}
            </div>
          </div>

          {/* Special Shortcuts for Meat Temp & Safe Count */}
          {isTempGrid && (
            <Link
              href="/temperature"
              className="flex items-center justify-between p-3.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 font-bold text-sm hover:bg-sky-100"
            >
              <span className="inline-flex items-center gap-2">
                <Thermometer className="w-5 h-5 text-sky-600" />
                เปิดฟอร์มกรอกอุณหภูมิ Meat แยกรายตู้ ({meatTempSummary.checked}/{meatTempSummary.total} ตู้)
              </span>
              <span>→</span>
            </Link>
          )}

          {isSafeTask && isManager && (
            <Link
              href="/safe-count"
              className="flex items-center justify-between p-3.5 rounded-xl bg-purple-50 border border-purple-200 text-purple-900 font-bold text-sm hover:bg-purple-100"
            >
              <span>เปิดหน้านับเซฟ & ระบุผู้ดูแลหน้างานแทน</span>
              <span>→</span>
            </Link>
          )}

          {/* Quick shortcut: from Display inspection -> create Replenish Ad-hoc task */}
          {canInspect && task.parentTitle.includes("Display") && (
            <button
              type="button"
              onClick={() => {
                setCreateModal("ADHOC");
                setNewTitle(`เติมสินค้า (${task.department?.name ?? "หน้าร้าน"})`);
                setNewDeptId(task.department?.id ?? "");
                setNewLocation(task.title);
                setMobileSheetOpen(false);
              }}
              className="w-full flex items-center justify-center gap-2 p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold hover:bg-amber-100 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              พบของไม่ครบ? กดสร้างงาน "ให้น้องเติมสินค้า" ทันที
            </button>
          )}

          {/* Assignee & Target Time Editor (Duty / Manager) */}
          <div className="p-3 rounded-xl border border-slate-200 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600 inline-flex items-center gap-1">
                <UserIcon className="w-3.5 h-3.5" /> ผู้รับผิดชอบ
              </span>
              {!canInspect && (
                <span className="font-bold text-slate-800">{task.assignee?.name ?? "ยังไม่กำหนด"}</span>
              )}
            </div>
            {canInspect && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={task.assignee?.id ?? ""}
                  onChange={(e) =>
                    runTaskAction(
                      task.id,
                      { action: "ASSIGN", assigneeId: e.target.value || null },
                      "อัปเดตผู้รับผิดชอบแล้ว"
                    )
                  }
                  className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
                >
                  <option value="">-- ยังไม่กำหนดผู้รับผิดชอบ --</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
                <input
                  type="time"
                  value={task.targetTimeStr ?? ""}
                  onChange={(e) =>
                    runTaskAction(
                      task.id,
                      { action: "ASSIGN", targetTimeStr: e.target.value || null },
                      "ปรับเวลาเป้าหมายแล้ว"
                    )
                  }
                  className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
                />
              </div>
            )}
          </div>

          {/* Staff Note / Reason / Evidence Photo */}
          {(task.staffNote || task.reason || task.evidencePhoto) && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
              {task.staffNote && (
                <div>
                  <span className="font-bold text-slate-600">หมายเหตุพนักงาน: </span>
                  <span className="text-slate-800">{task.staffNote}</span>
                </div>
              )}
              {task.reason && (
                <div className="text-orange-800">
                  <span className="font-bold">เหตุผล: </span>
                  <span>{task.reason}</span>
                </div>
              )}
              {task.evidencePhoto && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={task.evidencePhoto}
                  alt="หลักฐานงาน"
                  className="w-full max-h-48 object-contain rounded-lg border border-slate-200 bg-white"
                />
              )}
            </div>
          )}

          {/* ==========================================================
              ACTION BUTTONS: STAFF vs DUTY (Section 8.3 & 8.4)
             ========================================================== */}
          <div className="space-y-2.5">
            {/* Staff controls */}
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase text-slate-400">
                ดำเนินการ (พนักงาน)
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busyId === task.id || task.workStatus === "COMPLETED"}
                  onClick={() =>
                    runTaskAction(task.id, { action: "START" }, "เริ่มดำเนินการแล้ว")
                  }
                  className="min-h-[44px] rounded-xl bg-sky-50 text-sky-800 border border-sky-200 font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-sky-100 disabled:opacity-40 cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  เริ่มทำ
                </button>
                <button
                  type="button"
                  disabled={busyId === task.id}
                  onClick={() => setActionMode(actionMode === "STAFF_SUBMIT" ? null : "STAFF_SUBMIT")}
                  className="min-h-[44px] rounded-xl bg-amber-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-amber-600 disabled:opacity-40 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  แจ้งทำเสร็จ (ส่งตรวจ)
                </button>
              </div>
            </div>

            {/* Duty / Manager controls */}
            {canInspect && (
              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <div className="text-[11px] font-bold uppercase text-teal-700">
                  ตรวจงานและยืนยันผล (ดิวตี้)
                </div>

                <div>
                  <textarea
                    rows={2}
                    value={dutyNote}
                    onChange={(e) => setDutyNote(e.target.value)}
                    placeholder="พิมพ์หมายเหตุการตรวจ (ไม่บังคับ) เช่น เรียบร้อยดี / สินค้าเต็มตู้ / บันทึกผล..."
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-teal-600 focus:outline-none px-3 py-2 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={busyId === task.id}
                    onClick={() =>
                      runTaskAction(
                        task.id,
                        {
                          action:
                            task.inspectionResult === "ISSUE_FOUND" ||
                            task.inspectionResult === "CANNOT_INSPECT"
                              ? "RECHECK_PASS"
                              : "PASS",
                          note: dutyNote.trim() || undefined,
                        },
                        "บันทึกตรวจผ่านเรียบร้อยแล้ว"
                      )
                    }
                    className="min-h-[48px] rounded-xl bg-emerald-600 text-white font-bold text-sm flex items-center justify-center gap-1.5 hover:bg-emerald-700 shadow-xs cursor-pointer"
                  >
                    {task.inspectionResult === "ISSUE_FOUND" ? (
                      <>
                        <RotateCcw className="w-4 h-4" /> ตรวจซ้ำผ่าน
                      </>
                    ) : (
                      <>
                        <Check className="w-4 h-4" /> ผ่าน
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={busyId === task.id}
                    onClick={() => {
                      if (actionMode !== "ISSUE_FOUND" && dutyNote.trim() && !formNote.trim()) {
                        setFormNote(dutyNote.trim());
                      }
                      setActionMode(actionMode === "ISSUE_FOUND" ? null : "ISSUE_FOUND");
                    }}
                    className="min-h-[48px] rounded-xl bg-rose-600 text-white font-bold text-sm flex items-center justify-center gap-1.5 hover:bg-rose-700 shadow-xs cursor-pointer"
                  >
                    <AlertTriangle className="w-4 h-4" />
                    พบปัญหา
                  </button>

                  <button
                    type="button"
                    disabled={busyId === task.id}
                    onClick={() => {
                      if (actionMode !== "CANNOT_INSPECT" && dutyNote.trim() && !formNote.trim()) {
                        setFormNote(dutyNote.trim());
                      }
                      setActionMode(actionMode === "CANNOT_INSPECT" ? null : "CANNOT_INSPECT");
                    }}
                    className="min-h-[42px] rounded-xl bg-orange-50 text-orange-800 border border-orange-200 font-semibold text-xs flex items-center justify-center gap-1.5 hover:bg-orange-100 cursor-pointer"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    ตรวจไม่ได้
                  </button>

                  <button
                    type="button"
                    disabled={busyId === task.id}
                    onClick={() => {
                      if (actionMode !== "NOT_APPLICABLE" && dutyNote.trim() && !formNote.trim()) {
                        setFormNote(dutyNote.trim());
                      }
                      setActionMode(actionMode === "NOT_APPLICABLE" ? null : "NOT_APPLICABLE");
                    }}
                    className="min-h-[42px] rounded-xl bg-slate-100 text-slate-700 border border-slate-200 font-semibold text-xs flex items-center justify-center gap-1.5 hover:bg-slate-200 cursor-pointer"
                  >
                    <MinusCircle className="w-3.5 h-3.5" />
                    ไม่เกี่ยวข้อง
                  </button>
                </div>
              </div>
            )}

            {/* Expanded Action Form */}
            {actionMode === "STAFF_SUBMIT" && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 space-y-3">
                <div className="font-bold text-xs text-amber-900">
                  แจ้งทำเสร็จ (งานจะเข้าสถานะ &quot;รอตรวจยืนยัน&quot; ยังไม่ถือว่าผ่านจนกว่าดิวตี้จะตรวจ)
                </div>
                <textarea
                  rows={2}
                  value={formNote}
                  onChange={(e) => setFormNote(e.target.value)}
                  placeholder="บันทึกหมายเหตุเพิ่มเติม (ถ้ามี)..."
                  className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm"
                />
                <PhotoUploader value={formPhoto} onChange={setFormPhoto} />
                <button
                  type="button"
                  disabled={busyId === task.id}
                  onClick={() =>
                    runTaskAction(
                      task.id,
                      {
                        action: "SUBMIT_DONE",
                        note: formNote,
                        photoUrl: formPhoto || undefined,
                      },
                      "แจ้งทำเสร็จแล้ว (เข้าสถานะรอตรวจยืนยัน)"
                    )
                  }
                  className="w-full min-h-[44px] rounded-xl bg-amber-600 text-white font-bold text-sm hover:bg-amber-700 cursor-pointer"
                >
                  ยืนยันแจ้งทำเสร็จ
                </button>
              </div>
            )}

            {actionMode === "ISSUE_FOUND" && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 space-y-3">
                <div className="font-bold text-xs text-rose-900">
                  บันทึกพบปัญหาและมอบหมายแก้ไข
                </div>
                <input
                  type="text"
                  value={formLocation}
                  onChange={(e) => setFormLocation(e.target.value)}
                  placeholder="จุดที่พบปัญหา เช่น ตู้ไก่สด / ตู้แช่เบเกอรี่ 1"
                  className="w-full rounded-xl border border-rose-200 bg-white px-3 py-2 text-sm"
                />
                <textarea
                  rows={2}
                  value={formNote}
                  onChange={(e) => setFormNote(e.target.value)}
                  placeholder="ระบุรายละเอียดปัญหาที่พบ..."
                  className="w-full rounded-xl border border-rose-200 bg-white px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select
                    value={formAssigneeId}
                    onChange={(e) => setFormAssigneeId(e.target.value)}
                    className="rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs"
                  >
                    <option value="">-- มอบหมายผู้แก้ไข --</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="time"
                    value={formDueTime}
                    onChange={(e) => setFormDueTime(e.target.value)}
                    className="rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs"
                    aria-label="เวลาเป้าหมายการแก้ไข"
                  />
                </div>
                <PhotoUploader value={formPhoto} onChange={setFormPhoto} label="รูปก่อนแก้ (ไม่บังคับ)" />
                <button
                  type="button"
                  disabled={busyId === task.id || !formNote.trim()}
                  onClick={() =>
                    runTaskAction(
                      task.id,
                      {
                        action: "ISSUE_FOUND",
                        issueDescription: formNote,
                        issueLocation: formLocation,
                        assigneeId: formAssigneeId || null,
                        issueDueTimeStr: formDueTime || null,
                        photoUrl: formPhoto || undefined,
                      },
                      "บันทึกพบปัญหาและสร้างรายการติดตามแล้ว"
                    )
                  }
                  className="w-full min-h-[44px] rounded-xl bg-rose-600 text-white font-bold text-sm hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                >
                  บันทึกปัญหา & มอบหมายแก้ไข
                </button>
              </div>
            )}

            {(actionMode === "CANNOT_INSPECT" || actionMode === "NOT_APPLICABLE") && (
              <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-300 space-y-2.5">
                <div className="font-bold text-xs text-slate-800">
                  {actionMode === "CANNOT_INSPECT"
                    ? "ระบุเหตุผลที่ตรวจไม่ได้ (จะยังไม่ถือว่าผ่าน)"
                    : "ระบุเหตุผลที่ไม่เกี่ยวข้อง (จะไม่นับในยอดตรวจผ่าน)"}
                </div>
                <textarea
                  rows={2}
                  value={formNote}
                  onChange={(e) => setFormNote(e.target.value)}
                  placeholder="กรุณาระบุเหตุผล..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  disabled={busyId === task.id || !formNote.trim()}
                  onClick={() =>
                    runTaskAction(
                      task.id,
                      { action: actionMode, reason: formNote },
                      "บันทึกเหตุผลเรียบร้อยแล้ว"
                    )
                  }
                  className="w-full min-h-[44px] rounded-xl bg-slate-800 text-white font-bold text-sm hover:bg-slate-900 disabled:opacity-50 cursor-pointer"
                >
                  บันทึกเหตุผล
                </button>
              </div>
            )}
          </div>

          {/* Append-only Inspection History (Section 9) */}
          <div className="pt-3 border-t border-slate-200 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600">
                <History className="w-4 h-4" />
                ประวัติการตรวจและตรวจซ้ำ ({task.inspectionLogs.length})
              </div>
              {canInspect && task.openIssueCount === 0 && (
                <button
                  type="button"
                  disabled={busyId === task.id}
                  onClick={() => handleRemoveTaskFromDay(task)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-800 px-2 py-1 rounded-lg hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  นำออกจากตารางวันนี้
                </button>
              )}
            </div>
            {task.inspectionLogs.length === 0 ? (
              <p className="text-xs text-slate-400">ยังไม่มีประวัติการตรวจ</p>
            ) : (
              <div className="space-y-1.5">
                {task.inspectionLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <InspectionResultBadge result={log.result} />
                        {log.isRecheck && (
                          <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-bold">
                            ตรวจซ้ำ
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400">
                        {formatThaiTime(log.createdAt)} • {log.inspector.name}
                      </span>
                    </div>
                    {log.note && <p className="text-slate-700 mt-1">{log.note}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  const filterPills = [
    { key: "ALL", label: "ทั้งหมด", count: counts.all },
    { key: "MY_TASKS", label: "งานของฉัน", count: counts.myTasks },
    { key: "WAITING_REVIEW", label: "รอตรวจ", count: counts.waitingReview },
    { key: "OVERDUE", label: "เกินเวลา", count: counts.overdue },
    { key: "ISSUE_FOUND", label: "พบปัญหา", count: counts.issueFound },
    { key: "NOT_STARTED", label: "ยังไม่เริ่ม", count: counts.notStarted },
    { key: "IN_PROGRESS", label: "กำลังทำ", count: counts.inProgress },
  ];

  return (
    <div className="space-y-3 md:space-y-4">
      {/* Top Category Tabs + Duty Add Buttons */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 md:p-4 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          {/* Category Segmented Tabs */}
          <div className="flex flex-wrap gap-1.5">
            {[
              { key: "ALL", label: "ทั้งหมด" },
              { key: "MORNING", label: "งานช่วงเช้า" },
              { key: "INTRADAY", label: "งานระหว่างวัน" },
              ...(isManager ? [{ key: "MANAGER_ONLY", label: "งานผู้จัดการ" }] : []),
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setCategory(tab.key)}
                className={`px-3.5 py-2 rounded-xl text-xs md:text-sm font-bold transition-all cursor-pointer ${
                  category === tab.key
                    ? "bg-teal-700 text-white shadow-xs"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Duty Actions: Daily Schedule Builder / Advance Schedule / New Intraday Round / Ad-hoc Task */}
          {canInspect && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setBuilderMode("TODAY")}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 text-white text-xs font-bold hover:bg-teal-800 shadow-xs cursor-pointer"
              >
                <CalendarPlus className="w-4 h-4" />
                จัดตารางวันนี้
              </button>
              <button
                type="button"
                onClick={() => setBuilderMode("ADVANCE")}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 shadow-xs cursor-pointer"
              >
                <CalendarDays className="w-4 h-4" />
                สร้างตารางล่วงหน้า
              </button>
              <button
                type="button"
                onClick={() => setCreateModal("ROUND")}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-sky-50 text-sky-800 border border-sky-200 text-xs font-bold hover:bg-sky-100 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                สร้างรอบระหว่างวัน
              </button>
              <button
                type="button"
                onClick={() => setCreateModal("ADHOC")}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-teal-50 text-teal-800 border border-teal-200 text-xs font-bold hover:bg-teal-100 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                เพิ่มงานด่วน
              </button>
            </div>
          )}
        </div>

        {/* Upcoming 7-Day Schedule Quick Bar (tap any day to view/plan advance schedules) */}
        {upcomingSchedule.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 pt-1 border-t border-slate-100">
            <span className="text-[11px] font-bold text-slate-400 whitespace-nowrap mr-1">
              ตาราง 7 วัน:
            </span>
            {upcomingSchedule.map((u, idx) => {
              const isSelected = u.date === selectedDate;
              const todayStr = getTodayBangkok();
              const label =
                u.date === todayStr
                  ? "วันนี้"
                  : idx === 1
                  ? "พรุ่งนี้"
                  : new Intl.DateTimeFormat("th-TH", {
                      timeZone: "Asia/Bangkok",
                      weekday: "short",
                      day: "numeric",
                    }).format(new Date(`${u.date}T12:00:00Z`));
              return (
                <button
                  key={u.date}
                  type="button"
                  onClick={() => setSelectedDate(u.date)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-teal-700 text-white border-teal-700"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  <span>{label}</span>
                  <span
                    className={`px-1.5 rounded-full text-[10px] font-bold ${
                      isSelected
                        ? "bg-white/20 text-white"
                        : u.taskCount > 0
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-200 text-slate-500"
                    }`}
                  >
                    {u.taskCount > 0 ? u.taskCount : "ว่าง"}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Search + Department Filter */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <div className="sm:col-span-7 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหางาน แผนก หรือผู้รับผิดชอบ..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:bg-white focus:border-teal-600 focus:outline-none"
            />
          </div>
          <select
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            className="sm:col-span-5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700"
          >
            <option value="">ทุกแผนก</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                แผนก: {d.name}
              </option>
            ))}
          </select>
        </div>

        {/* Quick Filter Pills (Scrollable on Mobile, Wrap on Tablet/PC) */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 md:flex-wrap">
          {filterPills.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => setFilter(p.key)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition-colors cursor-pointer ${
                filter === p.key
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
              }`}
            >
              <span>{p.label}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                  filter === p.key ? "bg-white/20 text-white" : "bg-slate-100 text-slate-700"
                }`}
              >
                {p.count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* =====================================================================
          EMPTY DAY STATE: Show Inline Daily Schedule Builder right away!
          Otherwise show Adaptive Master-Detail Checklist Workspace
         ===================================================================== */}
      {!loading && totalTasksInDay === 0 && canInspect ? (
        <DailyScheduleBuilder
          selectedDate={selectedDate}
          templates={builderTemplates}
          departments={departments}
          upcomingSchedule={upcomingSchedule}
          previousRunDate={previousRunDate}
          totalTasksInDay={totalTasksInDay}
          isModal={false}
          onBuilt={async (msg, builtDates) => {
            showToast(msg);
            if (builtDates && builtDates.length === 1 && builtDates[0] !== selectedDate) {
              setSelectedDate(builtDates[0]);
            } else {
              await fetchTasks();
            }
            refreshBadges();
          }}
          onRefreshTemplates={fetchTasks}
          onError={(msg) => showToast(msg, "error")}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
        {/* Left Master List */}
        <div className="md:col-span-5 xl:col-span-7 space-y-3">
          {loading ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-400">
              กำลังโหลดรายการ Checklist...
            </div>
          ) : grouped.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-400">
              ไม่พบรายการตามตัวกรองที่เลือก
            </div>
          ) : (
            grouped.map((group) => (
              <div
                key={group.key}
                className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs"
              >
                <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                  <div className="font-bold text-xs md:text-sm text-slate-800 truncate">
                    {group.title}
                    {group.category === "INTRADAY" && group.roundNumber > 1 && (
                      <span className="ml-2 px-2 py-0.5 rounded bg-sky-100 text-sky-800 text-[11px]">
                        รอบที่ {group.roundNumber}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-semibold text-slate-500 shrink-0">
                    ผ่าน{" "}
                    {group.items.filter((i) => i.inspectionResult === "PASSED").length}/
                    {group.items.filter((i) => i.inspectionResult !== "NOT_APPLICABLE").length}
                  </span>
                </div>

                <div className="divide-y divide-slate-100">
                  {group.items.map((task) => {
                    const isSelected = selectedTask?.id === task.id;
                    return (
                      <div
                        key={task.id}
                        onClick={() => openTaskDetail(task)}
                        className={`p-3 md:p-3.5 transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                          isSelected
                            ? "bg-teal-50/70 md:border-l-4 md:border-l-teal-600"
                            : "hover:bg-slate-50"
                        }`}
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-sm text-slate-900">
                              {task.title}
                            </span>
                            {task.isOverdue && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">
                                เกินเวลา {task.targetTimeStr}
                              </span>
                            )}
                            {task.inputType === "TEMPERATURE_GRID" && (
                              <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-bold">
                                ตรวจแล้ว {meatTempSummary.checked}/{meatTempSummary.total} ตู้
                              </span>
                            )}
                            {task.openIssueCount > 0 && (
                              <span className="px-1.5 py-0.5 rounded bg-orange-100 text-orange-800 text-[10px] font-bold">
                                ปัญหาค้าง {task.openIssueCount}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            {task.department && (
                              <span className="inline-flex items-center gap-1">
                                <span
                                  className="w-2 h-2 rounded-full"
                                  style={{ backgroundColor: task.department.color }}
                                />
                                {task.department.name}
                              </span>
                            )}
                            <span>• {task.assignee?.name ?? "ยังไม่ระบุผู้รับผิดชอบ"}</span>
                            {task.targetTimeStr && !task.isOverdue && (
                              <span>• เป้า {task.targetTimeStr}</span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            <WorkStatusBadge status={task.workStatus} />
                            <InspectionResultBadge result={task.inspectionResult} />
                          </div>
                          {task.inspectionLogs[0]?.note &&
                            task.inspectionLogs[0].note !== "ตรวจผ่าน" &&
                            task.inspectionLogs[0].note !== "ตรวจซ้ำผ่าน" && (
                              <p className="text-xs text-slate-600 line-clamp-1 pt-0.5">
                                หมายเหตุ: {task.inspectionLogs[0].note}
                              </p>
                            )}
                        </div>

                        {/* Quick 1-tap Pass Button for Duty right on the card/row */}
                        {canInspect && task.inspectionResult !== "PASSED" && (
                          <button
                            type="button"
                            disabled={busyId === task.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              runTaskAction(
                                task.id,
                                {
                                  action:
                                    task.inspectionResult === "ISSUE_FOUND"
                                      ? "RECHECK_PASS"
                                      : "PASS",
                                },
                                `ตรวจผ่าน: ${task.title}`
                              );
                            }}
                            className="px-3 py-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-600 hover:text-white text-xs font-bold shrink-0 transition-colors cursor-pointer"
                            title="กดตรวจผ่านทันที"
                          >
                            ✓ ผ่าน
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Right Detail Panel (Sticky on Tablet & PC) */}
        <div className="hidden md:block md:col-span-7 xl:col-span-5 sticky top-20 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden max-h-[calc(100dvh-100px)]">
          {renderDetailPanel(selectedTask, false)}
        </div>
      </div>
      )}

      {/* Daily Schedule Builder Modal (for today OR multi-day advance scheduling) */}
      {builderMode && canInspect && (
        <DailyScheduleBuilder
          selectedDate={selectedDate}
          templates={builderTemplates}
          departments={departments}
          upcomingSchedule={upcomingSchedule}
          previousRunDate={previousRunDate}
          totalTasksInDay={totalTasksInDay}
          initialAdvanceMode={builderMode === "ADVANCE"}
          isModal={true}
          onClose={() => setBuilderMode(null)}
          onBuilt={async (msg, builtDates) => {
            showToast(msg);
            setBuilderMode(null);
            if (builtDates && builtDates.length === 1 && builtDates[0] !== selectedDate) {
              setSelectedDate(builtDates[0]);
            } else {
              await fetchTasks();
            }
            refreshBadges();
          }}
          onRefreshTemplates={fetchTasks}
          onError={(msg) => showToast(msg, "error")}
        />
      )}

      {/* Mobile Slide-Up Bottom Sheet for Task Detail (< 768px) */}
      {mobileSheetOpen && selectedTask && (
        <div className="md:hidden fixed inset-0 z-50 flex flex-col justify-end bg-slate-900/50 backdrop-blur-xs">
          <div className="flex-1" onClick={() => setMobileSheetOpen(false)} />
          <div className="bg-white rounded-t-3xl shadow-2xl h-[88dvh] overflow-hidden safe-pb">
            {renderDetailPanel(selectedTask, true)}
          </div>
        </div>
      )}

      {/* Modal: Create Intraday Round or Ad-Hoc Task */}
      {createModal && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-900/50 backdrop-blur-xs p-0 md:p-4">
          <form
            onSubmit={handleCreateIntraday}
            className="w-full md:max-w-lg bg-white rounded-t-3xl md:rounded-2xl shadow-2xl overflow-hidden safe-pb"
          >
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-base">
                {createModal === "ROUND"
                  ? "สร้างรอบงานระหว่างวันใหม่ (ไม่ลบประวัติรอบก่อน)"
                  : "เพิ่มงานเพิ่มเติมระหว่างวัน"}
              </h3>
              <button
                type="button"
                onClick={() => setCreateModal(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              {createModal === "ROUND" ? (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      เลือกงานที่ต้องการเปิดรอบใหม่
                    </label>
                    <select
                      value={newTplId}
                      onChange={(e) => setNewTplId(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                    >
                      {intradayTemplates.map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          {tpl.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      เวลาเป้าหมายรอบนี้ (ไม่บังคับ)
                    </label>
                    <input
                      type="time"
                      value={newTargetTime}
                      onChange={(e) => setNewTargetTime(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      ชื่องานที่ต้องดำเนินการ *
                    </label>
                    <input
                      type="text"
                      required
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      placeholder="เช่น เติมหมูบดหน้าตู้ A / เช็ดน้ำหกหน้าร้าน"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        แผนก
                      </label>
                      <select
                        value={newDeptId}
                        onChange={(e) => setNewDeptId(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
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
                        จุดที่ต้องทำ
                      </label>
                      <input
                        type="text"
                        value={newLocation}
                        onChange={(e) => setNewLocation(e.target.value)}
                        placeholder="เช่น โซน Seafood"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">
                        มอบหมายให้
                      </label>
                      <select
                        value={newAssigneeId}
                        onChange={(e) => setNewAssigneeId(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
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
                        เวลาเป้าหมาย
                      </label>
                      <input
                        type="time"
                        value={newTargetTime}
                        onChange={(e) => setNewTargetTime(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                      />
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="p-4 border-t border-slate-200 flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setCreateModal(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-teal-700 text-white text-sm font-bold hover:bg-teal-800 cursor-pointer"
              >
                บันทึกสร้างงาน
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default function ChecklistPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-400">กำลังโหลด Checklist...</div>}>
      <ChecklistContent />
    </Suspense>
  );
}
