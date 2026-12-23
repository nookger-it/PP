import type { Metadata, Viewport } from "next";
import { Noto_Sans_Thai } from "next/font/google";
import "./globals.css";
import { AppProvider } from "@/components/AppContext";
import { AppShell } from "@/components/AppShell";
import { InstallAppProvider } from "@/components/InstallAppControl";

const notoSansThai = Noto_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-thai",
});

export const metadata: Metadata = {
  title: "Fresh Food Duty — ระบบดิวตี้แผนกอาหารสด",
  description:
    "เว็บแอปตรวจงานดิวตี้แผนกอาหารสด Dashboard, Checklist, ตรวจอุณหภูมิ Meat และติดตามปัญหาค้าง รองรับ PC, iPhone, Android, iPad และ Tablet",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Fresh Duty",
  },
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: "#0f766e",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" className={notoSansThai.variable}>
      <body className="font-[family-name:var(--font-thai)] antialiased min-h-[100dvh] bg-[#f4f7f6] text-slate-900">
        <InstallAppProvider>
          <AppProvider>
            <AppShell>{children}</AppShell>
          </AppProvider>
        </InstallAppProvider>
      </body>
    </html>
  );
}
