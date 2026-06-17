"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type DocMeta = {
  id: string;
  name: string;
  mime: string;
  size: number;
  chars: number;
  addedAt: number;
  note?: string;
};

function kb(n: number) {
  return n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export default function DocumentsPanel() {
  const [docs, setDocs] = useState<DocMeta[]>([]);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/docs");
    if (res.ok) setDocs(await res.json());
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setError("");
    setBusy(true);
    for (const file of Array.from(files)) {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/docs", { method: "POST", body: fd });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        setError(e.error || `Failed to upload ${file.name}`);
      }
    }
    setBusy(false);
    load();
  }

  async function remove(id: string) {
    await fetch(`/api/docs?id=${id}`, { method: "DELETE" });
    load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">Documents</h2>
        <p className="text-sm text-muted">
          Upload supporting files (appraisals, leases, deeds, legal opinions). Their text is
          extracted and fed to the analysis, legal, business-dev, tokenomics, and validation agents.
        </p>
      </div>

      {/* dropzone */}
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files); }}
        onClick={() => inputRef.current?.click()}
        className={`rounded-xl border border-dashed p-8 text-center cursor-pointer transition-colors ${
          drag ? "border-accent bg-accent/5" : "border-border hover:border-border-light bg-panel"
        }`}
      >
        <p className="text-sm text-muted-light">
          {busy ? "Uploading & extracting…" : "Drop files here, or click to choose"}
        </p>
        <p className="text-[11px] text-muted mt-1">PDF, images, or text files · max 15 MB each</p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".pdf,.txt,.md,.csv,.json,image/*"
          className="hidden"
          onChange={(e) => upload(e.target.files)}
        />
      </div>

      {error && (
        <p className="text-xs text-danger bg-danger/10 border border-danger/30 rounded-lg px-3 py-2">{error}</p>
      )}

      {/* list */}
      <div className="rounded-xl border border-border bg-panel divide-y divide-border">
        {docs.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-muted">No documents uploaded yet.</div>
        ) : (
          docs.map((d) => (
            <div key={d.id} className="flex items-center gap-3 px-4 py-3">
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate">{d.name}</div>
                <div className="text-[11px] text-muted">
                  {kb(d.size)} · {d.chars.toLocaleString()} chars extracted
                  {d.note && <span className="text-warning"> · {d.note}</span>}
                </div>
              </div>
              <button
                onClick={() => remove(d.id)}
                className="text-[11px] border border-border rounded px-2 py-1 text-muted hover:text-danger hover:border-danger/50 transition-colors"
              >
                Remove
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
