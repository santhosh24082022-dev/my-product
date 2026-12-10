/**
 * The single place HTTP happens. Orval-generated functions call `apiRequest`, which gives us:
 *  - cookie sessions (httpOnly cookie is sent automatically) and an optional Bearer token
 *  - one error type (ApiError) with FastAPI messages unwrapped
 *  - a global "session expired" interceptor
 *  - form-urlencoded / JSON bodies and query params
 */

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public detail?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }

  /** Machine-readable reason when the API sends `{ detail: { code, message } }` (e.g. "invalid_code", "locked"). */
  get code(): string | undefined {
    const d = (this.detail as { detail?: { code?: unknown } } | null | undefined)?.detail;
    return d && typeof d === "object" && typeof d.code === "string" ? d.code : undefined;
  }
}

export interface RequestConfig {
  url: string;
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  params?: Record<string, unknown>;
  data?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

export interface RequestOptions extends Omit<RequestInit, "body" | "method" | "headers"> {
  /** Absolute API origin for server-side calls (proxy.ts, server components). Browser calls stay same-origin. */
  baseUrl?: string;
  headers?: Record<string, string>;
  /** Sees the raw Response (e.g. to forward Set-Cookie headers from proxy.ts) before the body is parsed. */
  onResponse?: (response: Response) => void;
}

// ---- interceptors ---------------------------------------------------------------------------
let tokenGetter: (() => string | null | undefined) | undefined;
let unauthorizedHandler: (() => void) | undefined;

/** Optional Bearer token (non-browser clients). Browsers rely on the httpOnly session cookie. */
export const setAuthTokenGetter = (fn: typeof tokenGetter) => void (tokenGetter = fn);

/** Called when an authenticated request comes back 401 (expired/revoked session). */
export const setUnauthorizedHandler = (fn: typeof unauthorizedHandler) => void (unauthorizedHandler = fn);

// ---- helpers ---------------------------------------------------------------------------------
function messageFrom(body: unknown, fallback: string): string {
  const detail = (body as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") return detail;
  if (detail && typeof detail === "object" && !Array.isArray(detail)) {
    const m = (detail as { message?: unknown }).message;
    if (typeof m === "string") return m;
  }
  if (Array.isArray(detail) && detail[0]) {
    const first = detail[0] as { loc?: (string | number)[]; msg?: string }; // FastAPI validation error
    return `${String(first.loc?.at(-1) ?? "field")}: ${first.msg ?? "invalid"}`;
  }
  return fallback;
}

function buildUrl(url: string, params: RequestConfig["params"], baseUrl = "") {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params ?? {})) {
    if (v === undefined || v === null || v === "") continue;
    if (Array.isArray(v)) v.forEach((x) => qs.append(k, String(x)));
    else qs.set(k, String(v));
  }
  const query = qs.toString();
  return `${baseUrl}${url}${query ? `?${query}` : ""}`;
}

/** Sign-in/out endpoints: a 401 here is a real answer, never a reason to refresh the session. */
const isAuthEndpoint = (url: string) => /\/auth\/(login|register|otp\/(verify|resend)|password\/(forgot|reset)|refresh|logout)$/.test(url);
/** `me` is how the app asks "am I signed in?", so a 401 there is normal and must not raise the expiry alert. */
const isSessionProbe = (url: string) => isAuthEndpoint(url) || /\/auth\/me$/.test(url);

// One refresh at a time: concurrent 401s share a single in-flight rotation (refresh tokens are single-use).
let refreshing: Promise<boolean> | null = null;
function refreshSession(): Promise<boolean> {
  refreshing ??= fetch("/api/v1/auth/refresh", { method: "POST", credentials: "same-origin", cache: "no-store" })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

// ---- the mutator -----------------------------------------------------------------------------
export async function apiRequest<T>(config: RequestConfig, options: RequestOptions = {}): Promise<T> {
  return send<T>(config, options, false);
}

async function send<T>(config: RequestConfig, options: RequestOptions, isRetry: boolean): Promise<T> {
  const { baseUrl, headers: extraHeaders, onResponse, ...init } = options;
  const headers: Record<string, string> = { Accept: "application/json", ...config.headers, ...extraHeaders };

  let body: BodyInit | undefined;
  const { data } = config;
  if (data instanceof URLSearchParams || data instanceof FormData) {
    body = data;
    for (const k of Object.keys(headers)) if (k.toLowerCase() === "content-type") delete headers[k]; // the browser adds it, with the multipart boundary
  } else if (data !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(data);
  }

  const token = tokenGetter?.();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(buildUrl(config.url, config.params, baseUrl), {
      credentials: "same-origin",
      cache: "no-store",
      ...init,
      method: config.method,
      headers,
      body,
      signal: config.signal ?? init.signal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e; // cancelled by React Query
    throw new ApiError(0, "Can't reach the server. Check your connection and try again.");
  }

  onResponse?.(res);

  // Access token expired? Rotate the refresh token once (browser only), then replay the request.
  if (res.status === 401 && !isRetry && typeof window !== "undefined" && !isAuthEndpoint(config.url)) {
    if (await refreshSession()) return send<T>(config, options, true);
  }

  const parsed = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && !isSessionProbe(config.url)) unauthorizedHandler?.();
    throw new ApiError(res.status, messageFrom(parsed, `Request failed (${res.status})`), parsed);
  }
  return parsed as T;
}

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong");
