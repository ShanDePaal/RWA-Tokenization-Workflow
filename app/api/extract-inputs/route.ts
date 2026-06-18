import { NextRequest, NextResponse } from "next/server";
import { extractInputs, type ExtractTarget } from "@/lib/orchestration/extract";

// Pull form-input values from uploaded documents via the relevant pipeline agent.
export async function POST(req: NextRequest) {
  const { target } = await req.json().catch(() => ({}));
  if (target !== "property" && target !== "tokenomics")
    return NextResponse.json({ error: "invalid target" }, { status: 400 });
  return NextResponse.json(await extractInputs(target as ExtractTarget));
}
