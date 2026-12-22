import { PERMISSIONS } from "@/lib/rbac/permissions";
import { demoAccess } from "@/lib/api/demo-access";
import { NextRequest, NextResponse } from "next/server";

import { searchStore } from "@/lib/search/search-store";
import type { SearchRequest } from "@/lib/search/search-types";

export async function POST(request: NextRequest) {
  const principal = await demoAccess(request, PERMISSIONS.PACKAGE_VIEW);
  if (principal instanceof Response) return principal;
  try {
    const body: SearchRequest = { ...(await request.json()), tenantId: principal.tenantKey };

    searchStore.seedDemoRecords(body.tenantId);

    const result = searchStore.search(body);

    return NextResponse.json({
      success: true,
      demo: true,
      data: result,
    });
  } catch (error) {
    console.error("Global Search Error", error);

    return NextResponse.json(
      {
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Unknown global search error",
      },
      { status: 500 },
    );
  }
}