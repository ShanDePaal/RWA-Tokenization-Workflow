import { NextResponse } from "next/server";
import { buildExportPackage } from "@/lib/orchestration/package";

// Returns the handover zip as base64 ({ filename, base64 }); the client saves it
// via the Electron native dialog or a browser download.
export async function GET() {
  return NextResponse.json(await buildExportPackage());
}
