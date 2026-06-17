import { NextRequest, NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import { refreshAgentKnowledge, AGENT_DOMAIN } from "@/lib/knowledge";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ agentId: string }> }
) {
  if (!(await isAuthenticated()))
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { agentId } = await params;
  if (!AGENT_DOMAIN[agentId])
    return NextResponse.json({ error: "unknown agent" }, { status: 404 });
  return NextResponse.json(await refreshAgentKnowledge(agentId));
}
