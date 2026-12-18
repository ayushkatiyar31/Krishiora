"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function PublicLink({ href, label }: { href: string; label: string }) {
  const current = usePathname() === href;
  return (
    <Link
      href={href}
      prefetch={false}
      aria-current={current ? "page" : undefined}
      className="site-link public-nav-link justify-start font-semibold"
    >
      {label}
    </Link>
  );
}

export function SkipLink({ label }: { label: string }) {
  return (
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-card focus:px-4"
      onClick={(event) => {
        const main = document.getElementById("main");
        if (!main) return;
        // Moving keyboard focus should not add a browser history entry.
        event.preventDefault();
        main.focus();
        main.scrollIntoView();
      }}
    >
      {label}
    </a>
  );
}
