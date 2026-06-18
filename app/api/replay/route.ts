import { NextResponse } from "next/server";
import { saveReplay, getReplay } from "@/lib/orchestration/replay";

// GET → the saved replay snapshot (for the Replay window to animate).
// POST → snapshot the current run if it's complete (called when Replay is opened).
export async function GET() {
  return NextResponse.json(getReplay());
}

export async function POST() {
  return NextResponse.json(saveReplay());
}
