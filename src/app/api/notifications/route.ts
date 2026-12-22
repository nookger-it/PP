import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canInspect, getSessionUser } from "@/lib/auth";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
    }

    const notifications = await prisma.notification.findMany({
      where: {
        OR: [
          { userId: user.id },
          ...(canInspect(user) ? [{ userId: null }] : []),
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 30,
    });

    return NextResponse.json({ notifications });
  } catch (err) {
    console.error("GET /api/notifications error:", err);
    return NextResponse.json({ error: "โหลดการแจ้งเตือนไม่สำเร็จ" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
    }

    const body = await request.json();
    const { id, markAll } = body as { id?: string; markAll?: boolean };

    if (markAll) {
      await prisma.notification.updateMany({
        where: {
          isRead: false,
          OR: [
            { userId: user.id },
            ...(canInspect(user) ? [{ userId: null }] : []),
          ],
        },
        data: { isRead: true },
      });
    } else if (id) {
      await prisma.notification.update({
        where: { id },
        data: { isRead: true },
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("PATCH /api/notifications error:", err);
    return NextResponse.json({ error: "อัปเดตการแจ้งเตือนไม่สำเร็จ" }, { status: 500 });
  }
}
