import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser, SESSION_COOKIE_NAME, signUserId } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getSessionUser();
    const users = await prisma.user.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        employeeCode: true,
        roles: true,
        departmentId: true,
        department: { select: { id: true, code: true, name: true, color: true } },
      },
      orderBy: [{ employeeCode: "asc" }],
    });

    const departments = await prisma.department.findMany({
      orderBy: { sortOrder: "asc" },
    });

    return NextResponse.json(
      { user, users, departments },
      { headers: { "Cache-Control": "no-store, no-cache, must-revalidate" } }
    );
  } catch (err) {
    console.error("GET /api/auth error:", err);
    return NextResponse.json({ error: "ไม่สามารถโหลดข้อมูลผู้ใช้ได้" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { userId, employeeCode, pin } = body as {
      userId?: string;
      employeeCode?: string;
      pin?: string;
    };

    if (!pin || (!userId && !employeeCode)) {
      return NextResponse.json({ error: "กรุณาเลือกผู้ใช้งานและกรอกรหัส PIN" }, { status: 400 });
    }

    const user = await prisma.user.findFirst({
      where: {
        isActive: true,
        ...(userId ? { id: userId } : { employeeCode: employeeCode?.trim().toUpperCase() }),
      },
      include: {
        department: { select: { id: true, code: true, name: true, color: true } },
      },
    });

    if (!user || user.pin !== String(pin).trim()) {
      return NextResponse.json({ error: "รหัส PIN ไม่ถูกต้อง" }, { status: 401 });
    }

    const token = signUserId(user.id);
    const response = NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        employeeCode: user.employeeCode,
        roles: user.roles,
        departmentId: user.departmentId,
        department: user.department,
      },
    });

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30, // 30 days for mobile convenience
    });

    return response;
  } catch (err) {
    console.error("POST /api/auth error:", err);
    return NextResponse.json({ error: "เข้าสู่ระบบไม่สำเร็จ" }, { status: 500 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
