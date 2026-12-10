import { NextResponse, type NextRequest } from "next/server";
import { DASHBOARD_BY_ROLE, GUEST_ONLY, PROTECTED_PREFIXES, ROUTES } from "@repo/config";
import { ApiError, authMe, authRefresh, type UserOut } from "@repo/api-client";

const API_URL = process.env.API_URL ?? "http://localhost:8000";
const REFRESH_COOKIE = "refresh_token";

interface Session {
  user: UserOut | null;
  /** Set-Cookie headers from a token refresh, to forward to the browser. */
  setCookies: string[];
}

/**
 * Ask the API who this visitor is (the API stays the source of truth: expiry, deactivation, role).
 * The access token lives 15 minutes, so when it has lapsed but a refresh token exists, rotate it here
 * and pass the new cookies along, so a valid session is never bounced to the login page.
 */
async function resolveSession(request: NextRequest): Promise<Session> {
  const cookie = request.headers.get("cookie");
  if (!cookie) return { user: null, setCookies: [] };
  try {
    return { user: await authMe({ baseUrl: API_URL, headers: { cookie } }), setCookies: [] };
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 401 || !cookie.includes(`${REFRESH_COOKIE}=`)) {
      return { user: null, setCookies: [] };
    }
  }
  let setCookies: string[] = [];
  try {
    const user = await authRefresh({
      baseUrl: API_URL,
      headers: { cookie },
      onResponse: (res) => {
        setCookies = res.headers.getSetCookie(); // new tokens on success, cleared cookies on a dead session
      },
    });
    return { user, setCookies };
  } catch {
    return { user: null, setCookies };
  }
}

/** First line of defence: redirects before a protected page renders. Real authorization is enforced by the API. */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const rule = PROTECTED_PREFIXES.find((p) => pathname === p.prefix || pathname.startsWith(`${p.prefix}/`));
  const isGuestOnly = GUEST_ONLY.includes(pathname);
  const isAdminLogin = pathname === ROUTES.adminLogin || pathname === ROUTES.adminRegister;

  const { user, setCookies } = await resolveSession(request);
  const done = (res: NextResponse) => {
    setCookies.forEach((c) => res.headers.append("set-cookie", c));
    return res;
  };
  const redirect = (to: URL | string) => done(NextResponse.redirect(typeof to === "string" ? new URL(to, request.url) : to));

  if (isGuestOnly && user) return redirect(DASHBOARD_BY_ROLE[user.role_name]);

  if (rule && !isAdminLogin) {
    if (!user) {
      const login = new URL(rule.role === "admin" ? ROUTES.adminLogin : ROUTES.login, request.url);
      login.searchParams.set("next", pathname + request.nextUrl.search);
      return redirect(login);
    }
    if (rule.role && user.role_name !== rule.role) return redirect(DASHBOARD_BY_ROLE[user.role_name]);
    // Admins don't have a customer account page: send them to their own dashboard.
    if (pathname.startsWith(ROUTES.account) && user.role_name === "admin") return redirect(ROUTES.admin);
  }
  return done(NextResponse.next());
}

export const config = {
  matcher: ["/admin/:path*", "/account/:path*", "/checkout/:path*", "/cart/:path*", "/wishlist/:path*", "/orders/:path*", "/login", "/register", "/forgot-password"],
};
