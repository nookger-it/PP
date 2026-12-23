import type { RoleType } from "@prisma/client";

export type NavItemId =
  | "dashboard"
  | "checklist"
  | "temperature"
  | "issues"
  | "handover"
  | "safe-count"
  | "settings"
  | "admin";

export type NavItemConfig = {
  id: NavItemId;
  href: string;
  label: string;
  shortLabel: string;
  description: string;
  /** Shown in primary Mobile Bottom Bar (the rest + all items appear in the Mobile "เมนูทั้งหมด" Drawer) */
  mobilePrimary: boolean;
  /** Allowed roles; empty = all authenticated users */
  allowedRoles?: RoleType[];
};

/**
 * Single Source of Truth for navigation across PC, Tablet/iPad, and iPhone/Android.
 * Every device exposes 100% of menus allowed for the user's role — never hidden by device.
 */
export const NAV_ITEMS: NavItemConfig[] = [
  {
    id: "dashboard",
    href: "/",
    label: "Dashboard ภาพรวม",
    shortLabel: "ภาพรวม",
    description: "ภาพรวมงานเช้า งานระหว่างวัน เกินเวลา และปัญหาค้าง",
    mobilePrimary: true,
  },
  {
    id: "checklist",
    href: "/checklist",
    label: "Checklist ตรวจงาน",
    shortLabel: "ตรวจงาน",
    description: "ตรวจงานเช้า รอบระหว่างวัน มอบหมาย และตรวจยืนยัน",
    mobilePrimary: true,
  },
  {
    id: "temperature",
    href: "/temperature",
    label: "อุณหภูมิ Meat",
    shortLabel: "อุณหภูมิ",
    description: "บันทึกและตรวจซ้ำอุณหภูมิตู้ Meat แยกรายตู้",
    mobilePrimary: true,
  },
  {
    id: "issues",
    href: "/issues",
    label: "ปัญหาค้าง & ตรวจซ้ำ",
    shortLabel: "ปัญหา",
    description: "ติดตามการแก้ไขปัญหา แนบรูป และตรวจยืนยันปิดงาน",
    mobilePrimary: true,
  },
  {
    id: "handover",
    href: "/handover",
    label: "ส่งต่องานค้าง",
    shortLabel: "ส่งต่องาน",
    description: "สรุปงานไม่เสร็จ/ปัญหาค้าง และส่งมอบผู้ดูแลคนถัดไป",
    mobilePrimary: false,
  },
  {
    id: "safe-count",
    href: "/safe-count",
    label: "นับเซฟ (ผู้จัดการ)",
    shortLabel: "นับเซฟ",
    description: "บันทึกเวลาเริ่ม-เสร็จ และระบุผู้ดูแลหน้างานแทน",
    mobilePrimary: false,
    allowedRoles: ["MANAGER"],
  },
  {
    id: "settings",
    href: "/settings",
    label: "ตั้งค่าระบบ",
    shortLabel: "ตั้งค่า",
    description: "จัดการแผนก ตู้ Meat แม่แบบงาน เวลาเป้าหมาย และผู้ใช้งาน",
    mobilePrimary: false,
    allowedRoles: ["DUTY", "MANAGER"],
  },
  {
    id: "admin",
    href: "/admin",
    label: "ศูนย์แอดมิน & ล้างประวัติ",
    shortLabel: "แอดมิน",
    description: "จัดการทุกการตั้งค่า ตรวจสอบ Audit Log และลบประวัติที่ทำผิด/ทดสอบ",
    mobilePrimary: false,
    allowedRoles: ["MANAGER"],
  },
];

export function getNavItemsForRoles(roles: RoleType[]): NavItemConfig[] {
  return NAV_ITEMS.filter((item) => {
    if (!item.allowedRoles || item.allowedRoles.length === 0) return true;
    return item.allowedRoles.some((r) => roles.includes(r));
  });
}
