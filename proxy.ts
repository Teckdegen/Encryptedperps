import { NextResponse, type NextRequest } from "next/server";
import { APP_PAGES_ENABLED, isAppPagePath } from "./lib/app-access";

export function proxy(request: NextRequest) {
  if (APP_PAGES_ENABLED) return NextResponse.next();

  const { pathname } = request.nextUrl;
  if (!isAppPagePath(pathname)) return NextResponse.next();

  const home = request.nextUrl.clone();
  home.pathname = "/";
  home.search = "";
  return NextResponse.redirect(home);
}

export const config = {
  matcher: ["/trade/:path*", "/markets/:path*", "/portfolio/:path*", "/earn/:path*"],
};
