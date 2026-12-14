import type { ReactNode } from "react";
import {
  Mic,
  MicOff,
  AudioLines,
  LoaderCircle,
  CircleAlert,
  type LucideIcon,
} from "lucide-react";
import { KrishioraLogo } from "./brand";
import { InformationCard } from "./ui/display";
import { Button } from "./ui/button";
import { locales, type Locale } from "@/i18n/locales";
export { LanguageSwitcher } from "./language-switcher";

export function PageContainer({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:px-10">
      {children}
    </div>
  );
}
export function SectionHeading({ children }: { children: ReactNode }) {
  return <h2 className="section-title">{children}</h2>;
}
export function FeatureCard({
  title,
  children,
  icon,
}: {
  title: string;
  children: ReactNode;
  icon: LucideIcon;
}) {
  return (
    <InformationCard icon={icon} title={title}>
      {children}
    </InformationCard>
  );
}

type Navigation = {
  label: string;
  items: readonly {
    href: string;
    label: string;
    icon: LucideIcon;
    active?: boolean;
  }[];
};
function NavigationLinks({
  items,
  label,
  mobile = false,
}: Navigation & { mobile?: boolean }) {
  return (
    <nav aria-label={label} className="cluster">
      {items.map(({ href, label, icon: Icon, active }) => (
        <a
          key={href}
          href={href}
          aria-current={active ? "location" : undefined}
          className={`min-h-12 max-w-full grow basis-auto gap-2 rounded-control px-2 py-2 text-center font-semibold hover:bg-muted aria-current:bg-secondary aria-current:text-primary aria-current:underline ${mobile ? "flex-col text-sm" : "text-base"}`}
        >
          <Icon aria-hidden size={20} className="shrink-0" />
          {label}
        </a>
      ))}
    </nav>
  );
}
export function ResponsiveHeader(props: Navigation) {
  return (
    <header className="cluster justify-between border-b border-border bg-card p-4">
      <KrishioraLogo />
      <NavigationLinks {...props} />
    </header>
  );
}
export function MobileBottomNavigation(props: Navigation) {
  return (
    <div className="border-t border-border bg-card px-2 pt-2 pb-[calc(.5rem+env(safe-area-inset-bottom))]">
      <NavigationLinks {...props} mobile />
    </div>
  );
}
export function LanguagePreview({
  label,
  value,
  labels,
}: {
  label: string;
  value: Locale;
  labels: Record<Locale, string>;
}) {
  return (
    <div role="group" aria-label={label} className="cluster">
      {locales.map((lang) => (
        <Button
          disabled
          key={lang}
          lang={lang}
          aria-pressed={lang === value}
          className="aria-pressed:border-2 aria-pressed:border-primary"
        >
          {labels[lang]}
        </Button>
      ))}
    </div>
  );
}
const voiceIcons = {
  idle: Mic,
  listening: AudioLines,
  processing: LoaderCircle,
  disabled: MicOff,
  error: CircleAlert,
};
export function VoiceActionButton({
  state,
  label,
  onClick,
}: {
  state: keyof typeof voiceIcons;
  label: string;
  onClick?: () => void;
}) {
  const Icon = voiceIcons[state];
  return (
    <Button
      disabled={!onClick || state === "disabled"}
      loading={state === "processing"}
      onClick={onClick}
      variant={state === "error" ? "destructive" : "secondary"}
    >
      {state !== "processing" && <Icon aria-hidden />}
      {label}
    </Button>
  );
}
