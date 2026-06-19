import { NextResponse } from "next/server";
import { buildReportPdf } from "@/lib/orchestration/report";

// The final handover report as a synthesized PDF ({ filename, base64 }); the
// client saves it via the Electron native dialog or a browser download.
export async function GET() {
  return NextResponse.json(await buildReportPdf());
}
