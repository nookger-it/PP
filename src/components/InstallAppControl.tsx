"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { Download, Share, PlusSquare, MoreVertical, Smartphone, X, CheckCircle2 } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type InstallContextValue = {
  isStandalone: boolean;
  canNativeInstall: boolean;
  isIOS: boolean;
  triggerInstall: () => Promise<void>;
  guideOpen: boolean;
  setGuideOpen: (open: boolean) => void;
};

const InstallContext = createContext<InstallContextValue | null>(null);

export function InstallAppProvider({ children }: { children: React.ReactNode }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Register minimal PWA service worker so Android Chrome / Desktop Chrome fires beforeinstallprompt
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // ignore SW registration failure in unsupported contexts
      });
    }

    const standaloneCheck =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsStandalone(standaloneCheck);

    const ua = window.navigator.userAgent || "";
    const iosDetected =
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    setIsIOS(iosDetected);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
      setGuideOpen(false);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  const triggerInstall = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setDeferredPrompt(null);
        setIsStandalone(true);
      }
      return;
    }
    setGuideOpen(true);
  };

  return (
    <InstallContext.Provider
      value={{
        isStandalone,
        canNativeInstall: Boolean(deferredPrompt),
        isIOS,
        triggerInstall,
        guideOpen,
        setGuideOpen,
      }}
    >
      {children}

      {/* Visual Install Guide Modal (iPhone / iPad / Android / PC fallback) */}
      {guideOpen && (
        <div className="fixed inset-0 z-[70] flex items-end md:items-center justify-center bg-slate-900/55 backdrop-blur-xs p-0 md:p-4">
          <div className="w-full md:max-w-md bg-white rounded-t-3xl md:rounded-2xl shadow-2xl overflow-hidden safe-pb">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-teal-50/70">
              <div className="flex items-center gap-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/icon-192.png"
                  alt="Fresh Duty"
                  className="w-10 h-10 rounded-xl shadow-xs"
                />
                <div>
                  <h3 className="font-bold text-base text-slate-900">ติดตั้งแอปเต็มจอ (Fresh Duty)</h3>
                  <p className="text-[11px] text-slate-500">เปิดใช้งานเต็มจอเหมือนแอปจริงบนหน้าจอโฮม</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="p-2 rounded-full bg-white text-slate-600 hover:bg-slate-100 cursor-pointer"
                aria-label="ปิด"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 text-sm text-slate-700">
              {isStandalone ? (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <span>ขณะนี้กำลังใช้งานในโหมดแอปเต็มจอเรียบร้อยแล้ว</span>
                </div>
              ) : isIOS ? (
                <div className="space-y-3">
                  <div className="text-xs font-bold uppercase text-teal-700">
                    วิธีติดตั้งบน iPhone / iPad (Safari)
                  </div>
                  <ol className="space-y-2.5 text-xs md:text-sm">
                    <li className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                      <span className="w-6 h-6 rounded-full bg-teal-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                        1
                      </span>
                      <span className="flex-1">
                        แตะปุ่ม <b>แชร์ (Share)</b>{" "}
                        <Share className="w-4 h-4 inline text-sky-600 -mt-0.5" /> ด้านล่างหรือด้านบนของ Safari
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                      <span className="w-6 h-6 rounded-full bg-teal-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                        2
                      </span>
                      <span className="flex-1">
                        เลื่อนลงแล้วแตะ <b>&quot;เพิ่มไปยังหน้าจอโฮม&quot;</b>{" "}
                        <PlusSquare className="w-4 h-4 inline text-teal-700 -mt-0.5" /> (Add to Home Screen)
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                      <span className="w-6 h-6 rounded-full bg-teal-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                        3
                      </span>
                      <span className="flex-1">
                        กด <b>&quot;เพิ่ม&quot; (Add)</b> แล้วกลับมาเปิดจากไอคอน <b>Fresh Duty</b> บนหน้าจอโฮม จะแสดงเต็มจอทันที
                      </span>
                    </li>
                  </ol>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="text-xs font-bold uppercase text-teal-700">
                    วิธีติดตั้งบน Android / แท็บเล็ต / PC (Chrome / Edge)
                  </div>
                  <ol className="space-y-2.5 text-xs md:text-sm">
                    <li className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                      <span className="w-6 h-6 rounded-full bg-teal-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                        1
                      </span>
                      <span className="flex-1">
                        แตะปุ่มเมนู <MoreVertical className="w-4 h-4 inline text-slate-600 -mt-0.5" /> มุมขวาบนของ Chrome (หรือไอคอนติดตั้งบนแถบ URL ของ PC)
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                      <span className="w-6 h-6 rounded-full bg-teal-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                        2
                      </span>
                      <span className="flex-1">
                        เลือก <b>&quot;ติดตั้งแอป&quot; (Install app)</b> หรือ <b>&quot;เพิ่มลงในหน้าจอหลัก&quot;</b>
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-100">
                      <span className="w-6 h-6 rounded-full bg-teal-700 text-white text-xs font-bold flex items-center justify-center shrink-0">
                        3
                      </span>
                      <span className="flex-1">
                        เปิดจากไอคอน <b>Fresh Duty</b> บนหน้าจอ เพื่อใช้งานแบบเต็มจอทันที
                      </span>
                    </li>
                  </ol>
                </div>
              )}

              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="w-full py-2.5 rounded-xl bg-teal-700 text-white text-sm font-bold hover:bg-teal-800 cursor-pointer"
              >
                เข้าใจแล้ว
              </button>
            </div>
          </div>
        </div>
      )}
    </InstallContext.Provider>
  );
}

