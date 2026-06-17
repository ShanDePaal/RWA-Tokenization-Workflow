"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [user, setUser] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user, password }),
    });
    setLoading(false);
    if (res.ok) {
      router.push("/dashboard");
      router.refresh();
    } else {
      setError("Invalid credentials. Try again.");
    }
  }

  return (
    <main className="grid-bg min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-panel mb-4">
            <span className="text-accent text-lg font-semibold">R</span>
          </div>
          <h1 className="text-xl font-semibold tracking-tight">RWA Tokenization Workflow</h1>
          <p className="text-sm text-muted mt-1">Sign in to access the control dashboard</p>
        </div>

        <form
          onSubmit={submit}
          className="rounded-xl border border-border bg-panel p-6 space-y-4"
        >
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-light">Username</label>
            <input
              value={user}
              onChange={(e) => setUser(e.target.value)}
              autoComplete="username"
              className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm outline-none focus:border-accent transition-colors"
              placeholder="admin"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-light">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm outline-none focus:border-accent transition-colors"
              placeholder="••••••••"
            />
          </div>

          {error && (
            <p className="text-xs text-danger bg-danger/10 border border-danger/30 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-accent hover:bg-accent-hover disabled:opacity-50 text-white text-sm font-medium py-2 transition-colors"
          >
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <p className="text-center text-xs text-muted mt-4">
          Credentials are set in <code className="text-muted-light">.env.local</code>
        </p>
      </div>
    </main>
  );
}
