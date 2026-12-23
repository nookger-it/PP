"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { RoleType } from "@prisma/client";
import { getTodayBangkok } from "@/lib/date";

export type DepartmentDTO = {
  id: string;
  code: string;
  name: string;
  color: string;
  sortOrder?: number;
};

export type UserDTO = {
  id: string;
  name: string;
  employeeCode: string;
  roles: RoleType[];
  departmentId: string | null;
  department: DepartmentDTO | null;
};

export type BadgeCounts = {
  openIssues: number;
  waitingReview: number;
  overdue: number;
  tempOutOfRange: number;
  unreadNotifications: number;
};

type AppContextValue = {
  user: UserDTO | null;
  users: UserDTO[];
  departments: DepartmentDTO[];
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  loadingAuth: boolean;
  badges: BadgeCounts;
  refreshBadges: () => Promise<void>;
  refreshAuth: () => Promise<void>;
  logout: () => Promise<void>;
  canInspect: boolean;
  isManager: boolean;
  toast: { message: string; type: "success" | "error" | "info" } | null;
  showToast: (message: string, type?: "success" | "error" | "info") => void;
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [user, setUser] = useState<UserDTO | null>(null);
  const [users, setUsers] = useState<UserDTO[]>([]);
  const [departments, setDepartments] = useState<DepartmentDTO[]>([]);
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayBangkok());
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [badges, setBadges] = useState<BadgeCounts>({
    openIssues: 0,
    waitingReview: 0,
    overdue: 0,
    tempOutOfRange: 0,
    unreadNotifications: 0,
  });
  const [toast, setToast] = useState<{
    message: string;
    type: "success" | "error" | "info";
  } | null>(null);

  const showToast = useCallback(
    (message: string, type: "success" | "error" | "info" = "success") => {
      setToast({ message, type });
      setTimeout(() => {
        setToast((prev) => (prev?.message === message ? null : prev));
      }, 3200);
    },
    []
  );

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch(`/api/auth?_t=${Date.now()}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user ?? null);
        setUsers(data.users ?? []);
        setDepartments(data.departments ?? []);
      }
    } catch (err) {
      console.error("Failed to fetch auth:", err);
    } finally {
      setLoadingAuth(false);
    }
  }, []);

  const refreshBadges = useCallback(async () => {
    if (!user) return;
    try {
      const res = await fetch(`/api/dashboard?date=${selectedDate}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setBadges({
          openIssues: data.kpis?.openIssues ?? 0,
          waitingReview: data.kpis?.waitingReview ?? 0,
          overdue: data.kpis?.overdue ?? 0,
          tempOutOfRange: data.kpis?.tempOutOfRange ?? 0,
          unreadNotifications: data.unreadNotifications ?? 0,
        });
      }
    } catch {
      // ignore silent badge poll errors
    }
  }, [user, selectedDate]);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth, pathname]);

  useEffect(() => {
    const onFocus = () => {
      refreshAuth();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refreshAuth]);

  useEffect(() => {
    if (user) {
      refreshBadges();
    }
  }, [user, selectedDate, refreshBadges]);

  const logout = useCallback(async () => {
    await fetch("/api/auth", { method: "DELETE" });
    setUser(null);
    showToast("ออกจากระบบเรียบร้อยแล้ว", "info");
  }, [showToast]);

  const canInspect = Boolean(
    user?.roles?.includes("DUTY") || user?.roles?.includes("MANAGER")
  );
  const isManager = Boolean(user?.roles?.includes("MANAGER"));

  return (
    <AppContext.Provider
      value={{
        user,
        users,
        departments,
        selectedDate,
        setSelectedDate,
        loadingAuth,
        badges,
        refreshBadges,
        refreshAuth,
        logout,
        canInspect,
        isManager,
        toast,
        showToast,
      }}
    >
      {children}
      {toast && (
        <div className="fixed top-4 right-4 left-4 md:left-auto md:w-96 z-[100] pointer-events-none flex justify-center md:justify-end safe-pt">
          <div
            className={`px-4 py-3 rounded-xl shadow-lg text-sm font-medium border backdrop-blur-sm transition-all ${
              toast.type === "error"
                ? "bg-rose-600 text-white border-rose-500"
                : toast.type === "info"
                ? "bg-slate-800 text-white border-slate-700"
                : "bg-teal-700 text-white border-teal-600"
            }`}
          >
            {toast.message}
          </div>
        </div>
      )}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}
