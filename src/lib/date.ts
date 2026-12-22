export const THAI_TZ = "Asia/Bangkok";

export function getTodayBangkok(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: THAI_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function getCurrentTimeBangkok(): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: THAI_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date());
}

export function formatThaiDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  const date = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat("th-TH", {
    timeZone: THAI_TZ,
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatThaiTime(isoOrDate?: string | Date | null): string {
  if (!isoOrDate) return "-";
  const date = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("th-TH", {
    timeZone: THAI_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function isTaskOverdue(params: {
  runDate: string;
  targetTimeStr?: string | null;
  workStatus: string;
  inspectionResult: string;
}): boolean {
  const { runDate, targetTimeStr, workStatus, inspectionResult } = params;
  if (!targetTimeStr) return false;
  if (
    inspectionResult === "PASSED" ||
    inspectionResult === "NOT_APPLICABLE" ||
    workStatus === "COMPLETED"
  ) {
    return false;
  }

  const today = getTodayBangkok();
  if (runDate > today) return false;
  if (runDate < today) return true;

  const nowTime = getCurrentTimeBangkok();
  return nowTime > targetTimeStr;
}
