import { messages } from "@/config/messages";
import { cn } from "@/lib/utils";

export function BrandWordmark({
  locale = "en",
  className,
}: {
  locale?: keyof typeof messages;
  className?: string;
}) {
  return (
    <span
      lang={locale}
      className={cn("text-2xl font-bold text-primary", className)}
    >
      {messages[locale].brand.name}
    </span>
  );
}

export function KrishioraLogo({
  compact = false,
  className,
  locale,
}: {
  compact?: boolean;
  className?: string;
  locale?: keyof typeof messages;
}) {
  const mark = (
    <svg
      aria-hidden="true"
      viewBox="0 0 96 88"
      className={cn("w-12 shrink-0", className)}
    >
      <path fill="var(--color-leaf)" d="M49 45Q43 7 89 4Q90 44 49 45" />
      <path fill="var(--color-primary)" d="M44 49Q9 51 6 17Q44 15 44 49" />
      <path
        fill="none"
        stroke="var(--color-primary)"
        strokeWidth="5"
        strokeLinecap="round"
        d="M48 64Q45 37 71 21M48 58L28 38M7 57Q49 56 66 78M18 70Q36 68 47 83M54 61Q71 53 89 54M68 68L81 65"
      />
    </svg>
  );
  return compact ? (
    mark
  ) : (
    <span className="inline-flex items-center gap-2">
      {mark}
      <BrandWordmark locale={locale} />
    </span>
  );
}
