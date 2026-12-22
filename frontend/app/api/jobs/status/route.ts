import { PERMISSIONS } from "@/lib/rbac/permissions";
import { demoAccess } from "@/lib/api/demo-access";
import { NextRequest, NextResponse } from "next/server";

import { jobQueue } from "@/lib/jobs/job-queue";
import { jobRunner } from "@/lib/jobs/job-runner";

export async function GET(request: NextRequest) {
  const principal = await demoAccess(request, PERMISSIONS.PACKAGE_VIEW);
  if (principal instanceof Response) return principal;
  try {
    const tenantId = principal.tenantKey;

    jobQueue.seedDemoJobs(tenantId);

    return NextResponse.json({
      success: true,
      demo: true,
      data: {
        summary: jobQueue.summary(tenantId),
        jobs: jobQueue.list(tenantId),
        generatedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error("Job Status Error", error);

    return NextResponse.json(
      {
        success: false,
        message:
          error instanceof Error ? error.message : "Unknown job status error",
      },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  const principal = await demoAccess(request, PERMISSIONS.PACKAGE_ACTION_EXECUTE);
  if (principal instanceof Response) return principal;
  try {
    const body = await request.json();

    const tenantId = principal.tenantKey;
    const limit = body.limit ?? 5;

    jobQueue.seedDemoJobs(tenantId);

    const completedJobs = await jobRunner.runMany(tenantId, limit);

    return NextResponse.json({
      success: true,
      demo: true,
      data: {
        completedJobs,
        summary: jobQueue.summary(tenantId),
        jobs: jobQueue.list(tenantId),
      },
    });
  } catch (error) {
    console.error("Job Runner Error", error);

    return NextResponse.json(
      {
        success: false,
        message:
          error instanceof Error ? error.message : "Unknown job runner error",
      },
      { status: 500 },
    );
  }
}