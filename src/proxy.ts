import { NextRequest, NextResponse } from "next/server";
import { getAuthEnv } from "@/lib/auth/env";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth/session";

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/login") return NextResponse.next();

  let session = null;
  try {
    const token = request.cookies.get(SESSION_COOKIE)?.value;
    session = await verifySessionToken(token, new Date(), getAuthEnv().sessionSecret);
  } catch {
    // Configuração inválida ou falha na verificação mantém a rota bloqueada.
  }

  const response = session
    ? NextResponse.next()
    : NextResponse.redirect(new URL("/login", request.url));
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const config = {
  matcher: [
    "/((?!login/?$|_next/(?:static|image)(?:/|$)|favicon\\.ico$|.*\\.(?:avif|css|gif|ico|jpe?g|js|png|svg|webp|woff2?|ttf|txt|webmanifest)$).*)",
  ],
};
