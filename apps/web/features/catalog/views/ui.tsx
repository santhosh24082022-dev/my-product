import { cn } from "@repo/ui/cn";

export function Badge({ tone = "muted", children }: { tone?: "muted" | "ok" | "warn"; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium",
        tone === "ok" && "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
        tone === "warn" && "bg-amber-500/15 text-amber-600 dark:text-amber-400",
        tone === "muted" && "bg-muted text-muted-foreground",
      )}
    >
      {children}
    </span>
  );
}

export function Pager({ page, pages, onPage }: { page: number; pages: number; onPage: (p: number) => void }) {
  if (pages <= 1) return null;
  const btn = "h-9 rounded-lg border border-border px-3 text-sm hover:bg-muted disabled:pointer-events-none disabled:opacity-50";
  return (
    <nav className="flex items-center justify-between gap-3 pt-2" aria-label="Pagination">
      <button type="button" className={btn} disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Previous
      </button>
      <span className="text-sm text-muted-foreground">
        Page {page} of {pages}
      </span>
      <button type="button" className={btn} disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Next
      </button>
    </nav>
  );
}

export function Checkbox({ label, ...props }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" className="size-4 accent-[var(--primary)]" {...props} />
      {label}
    </label>
  );
}

// Product images come from our own API (/uploads/*, proxied by Next), so a plain <img> is the right tool.
export function ProductImage({ src, alt, className }: { src?: string | null; alt: string; className?: string }) {
  if (!src) return <div className={cn("grid place-items-center bg-muted text-xs text-muted-foreground", className)}>No image</div>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} loading="lazy" className={cn("object-cover", className)} />;
}
