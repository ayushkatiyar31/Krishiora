"use client";

import { Menu, X } from "lucide-react";
import { useRef, type ReactNode } from "react";

export function MobileMenu({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const trigger = useRef<HTMLElement>(null);
  return (
    <details
      className="group lg:hidden"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.currentTarget.open = false;
          trigger.current?.focus();
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          event.currentTarget.open = false;
      }}
      onClick={(event) => {
        if (event.target instanceof Element && event.target.closest("a"))
          event.currentTarget.open = false;
      }}
    >
      <summary
        ref={trigger}
        aria-label={label}
        className="flex size-11 cursor-pointer list-none items-center justify-center rounded-control text-primary hover:bg-secondary [&::-webkit-details-marker]:hidden"
      >
        <Menu aria-hidden className="group-open:hidden" />
        <X aria-hidden className="hidden group-open:block" />
      </summary>
      <div className="absolute inset-x-0 top-full z-20 border-y border-border bg-card p-4 shadow-panel">
        {children}
      </div>
    </details>
  );
}
