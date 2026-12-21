import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getAuthEnv } from "./env";

export const SESSION_COOKIE = "session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

export interface Session {
  expiresAt: Date;
}

const encoder = new TextEncoder();

function importKey(secret: string) {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function createSessionToken(now: Date, secret: string): Promise<string> {
  const expires = Math.floor(now.getTime() / 1000) + SESSION_MAX_AGE_SECONDS;
  const payload = `v1.${expires}`;
  const signature = await crypto.subtle.sign("HMAC", await importKey(secret), encoder.encode(payload));
  return `${payload}.${Buffer.from(signature).toString("base64url")}`;
}

export async function verifySessionToken(
  token: string | undefined,
  now: Date,
  secret: string,
): Promise<Session | null> {
  const match = token?.match(/^v1\.([1-9]\d{0,12})\.([A-Za-z0-9_-]{43})$/);
  if (!match) return null;

  const [, expires, encoded] = match;
  const expiresAt = new Date(Number(expires) * 1000);
  if (!Number.isFinite(expiresAt.getTime()) || expiresAt <= now || !encoded) return null;

  const signature = Buffer.from(encoded, "base64url");
  // Rejeita grafias alternativas que decodificam para os mesmos bytes.
  if (signature.toString("base64url") !== encoded) return null;
  const valid = await crypto.subtle.verify(
    "HMAC",
    await importKey(secret),
    signature,
    encoder.encode(`v1.${expires}`),
  );
  return valid ? { expiresAt } : null;
}

export async function getSession(): Promise<Session | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return verifySessionToken(token, new Date(), getAuthEnv().sessionSecret);
}

export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}

export async function setSessionCookie(): Promise<void> {
  const token = await createSessionToken(new Date(), getAuthEnv().sessionSecret);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
    secure: process.env.NODE_ENV === "production",
  });
}

export async function clearSessionCookie(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}
