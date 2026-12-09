import { forwardRef, type ButtonHTMLAttributes } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "outline" | "ghost" | "danger" | "accent";
type Size = "sm" | "md" | "lg" | "icon";

const VARIANT_CLASSES: Record<Variant, string> = {
  primary: "bg-primary text-primary-foreground hover:bg-[var(--dash-primary-hover)]",
  secondary: "bg-surface-muted text-foreground hover:bg-muted",
  outline: "border border-border bg-surface text-foreground hover:bg-surface-muted",
  ghost: "bg-transparent hover:bg-surface-muted",
  danger: "bg-danger text-danger-foreground hover:bg-danger/90",
  accent: "bg-accent text-accent-foreground hover:bg-accent-300",
};

// Sur écran tactile (pointeur grossier), toutes les tailles passent à 44 px minimum.
const COARSE = "[@media(pointer:coarse)]:min-h-11";
const SIZE_CLASSES: Record<Size, string> = {
  sm: `h-8 px-3 text-sm gap-1.5 ${COARSE}`,
  md: `h-10 px-4 text-sm gap-2 ${COARSE}`,
  lg: "h-12 px-6 text-base gap-2",
  icon: `h-10 w-10 ${COARSE} [@media(pointer:coarse)]:min-w-11`,
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", loading, disabled, children, ...props }, ref) => {
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        className={cn(
          "focus-ring inline-flex items-center justify-center rounded-lg font-medium transition-colors duration-150 disabled:pointer-events-none disabled:opacity-50",
          VARIANT_CLASSES[variant],
          SIZE_CLASSES[size],
          className,
        )}
        {...props}
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
        {children}
      </button>
    );
  },
);
Button.displayName = "Button";