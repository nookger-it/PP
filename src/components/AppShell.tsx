"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  ClipboardCheck,
  Thermometer,
  AlertTriangle,
  ArrowLeftRight,
  Lock,
  Settings,
  ShieldCheck,
  Menu,
  X,
  Bell,
  Calendar,
  LogOut,
  ChevronLeft,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  CheckCheck,
} from "lucide-react";
import { useApp } from "@/components/AppContext";
import { getNavItemsForRoles, type NavItemId } from "@/lib/navigation";
import { formatThaiDate, formatThaiTime, getTodayBangkok } from "@/lib/date";
import { LoginScreen } from "@/components/LoginScreen";
import { RoleBadges } from "@/components/StatusBadges";
import { InstallAppButton } from "@/components/InstallAppControl";

type NotificationItem = {
  id: string;
  type: string;
  title: string;
  message: string;
  linkUrl: string | null;
  isRead: boolean;
  createdAt: string;
};

const ICON_MAP: Record<NavItemId, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  checklist: ClipboardCheck,
  temperature: Thermometer,
  issues: AlertTriangle,
  handover: ArrowLeftRight,
  "safe-count": Lock,
  settings: Settings,
  admin: ShieldCheck,
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    user,
    loadingAuth,
    selectedDate,
    setSelectedDate,
    badges,
    refreshBadges,
    logout,
  } = useApp();
  const pathname = usePathname();

  // Tablet rail expanded/collapsed state
  const [tabletExpanded, setTabletExpanded] = useState(false);
  // Mobile "All Menus" drawer
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  // Notifications panel (works on PC, Tablet, Mobile)
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  const openNotifications = async () => {
    setNotifOpen(true);
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications ?? []);
      }
    } catch {
      // ignore
    }
  };

  const markAllRead = async () => {
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAll: true }),
    });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    refreshBadges();
  };

  const shiftDate = (deltaDays: number) => {
    const [y, m, d] = selectedDate.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + deltaDays, 12, 0, 0));
    const next = dt.toISOString().slice(0, 10);
    setSelectedDate(next);
  };

  if (loadingAuth) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-[#f4f7f6]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-full border-4 border-teal-700 border-t-transparent animate-spin" />
          <p className="text-sm text-slate-600 font-medium">กำลังโหลดระบบดิวตี้แผนกอาหารสด...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  const navItems = getNavItemsForRoles(user.roles);
  const mobilePrimaryItems = navItems.filter((i) => i.mobilePrimary);
  const activeNav = navItems.find((i) =>
    i.href === "/" ? pathname === "/" : pathname.startsWith(i.href)
  );

  const getBadgeForNav = (id: NavItemId): number => {
    if (id === "issues") return badges.openIssues;
    if (id === "checklist") return badges.waitingReview + badges.overdue;
    if (id === "temperature") return badges.tempOutOfRange;
    return 0;
  };

  const isToday = selectedDate === getTodayBangkok();

  return (
    <div className="min-h-[100dvh] flex bg-[#f4f7f6] text-slate-900">
      {/* =====================================================================
          1. PC / DESKTOP PERSISTENT SIDEBAR (>= 1280px / xl)
         ===================================================================== */}
      <aside className="hidden xl:flex xl:flex-col xl:w-[268px] xl:shrink-0 bg-slate-900 text-slate-100 sticky top-0 h-screen border-r border-slate-800">
        <div className="p-5 border-b border-slate-800 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center font-bold text-lg shadow">
            FD
          </div>
          <div className="min-w-0">
            <div className="font-bold text-base leading-tight truncate">Fresh Food Duty</div>
            <div className="text-[11px] text-teal-300 truncate">ระบบดิวตี้แผนกอาหารสด</div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = ICON_MAP[item.id];
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            const count = getBadgeForNav(item.id);
            return (
              <Link
                key={item.id}
                href={item.href}
                className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  active
                    ? "bg-teal-600 text-white shadow-sm"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon className="w-5 h-5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </div>
                {count > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-bold shrink-0 ${
                      item.id === "temperature" || item.id === "issues"
                        ? "bg-rose-500 text-white"
                        : "bg-amber-400 text-slate-950"
                    }`}
                  >
                    {count}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 bg-slate-950/50 space-y-2.5">
          <div>
            <div className="text-sm font-semibold text-white truncate">{user.name}</div>
            <div className="mt-1">
              <RoleBadges roles={user.roles} />
            </div>
          </div>
          <InstallAppButton variant="sidebar" />
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-slate-800 hover:bg-rose-600/90 text-slate-200 hover:text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            สลับผู้ใช้งาน / ออกจากระบบ
          </button>
        </div>
      </aside>

      {/* =====================================================================
          2. TABLET / iPAD NAVIGATION RAIL (768px – 1279px / md..xl)
         ===================================================================== */}
      <aside
        className={`hidden md:flex xl:hidden flex-col shrink-0 bg-slate-900 text-slate-100 sticky top-0 h-[100dvh] border-r border-slate-800 transition-all duration-200 ${
          tabletExpanded ? "w-[236px]" : "w-[84px]"
        }`}
      >
        <div className="p-3 border-b border-slate-800 flex items-center justify-between gap-2">
          <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center font-bold text-base shrink-0 mx-auto">
            FD
          </div>
          {tabletExpanded && (
            <div className="flex-1 min-w-0">
              <div className="font-bold text-sm truncate">Fresh Duty</div>
              <div className="text-[10px] text-teal-300 truncate">อาหารสด</div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setTabletExpanded((v) => !v)}
          className="mx-3 mt-2.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center gap-2 text-xs font-medium cursor-pointer"
          title={tabletExpanded ? "ย่อแถบเมนู" : "ขยายแถบเมนู"}
        >
          {tabletExpanded ? (
            <>
              <PanelLeftClose className="w-4 h-4" />
              <span>ย่อแถบเมนู</span>
            </>
          ) : (
            <PanelLeftOpen className="w-4 h-4" />
          )}
        </button>

        <nav className="flex-1 p-2.5 space-y-1.5 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = ICON_MAP[item.id];
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            const count = getBadgeForNav(item.id);
            return (
              <Link
                key={item.id}
                href={item.href}
                className={`relative flex items-center rounded-xl transition-all min-h-[48px] ${
                  tabletExpanded ? "px-3 py-2.5 gap-3 justify-between" : "flex-col justify-center py-2 px-1 gap-1"
                } ${
                  active
                    ? "bg-teal-600 text-white shadow-sm"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                <div className={`flex items-center ${tabletExpanded ? "gap-3 min-w-0" : "flex-col gap-0.5"}`}>
                  <Icon className="w-5 h-5 shrink-0" />
                  <span className={`${tabletExpanded ? "text-sm font-medium truncate" : "text-[10px] font-medium text-center leading-tight"}`}>
                    {tabletExpanded ? item.label : item.shortLabel}
                  </span>
                </div>
                {count > 0 && (
                  <span
                    className={`${
                      tabletExpanded
                        ? "px-2 py-0.5 rounded-full text-xs font-bold"
                        : "absolute top-1 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center"
                    } ${
                      item.id === "temperature" || item.id === "issues"
                        ? "bg-rose-500 text-white"
                        : "bg-amber-400 text-slate-950"
                    }`}
                  >
                    {count}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="p-2.5 border-t border-slate-800 space-y-1.5">
          <InstallAppButton variant={tabletExpanded ? "tablet-expanded" : "tablet-rail"} />
          <button
            type="button"
            onClick={logout}
            className="w-full min-h-[44px] rounded-xl bg-slate-800 hover:bg-rose-600 text-slate-200 flex items-center justify-center gap-2 text-xs font-medium cursor-pointer"
            title="สลับผู้ใช้งาน / ออกจากระบบ"
          >
            <LogOut className="w-4 h-4" />
            {tabletExpanded && <span>สลับผู้ใช้</span>}
          </button>
        </div>
      </aside>

      {/* =====================================================================
          3. MAIN CONTENT COLUMN (Shared Header + Adaptive Workspace)
         ===================================================================== */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Adaptive Sticky Top Bar */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 safe-pt">
          <div className="px-3 md:px-5 xl:px-7 h-14 md:h-16 flex items-center justify-between gap-2">
            {/* Page Title + User info on mobile/tablet */}
            <div className="min-w-0 flex items-center gap-2.5">
              <div className="md:hidden w-8 h-8 rounded-lg bg-teal-700 text-white flex items-center justify-center font-bold text-xs shrink-0">
                FD
              </div>
              <div className="min-w-0">
                <h1 className="text-base md:text-lg xl:text-xl font-bold text-slate-900 truncate leading-tight">
                  {activeNav?.label ?? "Fresh Food Duty"}
                </h1>
                <p className="text-[11px] text-slate-500 truncate xl:hidden">
                  {user.name}
                </p>
              </div>
            </div>

            {/* Right Controls: Date Picker + Notifications + Mobile Quick Menu */}
            <div className="flex items-center gap-1.5 md:gap-2.5 shrink-0">
              {/* Date Switcher */}
              <div className="flex items-center bg-slate-100 rounded-xl border border-slate-200 p-0.5">
                <button
                  type="button"
                  onClick={() => shiftDate(-1)}
                  className="p-1.5 rounded-lg hover:bg-white text-slate-600 cursor-pointer"
                  aria-label="วันก่อนหน้า"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <label className="relative flex items-center gap-1.5 px-1.5 md:px-2.5 py-1 cursor-pointer">
                  <Calendar className="w-3.5 h-3.5 text-teal-700 hidden sm:block" />
                  <span className="text-xs md:text-sm font-semibold text-slate-800 whitespace-nowrap">
                    {isToday ? "วันนี้" : formatThaiDate(selectedDate)}
                  </span>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => {
                      if (e.target.value) setSelectedDate(e.target.value);
                    }}
                    className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                    aria-label="เลือกวันที่"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => shiftDate(1)}
                  className="p-1.5 rounded-lg hover:bg-white text-slate-600 cursor-pointer"
                  aria-label="วันถัดไป"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {!isToday && (
                <button
                  type="button"
                  onClick={() => setSelectedDate(getTodayBangkok())}
                  className="hidden sm:inline-flex px-2.5 py-1.5 rounded-xl bg-teal-50 text-teal-800 border border-teal-200 text-xs font-semibold hover:bg-teal-100 cursor-pointer"
                >
                  กลับวันนี้
                </button>
              )}

              {/* Mobile Quick Install App button (auto-hidden when already fullscreen) */}
              <InstallAppButton variant="header" />

              {/* Notifications Bell */}
              <button
                type="button"
                onClick={openNotifications}
                className="relative p-2 md:p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                aria-label="การแจ้งเตือน"
              >
                <Bell className="w-5 h-5" />
                {badges.unreadNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {badges.unreadNotifications}
                  </span>
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Main Workspace (adds bottom padding on Mobile for Bottom Nav) */}
        <main className="flex-1 p-3 sm:p-4 md:p-5 xl:p-7 pb-[calc(84px+env(safe-area-inset-bottom))] md:pb-6 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* =====================================================================
          4. MOBILE BOTTOM NAVIGATION BAR (< 768px / iPhone & Android)
             4 Primary Tabs + 5th "เมนูทั้งหมด" Tab ensuring 100% Menu Parity
         ===================================================================== */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-[0_-4px_20px_rgba(0,0,0,0.06)]">
        <div className="grid grid-cols-5 h-16 px-1">
          {mobilePrimaryItems.map((item) => {
            const Icon = ICON_MAP[item.id];
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            const count = getBadgeForNav(item.id);
            return (
              <Link
                key={item.id}
                href={item.href}
                className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${
                  active ? "text-teal-700 font-bold" : "text-slate-500"
                }`}
              >
                <div className={`p-1 rounded-xl ${active ? "bg-teal-50" : ""}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <span className="text-[10px] leading-tight truncate max-w-full px-0.5">
                  {item.shortLabel}
                </span>
                {count > 0 && (
                  <span
                    className={`absolute top-1 right-2 min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-bold flex items-center justify-center ${
                      item.id === "temperature" || item.id === "issues"
                        ? "bg-rose-600 text-white"
                        : "bg-amber-400 text-slate-950"
                    }`}
                  >
                    {count}
                  </span>
                )}
              </Link>
            );
          })}

          {/* 5th Button: ALL MENUS Drawer (Guarantees 100% Parity with PC & Tablet) */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl cursor-pointer ${
              mobileMenuOpen ||
              (activeNav && !activeNav.mobilePrimary)
                ? "text-teal-700 font-bold"
                : "text-slate-500"
            }`}
          >
            <div
              className={`p-1 rounded-xl ${
                activeNav && !activeNav.mobilePrimary ? "bg-teal-50" : ""
              }`}
            >
              <Menu className="w-5 h-5" />
            </div>
            <span className="text-[10px] leading-tight">เมนูทั้งหมด</span>
          </button>
        </div>
        <div style={{ height: "var(--safe-bottom)" }} />
      </nav>

      {/* =====================================================================
          5. MOBILE ALL-MENU SLIDE-UP SHEET (Every single menu in 1 tap)
         ===================================================================== */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex flex-col justify-end bg-slate-900/50 backdrop-blur-xs">
          <div
            className="flex-1"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="bg-white rounded-t-3xl shadow-2xl max-h-[85dvh] flex flex-col safe-pb">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">เมนูการใช้งานทั้งหมด</h2>
                <p className="text-xs text-slate-500">{user.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-full bg-slate-100 text-slate-600"
                aria-label="ปิดเมนู"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 overflow-y-auto grid grid-cols-2 gap-2.5">
              {navItems.map((item) => {
                const Icon = ICON_MAP[item.id];
                const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                const count = getBadgeForNav(item.id);
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`relative p-3.5 rounded-2xl border-2 flex flex-col gap-1.5 transition-all ${
                      active
                        ? "border-teal-600 bg-teal-50/70 text-teal-900"
                        : "border-slate-100 bg-slate-50 text-slate-800"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <Icon className={`w-5 h-5 ${active ? "text-teal-700" : "text-slate-600"}`} />
                      {count > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-600 text-white">
                          {count}
                        </span>
                      )}
                    </div>
                    <div className="font-bold text-sm leading-tight">{item.label}</div>
                    <div className="text-[11px] text-slate-500 line-clamp-2">{item.description}</div>
                  </Link>
                );
              })}
            </div>

            <div className="p-3 border-t border-slate-100 space-y-2.5">
              <InstallAppButton variant="mobile-drawer" />
              <div className="flex items-center justify-between gap-2">
                <RoleBadges roles={user.roles} />
                <button
                  type="button"
                  onClick={logout}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold"
                >
                  <LogOut className="w-4 h-4" />
                  สลับผู้ใช้งาน
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          6. NOTIFICATIONS DRAWER (Adaptive: Bottom Sheet on Mobile, Side Drawer on Tablet/PC)
         ===================================================================== */}
      {notifOpen && (
        <div className="fixed inset-0 z-50 flex justify-end items-end md:items-stretch bg-slate-900/40 backdrop-blur-xs">
          <div className="flex-1" onClick={() => setNotifOpen(false)} />
          <div className="w-full md:w-[420px] bg-white rounded-t-3xl md:rounded-t-none md:rounded-l-2xl shadow-2xl max-h-[82dvh] md:max-h-full flex flex-col safe-pb">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="w-5 h-5 text-teal-700" />
                <h2 className="font-bold text-base">การแจ้งเตือนภายในแอป</h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={markAllRead}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800 px-2.5 py-1.5 rounded-lg bg-teal-50 cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  อ่านทั้งหมด
                </button>
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {notifications.length === 0 ? (
                <div className="text-center py-12 text-sm text-slate-400">
                  ยังไม่มีการแจ้งเตือน
                </div>
              ) : (
                notifications.map((n) => (
                  <Link
                    key={n.id}
                    href={n.linkUrl || "/"}
                    onClick={() => setNotifOpen(false)}
                    className={`block p-3 rounded-xl border transition-colors ${
                      n.isRead
                        ? "bg-white border-slate-100 text-slate-600"
                        : "bg-teal-50/60 border-teal-200 text-slate-900"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-xs">{n.title}</span>
                      <span className="text-[10px] text-slate-400">
                        {formatThaiTime(n.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">{n.message}</p>
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
