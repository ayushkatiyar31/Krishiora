import type { ComponentProps, ReactNode } from "react";
import {
  CircleCheck,
  Info,
  TriangleAlert,
  CircleAlert,
  LoaderCircle,
  WifiOff,
  Inbox,
  RotateCcw,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./button";

type Content = { children: ReactNode };
export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div {...props} className={cn("panel min-w-0", className)} />;
}
export function InformationCard({
  title,
  children,
  icon: Icon = Info,
}: Content & { title: string; icon?: LucideIcon }) {
  return (
    <Card>
      <Icon aria-hidden className="mb-3 text-primary" />
      <h3 className="card-title">{title}</h3>
      <div className="secondary-copy">{children}</div>
    </Card>
  );
}
export function StatisticCard({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <Card>
      <dl>
        <dt className="secondary-copy">{label}</dt>
        <dd className="section-title text-primary">{value}</dd>
      </dl>
    </Card>
  );
}
export function Badge({ children }: Content) {
  return (
    <span className="inline-flex max-w-full items-center gap-2 rounded-full bg-muted px-3 py-1 text-sm font-semibold">
      {children}
    </span>
  );
}
export function Avatar({ name }: { name: string }) {
  const initials = Array.from(new Intl.Segmenter().segment(name.trim()))
    .slice(0, 2)
    .map((s) => s.segment)
    .join("");
  return (
    <span
      role="img"
      aria-label={name}
      className="inline-grid min-h-12 min-w-12 place-items-center rounded-full bg-secondary px-2 font-semibold text-primary"
    >
      {initials}
    </span>
  );
}
export function Separator() {
  return <hr className="border-border" />;
}

const tones = {
  info: [Info, "text-primary"],
  success: [CircleCheck, "text-primary"],
  warning: [TriangleAlert, "text-warning"],
  error: [CircleAlert, "text-destructive"],
  offline: [WifiOff, "text-foreground"],
} as const;
type Tone = keyof typeof tones;
export function StatusBadge({ tone, children }: Content & { tone: Tone }) {
  const [Icon, color] = tones[tone];
  return (
    <Badge>
      <Icon aria-hidden className={cn("size-5 shrink-0", color)} />
      {children}
    </Badge>
  );
}
export function Alert({ tone = "info", children }: Content & { tone?: Tone }) {
  const [Icon, color] = tones[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className="flex items-start gap-3 rounded-control border border-border bg-card p-4"
    >
      <Icon aria-hidden className={cn("shrink-0", color)} />
      <div>{children}</div>
    </div>
  );
}
export function OfflineWarning({ children }: Content) {
  return <Alert tone="offline">{children}</Alert>;
}
export function Spinner({ label }: { label: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2">
      <LoaderCircle aria-hidden className="motion-safe:animate-spin" />
      {label}
    </span>
  );
}
export function Skeleton({ label }: { label: string }) {
  return (
    <div role="status" className="grid gap-2">
      <span className="caption">{label}</span>
      <div
        aria-hidden
        className="h-5 rounded-control bg-border motion-safe:animate-pulse"
      />
      <div
        aria-hidden
        className="h-5 w-2/3 rounded-control bg-border motion-safe:animate-pulse"
      />
    </div>
  );
}
export function EmptyState({ children }: Content) {
  return (
    <Card className="text-center">
      <Inbox aria-hidden className="mx-auto mb-3 text-primary" />
      {children}
    </Card>
  );
}
export function ErrorState({
  children,
  retry,
}: Content & { retry?: { label: string; onClick: () => void } }) {
  return (
    <Card className="grid justify-items-center gap-3 text-center">
      <CircleAlert aria-hidden className="text-destructive" />
      <div role="alert">{children}</div>
      {retry && (
        <Button variant="outline" onClick={retry.onClick}>
          <RotateCcw aria-hidden />
          {retry.label}
        </Button>
      )}
    </Card>
  );
}
