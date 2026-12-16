import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

// Adapted shadcn/ui button. Keep native button semantics for disabled and busy states.
export const buttonVariants = cva(
  "action-control inline-flex min-h-11 min-w-11 max-w-full items-center justify-center gap-2 rounded-control font-semibold leading-relaxed disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:border-transparent [&_svg]:size-5 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary:
          "bg-primary text-primary-foreground enabled:hover:bg-hover enabled:active:bg-active",
        secondary:
          "bg-secondary text-secondary-foreground enabled:hover:bg-tint enabled:active:bg-pressed",
        outline:
          "border border-primary text-primary bg-card enabled:hover:bg-secondary enabled:active:bg-pressed",
        ghost:
          "text-primary enabled:hover:bg-secondary enabled:active:bg-pressed",
        destructive:
          "bg-destructive text-card enabled:hover:bg-destructive-hover enabled:active:bg-active",
      },
      size: {
        sm: "px-3 py-2 text-sm",
        md: "px-4 py-2 text-base",
        lg: "px-6 py-3 text-lg",
        icon: "p-2",
      },
      mobileFull: { true: "w-full sm:w-auto" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

type Props = ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { loading?: boolean };
export function Button({
  variant,
  size,
  mobileFull,
  loading,
  disabled,
  className,
  children,
  type = "button",
  ...props
}: Props) {
  return (
    <button
      {...props}
      type={type}
      data-slot="button"
      disabled={loading || disabled}
      aria-busy={loading || undefined}
      className={cn(buttonVariants({ variant, size, mobileFull }), className)}
    >
      {loading && (
        <LoaderCircle aria-hidden className="motion-safe:animate-spin" />
      )}
      {children}
    </button>
  );
}
export function IconButton({
  label,
  ...props
}: Omit<Props, "size"> & { label: string }) {
  return <Button {...props} size="icon" aria-label={label} />;
}
