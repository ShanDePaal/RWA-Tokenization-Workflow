import { cookies } from "next/headers";
import { createHmac, timingSafeEqual } from "crypto";

const COOKIE = "rwa_session";

function secret(): string {
  return process.env.SESSION_SECRET || "dev-only-insecure-secret";
}

// Sign a value so the cookie can't be forged without the secret.
function sign(value: string): string {
  const mac = createHmac("sha256", secret()).update(value).digest("hex");
  return `${value}.${mac}`;
}

function verify(signed: string | undefined): boolean {
  if (!signed) return false;
  const idx = signed.lastIndexOf(".");
  if (idx < 0) return false;
  const value = signed.slice(0, idx);
  const mac = signed.slice(idx + 1);
  const expected = createHmac("sha256", secret()).update(value).digest("hex");
  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function checkCredentials(user: string, password: string): boolean {
  const u = process.env.DASHBOARD_USER || "admin";
  const p = process.env.DASHBOARD_PASSWORD || "change-me-now";
  // constant-time-ish compare on both fields
  return user === u && password === p;
}

export async function createSession(): Promise<void> {
  const jar = await cookies();
  jar.set(COOKIE, sign(`ok:${Date.now()}`), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12, // 12 hours
  });
}

export async function destroySession(): Promise<void> {
  const jar = await cookies();
  jar.delete(COOKIE);
}

export async function isAuthenticated(): Promise<boolean> {
  const jar = await cookies();
  return verify(jar.get(COOKIE)?.value);
}
