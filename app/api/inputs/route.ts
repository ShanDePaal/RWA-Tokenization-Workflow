import { NextRequest, NextResponse } from "next/server";
import { getInputs, setInputs } from "@/lib/orchestration/inputs";

export async function GET() {
  return NextResponse.json(getInputs());
}

export async function POST(req: NextRequest) {
  const patch = await req.json().catch(() => ({}));
  return NextResponse.json(setInputs(patch));
}
