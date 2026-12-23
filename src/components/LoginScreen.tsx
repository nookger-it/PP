"use client";

import React, { useEffect, useState } from "react";
import { ShieldCheck, Delete, LogIn, Smartphone, Tablet, Monitor } from "lucide-react";
import { useApp, type UserDTO } from "@/components/AppContext";
import { RoleBadges } from "@/components/StatusBadges";

export function LoginScreen() {
  const { users, refreshAuth, showToast } = useApp();
  const [selectedUser, setSelectedUser] = useState<UserDTO | null>(null);
  const [pin, setPin] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!selectedUser && users.length === 1) {
      setSelectedUser(users[0]);
    }
  }, [users, selectedUser]);

  const handleDigit = (d: string) => {
    if (pin.length >= 6) return;
    setError("");
    setPin((p) => p + d);
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!selectedUser) {
      setError("กรุณาเลือกชื่อผู้ใช้งานก่อน");
      return;
    }
    if (!pin.trim()) {
      setError("กรุณากรอกรหัส PIN");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: selectedUser.id, pin }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "รหัส PIN ไม่ถูกต้อง");
        setPin("");
      } else {
        await refreshAuth();
        showToast(`ยินดีต้อนรับ ${data.user.name}`);
      }
    } catch {
      setError("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-gradient-to-br from-teal-900 via-teal-800 to-slate-900 flex items-center justify-center p-4 md:p-8 safe-pt safe-pb">
      <div className="w-full max-w-4xl bg-white rounded-3xl shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Left: User selection list */}
        <div className="md:col-span-7 p-5 md:p-8 border-b md:border-b-0 md:border-r border-slate-200 flex flex-col">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-12 h-12 rounded-2xl bg-teal-700 text-white flex items-center justify-center shadow-md shrink-0">
              <ShieldCheck className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-bold text-slate-900">
                ระบบดิวตี้แผนกอาหารสด
              </h1>
              <p className="text-xs md:text-sm text-slate-500">
                Fresh Food Duty • เลือกผู้ใช้งานเพื่อเข้าสู่ระบบ
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 flex-1 overflow-y-auto max-h-[340px] md:max-h-[420px] pr-1">
            {users.map((u) => {
              const active = selectedUser?.id === u.id;
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    setSelectedUser(u);
                    setPin("");
                    setError("");
                  }}
                  className={`text-left p-3.5 rounded-2xl border-2 transition-all cursor-pointer ${
                    active
                      ? "border-teal-600 bg-teal-50/80 shadow-sm"
                      : "border-slate-200 hover:border-slate-300 hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="font-bold text-sm text-slate-900 truncate">
                      {u.name}
                    </span>
                    <span className="text-[11px] font-mono text-slate-400 shrink-0">
                      {u.employeeCode}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <RoleBadges roles={u.roles} />
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1"><Smartphone className="w-3.5 h-3.5" /> iPhone/Android</span>
              <span className="inline-flex items-center gap-1"><Tablet className="w-3.5 h-3.5" /> iPad/Tablet</span>
              <span className="inline-flex items-center gap-1"><Monitor className="w-3.5 h-3.5" /> PC</span>
            </div>
            <span className="text-teal-700 font-medium">
              เปลี่ยน PIN หรือเพิ่มผู้ใช้งานภายหลังได้ในหน้าตั้งค่า
            </span>
          </div>
        </div>

        {/* Right: PIN entry (supports both touch numpad & PC keyboard) */}
        <div className="md:col-span-5 p-5 md:p-8 bg-slate-50 flex flex-col justify-center">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="text-center">
              <p className="text-xs uppercase tracking-wider text-slate-400 font-semibold">
                ผู้ใช้งานที่เลือก
              </p>
              <p className="text-lg font-bold text-slate-900 mt-0.5 min-h-[28px]">
                {selectedUser ? selectedUser.name : "— กรุณาแตะเลือกชื่อ —"}
              </p>
            </div>

            <div>
              <input
                type="password"
                inputMode="numeric"
                value={pin}
                onChange={(e) => {
                  setError("");
                  setPin(e.target.value.replace(/\D/g, "").slice(0, 6));
                }}
                placeholder="กรอกรหัส PIN"
                className="w-full text-center tracking-[0.5em] text-2xl font-bold py-3 px-4 rounded-2xl bg-white border-2 border-slate-200 focus:border-teal-600 focus:outline-none"
              />
            </div>

            {error && (
              <p className="text-xs text-rose-600 text-center font-medium bg-rose-50 py-2 px-3 rounded-xl border border-rose-200">
                {error}
              </p>
            )}

            {/* Touch-friendly Numpad for iPhone/Android/iPad */}
            <div className="grid grid-cols-3 gap-2">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => handleDigit(d)}
                  className="h-12 md:h-11 rounded-xl bg-white border border-slate-200 text-lg font-bold text-slate-800 hover:bg-teal-50 active:scale-95 shadow-xs cursor-pointer"
                >
                  {d}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setPin("")}
                className="h-12 md:h-11 rounded-xl bg-slate-200/80 text-xs font-semibold text-slate-700 hover:bg-slate-300 cursor-pointer"
              >
                ล้าง
              </button>
              <button
                type="button"
                onClick={() => handleDigit("0")}
                className="h-12 md:h-11 rounded-xl bg-white border border-slate-200 text-lg font-bold text-slate-800 hover:bg-teal-50 active:scale-95 shadow-xs cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                onClick={() => setPin((p) => p.slice(0, -1))}
                className="h-12 md:h-11 rounded-xl bg-slate-200/80 flex items-center justify-center text-slate-700 hover:bg-slate-300 cursor-pointer"
                aria-label="ลบตัวเลข"
              >
                <Delete className="w-5 h-5" />
              </button>
            </div>

            <button
              type="submit"
              disabled={submitting || !selectedUser || !pin}
              className="w-full h-12 rounded-2xl bg-teal-700 text-white font-bold text-base flex items-center justify-center gap-2 hover:bg-teal-800 disabled:opacity-50 active:scale-[0.99] shadow-md cursor-pointer"
            >
              <LogIn className="w-5 h-5" />
              {submitting ? "กำลังตรวจสอบ..." : "เข้าสู่ระบบ"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
