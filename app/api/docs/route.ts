import { NextRequest, NextResponse } from "next/server";
import { isAuthenticated } from "@/lib/auth";
import { listDocs, addDoc, deleteDoc } from "@/lib/orchestration/docs";

const MAX_BYTES = 15 * 1024 * 1024; // 15 MB

export async function GET() {
  if (!(await isAuthenticated()))
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(listDocs());
}

export async function POST(req: NextRequest) {
  if (!(await isAuthenticated()))
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File))
    return NextResponse.json({ error: "no file" }, { status: 400 });
  if (file.size > MAX_BYTES)
    return NextResponse.json({ error: "file too large (max 15 MB)" }, { status: 413 });
  const buf = Buffer.from(await file.arrayBuffer());
  const meta = await addDoc(file.name, file.type || "application/octet-stream", buf);
  return NextResponse.json(meta);
}

export async function DELETE(req: NextRequest) {
  if (!(await isAuthenticated()))
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "no id" }, { status: 400 });
  deleteDoc(id);
  return NextResponse.json({ ok: true });
}
