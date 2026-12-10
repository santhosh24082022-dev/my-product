import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { SITE } from "@repo/config";

export function Brand({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 text-lg font-semibold tracking-tight">
      <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
        <ShoppingBag className="size-4" />
      </span>
      {SITE.name}
    </Link>
  );
}
