import { NextResponse } from "next/server";
import { exportReport } from "@/lib/orchestration/engine";

export async function GET() {
  return NextResponse.json(exportReport());
}
