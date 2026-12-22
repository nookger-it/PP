"use client";

import React from "react";
import type { RoleType } from "@prisma/client";

export function WorkStatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    NOT_STARTED: { label: "ยังไม่เริ่ม", cls: "bg-slate-100 text-slate-600 border-slate-200" },
    IN_PROGRESS: { label: "กำลังทำ", cls: "bg-sky-50 text-sky-700 border-sky-200" },
    WAITING_REVIEW: { label: "รอตรวจยืนยัน", cls: "bg-amber-50 text-amber-800 border-amber-300" },
    COMPLETED: { label: "เสร็จแล้ว", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  };
  const item = map[status] ?? { label: status, cls: "bg-slate-100 text-slate-600 border-slate-200" };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium border ${item.cls}`}>
      {item.label}
    </span>
  );
}

export function InspectionResultBadge({ result }: { result: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    UNCHECKED: { label: "ยังไม่ตรวจ", cls: "bg-slate-50 text-slate-500 border-slate-200" },
    PASSED: { label: "ตรวจผ่าน", cls: "bg-emerald-100 text-emerald-800 border-emerald-300" },
    ISSUE_FOUND: { label: "พบปัญหา", cls: "bg-rose-100 text-rose-800 border-rose-300" },
    CANNOT_INSPECT: { label: "ตรวจไม่ได้", cls: "bg-orange-100 text-orange-800 border-orange-300" },
    NOT_APPLICABLE: { label: "ไม่เกี่ยวข้อง", cls: "bg-zinc-100 text-zinc-600 border-zinc-300" },
  };
  const item = map[result] ?? { label: result, cls: "bg-slate-100 text-slate-600 border-slate-200" };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${item.cls}`}>
      {item.label}
    </span>
  );
}

export function IssueStatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    PENDING_FIX: { label: "รอแก้ไข", cls: "bg-rose-100 text-rose-800 border-rose-300" },
    FIXING: { label: "กำลังแก้ไข", cls: "bg-sky-100 text-sky-800 border-sky-300" },
    WAITING_RECHECK: { label: "รอตรวจซ้ำ", cls: "bg-amber-100 text-amber-800 border-amber-300" },
    CLOSED: { label: "ปิดแล้ว", cls: "bg-emerald-100 text-emerald-800 border-emerald-300" },
  };
  const item = map[status] ?? { label: status, cls: "bg-slate-100 text-slate-600 border-slate-200" };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${item.cls}`}>
      {item.label}
    </span>
  );
}

export function RoleBadges({ roles }: { roles: RoleType[] }) {
  const labels: Record<RoleType, { text: string; cls: string }> = {
    MANAGER: { text: "ผู้จัดการ", cls: "bg-purple-100 text-purple-800 border-purple-200" },
    DUTY: { text: "ดิวตี้", cls: "bg-teal-100 text-teal-800 border-teal-200" },
    STAFF: { text: "พนักงาน", cls: "bg-slate-100 text-slate-700 border-slate-200" },
  };

  return (
    <div className="flex flex-wrap gap-1">
      {roles.map((r) => (
        <span
          key={r}
          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${labels[r]?.cls ?? ""}`}
        >
          {labels[r]?.text ?? r}
        </span>
      ))}
    </div>
  );
}
