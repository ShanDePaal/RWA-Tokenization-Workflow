import { NextResponse } from "next/server";
import os from "node:os";
import { isAuthenticated } from "@/lib/auth";

export async function GET() {
  if (!(await isAuthenticated()))
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const cpus = os.cpus() || [];
  const cores = cpus.length;
  const ramGB = Math.max(1, Math.round(os.totalmem() / 1_000_000_000));
  const cpuModel = (cpus[0]?.model || "Unknown CPU").trim();

  // Advisory tiers. The heavy AI work runs on Anthropic's servers — the local
  // device mainly handles the UI plus several live streams at once, so this
  // gauges how smoothly it'll render the parallel coding teams.
  let tier: "strong" | "ok" | "light";
  if (cores >= 8 && ramGB >= 16) tier = "strong";
  else if (cores >= 4 && ramGB >= 8) tier = "ok";
  else tier = "light";

  return NextResponse.json({
    cpuModel,
    cores,
    ramGB,
    platform: os.platform(),
    arch: os.arch(),
    tier,
    recommendedPerfMode: tier === "light",
  });
}
