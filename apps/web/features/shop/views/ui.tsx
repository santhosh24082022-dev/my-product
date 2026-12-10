import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ROUTES } from "@repo/config";
import { cn } from "@repo/ui/cn";
import { buttonClasses } from "@repo/ui/button";

export function EmptyState({ title, text, href, cta }: { title: string; text: string; href: string; cta: string }) {
  return (
    <div className="rounded-card border border-dashed border-border px-6 py-16 text-center">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{text}</p>
      <Link href={href} className={cn(buttonClasses("primary"), "mt-5")}>{cta}</Link>
    </div>
  );
}

export type BackLink = { href: string; label: string };
/** Back link used by the account sub-pages (orders, wishlist, addresses). */
export const BACK_TO_ACCOUNT: BackLink = { href: ROUTES.account, label: "My account" };

export function PageShell({ title, children, wide, back }: { title: string; children: React.ReactNode; wide?: boolean; back?: BackLink }) {
  return (
    <div className={cn("mx-auto space-y-6 px-4 py-8 sm:px-6", wide ? "max-w-7xl" : "max-w-4xl")}>
      {back && (
        <Link href={back.href} className="-mb-2 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden /> {back.label}
        </Link>
      )}
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {children}
    </div>
  );
}

const STATUS_STYLE: Record<string, string> = {
  pending: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  paid: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
  processing: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
  shipped: "bg-violet-500/15 text-violet-600 dark:text-violet-400",
  delivered: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  cancelled: "bg-destructive/15 text-destructive",
};

export function StatusBadge({ status }: { status: string }) {
  return <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium capitalize", STATUS_STYLE[status] ?? "bg-muted text-muted-foreground")}>{status}</span>;
}

export function Row({ label, value, strong }: { label: string; value: React.ReactNode; strong?: boolean }) {
  return (
    <div className={cn("flex items-center justify-between text-sm", strong && "border-t border-border pt-3 text-base font-semibold")}>
      <span className={strong ? "" : "text-muted-foreground"}>{label}</span>
      <span>{value}</span>
    </div>
  );
}
