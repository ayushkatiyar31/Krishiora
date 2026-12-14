"use client";

import type { ReactElement, ReactNode } from "react";
import {
  AlertDialog as A,
  Dialog as D,
  DropdownMenu as M,
  Tabs as T,
  Toast as N,
  Tooltip as H,
} from "radix-ui";
import { CheckCircle, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button, IconButton } from "./button";

type Popup = {
  trigger: ReactElement;
  title: string;
  description: string;
  closeLabel: string;
  children?: ReactNode;
  lang?: string;
};
const backdrop = "fixed inset-0 z-40 bg-ink/50";
const modal = "panel fixed z-50 max-h-[90dvh] overflow-y-auto grid gap-4";
const center =
  "left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(28rem,calc(100%-2rem))]";

function Surface({
  trigger,
  title,
  description,
  closeLabel,
  children,
  sheet,
  lang,
}: Popup & { sheet?: boolean }) {
  return (
    <D.Root>
      <D.Trigger asChild>{trigger}</D.Trigger>
      <D.Portal>
        <D.Overlay className={backdrop} />
        <D.Content
          lang={lang}
          className={cn(
            modal,
            sheet
              ? "inset-x-0 bottom-0 mx-auto max-w-xl rounded-b-none pb-[calc(1.5rem+env(safe-area-inset-bottom))]"
              : center,
          )}
        >
          <D.Title className="card-title">{title}</D.Title>
          <D.Description>{description}</D.Description>
          {children}
          <D.Close asChild>
            <Button>{closeLabel}</Button>
          </D.Close>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
export function Dialog(props: Popup) {
  return <Surface {...props} />;
}
export function MobileSheet(props: Popup) {
  return <Surface {...props} sheet />;
}
export function ConfirmationDialog({
  trigger,
  title,
  description,
  closeLabel,
  confirmLabel,
  onConfirm,
  lang,
}: Omit<Popup, "children"> & { confirmLabel: string; onConfirm: () => void }) {
  return (
    <A.Root>
      <A.Trigger asChild>{trigger}</A.Trigger>
      <A.Portal>
        <A.Overlay className={backdrop} />
        <A.Content lang={lang} className={cn(modal, center)}>
          <A.Title className="card-title">{title}</A.Title>
          <A.Description>{description}</A.Description>
          <div className="cluster justify-end">
            <A.Cancel asChild>
              <Button variant="outline">{closeLabel}</Button>
            </A.Cancel>
            <A.Action asChild>
              <Button variant="destructive" onClick={onConfirm}>
                {confirmLabel}
              </Button>
            </A.Action>
          </div>
        </A.Content>
      </A.Portal>
    </A.Root>
  );
}
export function DropdownMenu({
  trigger,
  items,
  lang,
}: {
  trigger: ReactElement;
  items: { label: string; onSelect: () => void; disabled?: boolean }[];
  lang?: string;
}) {
  return (
    <M.Root>
      <M.Trigger asChild>{trigger}</M.Trigger>
      <M.Portal>
        <M.Content
          lang={lang}
          sideOffset={6}
          collisionPadding={12}
          className="z-50 max-h-(--radix-dropdown-menu-content-available-height) w-56 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-control border border-border bg-card p-2 shadow-panel"
        >
          {items.map(({ label, ...props }) => (
            <M.Item
              key={label}
              {...props}
              className="flex min-h-11 cursor-pointer items-center rounded-control px-3 data-disabled:text-muted-foreground data-highlighted:bg-secondary"
            >
              {label}
            </M.Item>
          ))}
        </M.Content>
      </M.Portal>
    </M.Root>
  );
}
export function Tooltip({
  trigger,
  text,
  lang,
}: {
  trigger: ReactElement;
  text: string;
  lang?: string;
}) {
  return (
    <H.Provider>
      <H.Root>
        <H.Trigger asChild>{trigger}</H.Trigger>
        <H.Portal>
          <H.Content
            lang={lang}
            sideOffset={6}
            collisionPadding={12}
            className="z-50 max-w-[min(18rem,90vw)] rounded-control bg-ink px-3 py-2 text-card"
          >
            {text}
          </H.Content>
        </H.Portal>
      </H.Root>
    </H.Provider>
  );
}
type Tab = { value: string; label: string; content: ReactNode };
export function Tabs({
  label,
  items,
}: {
  label: string;
  items: [Tab, ...Tab[]];
}) {
  return (
    <T.Root defaultValue={items[0].value}>
      <T.List aria-label={label} className="cluster border-b border-border">
        {items.map((item) => (
          <T.Trigger
            key={item.value}
            value={item.value}
            className="border-b-2 border-transparent px-3 py-2 font-semibold hover:bg-muted data-[state=active]:border-primary data-[state=active]:text-primary"
          >
            {item.label}
          </T.Trigger>
        ))}
      </T.List>
      {items.map((item) => (
        <T.Content className="pt-4" key={item.value} value={item.value}>
          {item.content}
        </T.Content>
      ))}
    </T.Root>
  );
}
export function Toast({
  open,
  onOpenChange,
  label,
  closeLabel,
  children,
  lang,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  label: string;
  closeLabel: string;
  children: ReactNode;
  lang?: string;
}) {
  return (
    <N.Provider label={label}>
      <N.Root
        lang={lang}
        open={open}
        onOpenChange={onOpenChange}
        className="panel flex items-center gap-3"
      >
        <CheckCircle aria-hidden className="shrink-0 text-success" />
        <N.Description>{children}</N.Description>
        <N.Close asChild>
          <IconButton className="ml-auto" label={closeLabel} variant="ghost">
            <X aria-hidden />
          </IconButton>
        </N.Close>
      </N.Root>
      <N.Viewport
        lang={lang}
        label={label}
        className="fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-50 w-[min(24rem,calc(100vw-2rem))]"
      />
    </N.Provider>
  );
}
