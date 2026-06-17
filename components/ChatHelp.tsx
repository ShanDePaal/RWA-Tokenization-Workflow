"use client";

import { useEffect, useRef, useState } from "react";

type Msg = { role: "user" | "assistant"; content: string };

const GREETING =
  "Hi — I'm the workflow assistant. Ask me how to run the pipeline, what any agent does, the approval gate, costs, or anything about using this dashboard.";

export default function ChatHelp() {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([{ role: "assistant", content: GREETING }]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, open]);

  async function send() {
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    const next = [...msgs, { role: "user" as const, content: text }];
    setMsgs([...next, { role: "assistant", content: "" }]);
    setBusy(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: next }),
      });
      if (!res.ok || !res.body) {
        const t = await res.text().catch(() => "Error.");
        setMsgs((m) => updateLast(m, t));
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        setMsgs((m) => updateLast(m, acc));
      }
    } catch {
      setMsgs((m) => updateLast(m, "Network error — try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {/* launcher */}
      <button
        onClick={() => setOpen((o) => !o)}
        className="fixed bottom-5 right-5 z-20 h-12 w-12 rounded-full bg-accent hover:bg-accent-hover text-white shadow-lg flex items-center justify-center transition-colors"
        aria-label="Help assistant"
      >
        {open ? "✕" : "?"}
      </button>

      {open && (
        <div className="fixed bottom-20 right-5 z-20 w-[360px] max-w-[calc(100vw-2.5rem)] h-[480px] max-h-[70vh] rounded-xl border border-border bg-panel shadow-2xl flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-border flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-success" />
            <span className="text-sm font-medium">Workflow assistant</span>
            <span className="text-[10px] text-muted ml-auto">Claude</span>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
            {msgs.map((m, i) => (
              <div key={i} className={m.role === "user" ? "text-right" : ""}>
                <div
                  className={`inline-block text-xs leading-relaxed rounded-lg px-3 py-2 max-w-[85%] text-left whitespace-pre-wrap ${
                    m.role === "user"
                      ? "bg-accent text-white"
                      : "bg-bg border border-border text-muted-light"
                  }`}
                >
                  {m.content || (busy && i === msgs.length - 1 ? "…" : "")}
                </div>
              </div>
            ))}
            <div ref={bottom} />
          </div>

          <div className="border-t border-border p-2 flex gap-2">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && send()}
              placeholder="Ask about the workflow…"
              className="flex-1 rounded-lg border border-border bg-bg px-3 py-2 text-xs outline-none focus:border-accent transition-colors"
            />
            <button
              onClick={send}
              disabled={busy}
              className="rounded-lg bg-accent hover:bg-accent-hover disabled:opacity-50 text-white text-xs font-medium px-3 transition-colors"
            >
              Send
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function updateLast(m: Msg[], content: string): Msg[] {
  const copy = [...m];
  copy[copy.length - 1] = { role: "assistant", content };
  return copy;
}
