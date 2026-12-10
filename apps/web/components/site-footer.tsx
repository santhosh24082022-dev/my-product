import { SITE } from "@repo/config";

export function SiteFooter() {
  return (
    <footer className="border-t border-border py-8 text-center text-sm text-muted-foreground">
      © {new Date().getFullYear()} {SITE.name}. All rights reserved.
    </footer>
  );
}
