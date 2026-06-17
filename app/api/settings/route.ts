import { NextRequest, NextResponse } from "next/server";
import { getSettings, setSettings } from "@/lib/orchestration/settings";

export async function GET() {
  return NextResponse.json(getSettings());
}

export async function POST(req: NextRequest) {
  const patch = await req.json().catch(() => ({}));
  return NextResponse.json(setSettings({ perfMode: !!patch.perfMode }));
}
