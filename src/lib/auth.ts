import crypto from "crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import type { RoleType } from "@prisma/client";

export const SESSION_COOKIE_NAME = "ff_duty_session";

function getSecret(): string {
  return process.env.SESSION_SECRET || "fresh-food-duty-fallback-secret-key";
}

export function signUserId(userId: string): string {
  const hmac = crypto
    .createHmac("sha256", getSecret())
    .update(userId)
    .digest("hex");
  return `${userId}.${hmac}`;
}

export function verifySignedToken(token: string): string | null {
  const idx = token.lastIndexOf(".");
  if (idx <= 0) return null;
  const userId = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  const expected = crypto
    .createHmac("sha256", getSecret())
    .update(userId)
    .digest("hex");
  if (sig.length !== expected.length) return null;
  try {
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
      return null;
    }
    return userId;
  } catch {
    return null;
  }
}

export type SessionUser = {
  id: string;
  name: string;
  employeeCode: string;
  roles: RoleType[];
  departmentId: string | null;
  department: { id: string; code: string; name: string; color: string } | null;
};

export function hasRole(user: { roles: RoleType[] } | null | undefined, role: RoleType): boolean {
  return Boolean(user?.roles?.includes(role));
}

export function canInspect(user: { roles: RoleType[] } | null | undefined): boolean {
  return hasRole(user, "DUTY") || hasRole(user, "MANAGER");
}

export function isManager(user: { roles: RoleType[] } | null | undefined): boolean {
  return hasRole(user, "MANAGER");
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!raw) return null;
  const userId = verifySignedToken(raw);
  if (!userId) return null;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      employeeCode: true,
      roles: true,
      departmentId: true,
      isActive: true,
      department: {
        select: { id: true, code: true, name: true, color: true },
      },
    },
  });

  if (!user || !user.isActive) return null;
  return {
    id: user.id,
    name: user.name,
    employeeCode: user.employeeCode,
    roles: user.roles,
    departmentId: user.departmentId,
    department: user.department,
  };
}
