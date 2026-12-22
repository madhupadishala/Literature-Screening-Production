import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    { ok: false, message: "Test execution is unavailable on this endpoint." },
    { status: 503 },
  );
}

export async function GET() {
  return NextResponse.json({ ok: true, executionAvailable: false, generatedAt: new Date().toISOString() });
}
