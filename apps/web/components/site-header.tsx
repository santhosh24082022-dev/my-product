import { Suspense } from "react";
import { Brand } from "./brand";
import { HeaderSearch } from "./header-search";
import { HeaderShopLinks } from "../features/shop/views/header-buttons";
import { ThemeToggle } from "./theme-toggle";
import { UserMenu } from "./user-menu";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/80 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Brand />
        <Suspense>
          <HeaderSearch />
        </Suspense>
        <div className="flex items-center gap-2">
          <HeaderShopLinks />
          <ThemeToggle />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
