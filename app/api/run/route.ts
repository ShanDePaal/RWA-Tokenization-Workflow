import { NextRequest, NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import { getState, start, reset, abort, approve, tick } from "@/lib/orchestration/engine";

export async function GET() {
  if (!(await isAuthenticated()))
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(getState());
}

export async function POST(req: NextRequest) {
  if (!(await isAuthenticated()))
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { action } = await req.json().catch(() => ({}));
  switch (action) {
    case "start":
      return NextResponse.json(start());
    case "reset":
      return NextResponse.json(reset());
    case "abort":
      return NextResponse.json(abort());
    case "approve":
      return NextResponse.json(approve());
    case "tick":
      return NextResponse.json(tick());
    default:
      return NextResponse.json({ error: "unknown action" }, { status: 400 });
  }
}
