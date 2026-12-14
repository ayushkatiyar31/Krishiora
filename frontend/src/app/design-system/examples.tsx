"use client";

import { useState } from "react";
import { Plus, ChevronDown } from "lucide-react";
import { messages } from "@/config/messages";
import { Button, IconButton } from "@/components/ui/button";
import {
  Tooltip,
  Dialog,
  ConfirmationDialog,
  MobileSheet,
  DropdownMenu,
  Toast,
} from "@/components/ui/interactive";
import { ErrorState, Alert } from "@/components/ui/display";
import { TextInput } from "@/components/ui/forms";

const {
  en: { ui: t },
  hi: { ui: h },
} = messages;

export function ButtonExamples() {
  const [count, setCount] = useState(0);
  const increment = () => setCount((value) => value + 1);
  return (
    <div className="grid gap-4">
      <div className="cluster">
        {(
          ["primary", "secondary", "outline", "ghost", "destructive"] as const
        ).map((variant, i) => (
          <Button key={variant} variant={variant} onClick={increment}>
            {t.buttons[i]}
          </Button>
        ))}
      </div>
      <div className="cluster">
        {(["sm", "md", "lg"] as const).map((size, i) => (
          <Button key={size} size={size} onClick={increment} lang="hi">
            {h.sizes[i]}
          </Button>
        ))}
        <Tooltip
          text={t.tip}
          lang="en"
          trigger={
            <IconButton label={t.plus} onClick={increment}>
              <Plus aria-hidden />
            </IconButton>
          }
        />
        <Button loading>{t.busy}</Button>
        <Button disabled>{t.disabled}</Button>
        <Button mobileFull onClick={increment}>
          {t.full}
        </Button>
      </div>
      <output>
        {t.count} · {count}
      </output>
    </div>
  );
}
export function NameExample() {
  const [value, setValue] = useState("");
  return (
    <TextInput
      label={h.name}
      placeholder={h.hint}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      required
      error={value.trim() ? undefined : h.required}
    />
  );
}
export function RetryExample() {
  const [done, setDone] = useState(false);
  return done ? (
    <Alert tone="success">{h.success}</Alert>
  ) : (
    <ErrorState retry={{ label: h.retry, onClick: () => setDone(true) }}>
      {h.error}
    </ErrorState>
  );
}
export function OverlayExamples() {
  const [count, setCount] = useState(1);
  const popup = {
    title: t.example,
    description: t.intro,
    closeLabel: t.close,
    lang: "en",
  };
  return (
    <div className="cluster">
      <Dialog {...popup} trigger={<Button>{t.dialog}</Button>} />
      <MobileSheet
        {...popup}
        trigger={<Button variant="outline">{t.sheet}</Button>}
      />
      <DropdownMenu
        lang="en"
        trigger={
          <Button variant="secondary">
            {t.menu}
            <ChevronDown aria-hidden />
          </Button>
        }
        items={[
          { label: t.plus, onSelect: () => setCount((n) => n + 1) },
          { label: t.reset, onSelect: () => setCount(0) },
        ]}
      />
      <ConfirmationDialog
        {...popup}
        title={t.question}
        trigger={<Button variant="destructive">{t.confirm}</Button>}
        closeLabel={t.cancel}
        confirmLabel={t.reset}
        onConfirm={() => setCount(0)}
      />
      <output>
        {t.count} · {count}
      </output>
    </div>
  );
}
export function ToastExample() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>{t.toast}</Button>
      <Toast
        lang="en"
        label={t.notification}
        closeLabel={t.close}
        open={open}
        onOpenChange={setOpen}
      >
        {t.saved}
      </Toast>
    </>
  );
}
