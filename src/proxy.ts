import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/* Só redireciona quem não tem cookie. A autorização real fica no serviço. */
export function proxy(request: NextRequest) {
  if (getSessionCookie(request)) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  matcher: [
    "/inicio",
    "/selecionar-rede",
    "/gestao/:path*",
    "/alunos/:path*",
    "/turmas/:path*",
    "/secretaria/:path*",
    "/professor/:path*",
    "/aulas/:path*",
    "/familia/:path*",
  ],
};
