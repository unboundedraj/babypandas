"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { navLinks } from "@/lib/site";

export function NavLinks() {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="hidden items-center gap-1 sm:flex">
      {navLinks.map(({ href, label }) => {
        const current = href === pathname;
        return (
          <Link
            key={href}
            href={href}
            aria-current={current ? "page" : undefined}
            className="relative rounded-full px-3 py-2.5 text-sm font-bold text-muted-foreground transition-colors duration-150 outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current=page]:text-foreground after:absolute after:inset-x-3 after:bottom-1.5 after:h-0.5 after:origin-left after:scale-x-0 after:rounded-full after:bg-current after:transition-transform after:duration-150 hover:after:scale-x-100 aria-[current=page]:after:scale-x-100 aria-[current=page]:after:bg-primary"
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

export function MobileNav() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="ghost" size="icon-lg" className="sm:hidden" aria-label="Open menu">
            <Menu className="size-5" aria-hidden="true" />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="min-w-48">
        {navLinks.map(({ href, label }) => (
          <DropdownMenuItem key={href} className="min-h-11 text-base" render={<Link href={href} />}>
            {label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
