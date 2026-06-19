import { NextRequest, NextResponse } from "next/server";
import { getState, start, reset, abort, approve, resume, revise } from "@/lib/orchestration/engine";

export async function GET() {
  return NextResponse.json(getState());
}

export async function POST(req: NextRequest) {
  const { action, feedback } = await req.json().catch(() => ({}));
  switch (action) {
    case "start":
      return NextResponse.json(start());
    case "reset":
      return NextResponse.json(reset());
    case "abort":
      return NextResponse.json(abort());
    case "approve":
      return NextResponse.json(approve());
    case "revise":
      return NextResponse.json(revise(feedback));
    case "resume":
      return NextResponse.json(resume());
    default:
      return NextResponse.json({ error: "unknown action" }, { status: 400 });
  }
}
