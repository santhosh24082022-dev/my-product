import { DASHBOARD_BY_ROLE, PROTECTED_PREFIXES } from "@repo/config";
import type { RoleName } from "@repo/types";

/** Where to send a user after sign-in: a same-site `next` path they're allowed to see, else their dashboard. */
export function postLoginPath(next: string | null | undefined, role: RoleName): string {
  const fallback = DASHBOARD_BY_ROLE[role];
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  const rule = PROTECTED_PREFIXES.find((p) => next === p.prefix || next.startsWith(`${p.prefix}/`));
  if (rule?.role && rule.role !== role) return fallback;
  return next;
}
