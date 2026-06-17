import { NextRequest, NextResponse } from "next/server";
import { refreshAgentKnowledge, AGENT_DOMAIN } from "@/lib/knowledge";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ agentId: string }> }
) {
  const { agentId } = await params;
  if (!AGENT_DOMAIN[agentId])
    return NextResponse.json({ error: "unknown agent" }, { status: 404 });
  return NextResponse.json(await refreshAgentKnowledge(agentId));
}