export function useInstallApp() {
  const ctx = useContext(InstallContext);
  if (!ctx) throw new Error("useInstallApp must be used inside InstallAppProvider");
  return ctx;
}

export function InstallAppButton({
  variant = "sidebar",
}: {
  variant?: "sidebar" | "tablet-rail" | "tablet-expanded" | "header" | "mobile-drawer";
}) {
  const { isStandalone, canNativeInstall, triggerInstall } = useInstallApp();

  // Hide button automatically when already running as installed fullscreen app
  if (isStandalone) return null;

  if (variant === "sidebar") {
    return (
      <button
        type="button"
        onClick={triggerInstall}
        className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-teal-600/20 hover:bg-teal-600 text-teal-200 hover:text-white border border-teal-500/40 text-xs font-semibold transition-colors cursor-pointer"
      >
        <Download className="w-4 h-4" />
        <span>{canNativeInstall ? "ติดตั้งแอปเต็มจอ" : "วิธีติดตั้งแอปเต็มจอ"}</span>
      </button>
    );
  }

  if (variant === "tablet-rail") {
    return (
      <button
        type="button"
        onClick={triggerInstall}
        className="w-full min-h-[44px] rounded-xl bg-teal-600/20 hover:bg-teal-600 text-teal-200 hover:text-white flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-medium cursor-pointer"
        title="ติดตั้งแอปเต็มจอ"
      >
        <Download className="w-4 h-4" />
        <span>ติดตั้งแอป</span>
      </button>
    );
  }

  if (variant === "tablet-expanded") {
    return (
      <button
        type="button"
        onClick={triggerInstall}
        className="w-full min-h-[44px] rounded-xl bg-teal-600/20 hover:bg-teal-600 text-teal-200 hover:text-white flex items-center justify-center gap-2 text-xs font-semibold cursor-pointer"
      >
        <Download className="w-4 h-4" />
        <span>ติดตั้งแอปเต็มจอ</span>
      </button>
    );
  }

  if (variant === "header") {
    return (
      <button
        type="button"
        onClick={triggerInstall}
        className="md:hidden inline-flex items-center gap-1 px-2 py-1.5 rounded-xl bg-teal-50 text-teal-800 border border-teal-200 text-[11px] font-bold cursor-pointer"
        title="ติดตั้งแอปเต็มจอ"
      >
        <Smartphone className="w-3.5 h-3.5" />
        <span className="hidden xs:inline">ติดตั้ง</span>
      </button>
    );
  }

  // mobile-drawer
  return (
    <button
      type="button"
      onClick={triggerInstall}
      className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-teal-50 text-teal-800 border border-teal-200 text-xs font-bold hover:bg-teal-100 cursor-pointer"
    >
      <Download className="w-4 h-4" />
      <span>{canNativeInstall ? "ติดตั้งแอปเต็มจอ (1 แตะ)" : "ติดตั้งแอปเต็มจอบนหน้าจอโฮม"}</span>
    </button>
  );
}
