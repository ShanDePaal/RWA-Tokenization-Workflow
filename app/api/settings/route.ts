import { NextRequest, NextResponse } from "next/server";
import { getSettings, setSettings } from "@/lib/orchestration/settings";

export async function GET() {
  return NextResponse.json(getSettings());
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const patch: { perfMode?: boolean; systemChecked?: boolean } = {};
  if ("perfMode" in body) patch.perfMode = !!body.perfMode;
  if ("systemChecked" in body) patch.systemChecked = !!body.systemChecked;
  return NextResponse.json(setSettings(patch));
}
