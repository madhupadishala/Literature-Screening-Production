import { PERMISSIONS } from "@/lib/rbac/permissions";
import { demoAccess } from "@/lib/api/demo-access";
import { NextRequest, NextResponse } from "next/server";

import { enterpriseEventBus } from "@/lib/notifications/event-bus";
import { notificationStore } from "@/lib/notifications/notification-store";

export async function GET(request: NextRequest) {
  const principal = await demoAccess(request, PERMISSIONS.PACKAGE_VIEW);
  if (principal instanceof Response) return principal;
  try {
    const tenantId = principal.tenantKey;

    const userId = principal.userId;

    enterpriseEventBus.seedDemoEvents(tenantId);

    const notifications = notificationStore.list(tenantId, userId);
    const unreadCount = notificationStore.unreadCount(tenantId, userId);

    return NextResponse.json({
      success: true,
      demo: true,
      data: {
        notifications,
        unreadCount,
        generatedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error("Notification List Error", error);

    return NextResponse.json(
      {
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Unknown notification list error",
      },
      { status: 500 },
    );
  }
}