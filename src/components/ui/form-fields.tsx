import {
  forwardRef,
  type InputHTMLAttributes,
  type LabelHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { AlertCircle } from "lucide-react";
import { cn } from "@/lib/cn";

/**
 * Form fields.
 *
 * Three ergonomics choices:
 * - 16px text on phones (`text-base sm:text-sm`): below that, iOS zooms on focus.
 * - 44px minimum height on touch screens, same floor as the Button sizes.
 * - Red border as soon as the field has `aria-invalid="true"`, with no extra class.
 *
 * Link a message to its field:
 * `<FieldError id="x-error" … />` + `aria-describedby="x-error"` on the field.
 */
const FIELD =
  "focus-ring w-full rounded-lg border border-border bg-surface px-3 text-base text-foreground sm:text-sm [@media(pointer:coarse)]:min-h-11 aria-[invalid=true]:border-danger aria-[invalid=true]:focus-visible:ring-danger disabled:cursor-not-allowed disabled:opacity-50";

export function Label({ className, ...props }: LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn("mb-1.5 block text-sm font-medium text-foreground", className)}
      {...props}
    />
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(FIELD, "h-10 placeholder:text-muted-foreground", className)}
      {...props}
    />
  ),
);
Input.displayName = "Input";

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(FIELD, "min-h-[100px] py-2 placeholder:text-muted-foreground", className)}
      {...props}
    />
  ),
);
Textarea.displayName = "Textarea";

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, children, ...props }, ref) => (
    <select ref={ref} className={cn(FIELD, "h-10", className)} {...props}>
      {children}
    </select>
  ),
);
Select.displayName = "Select";

export function FieldError({ message, id }: { message?: string; id?: string }) {
  if (!message) return null;

  return (
    <p id={id} role="alert" className="mt-1 flex items-start gap-1 text-sm text-danger">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <span>
        <span className="sr-only">Erreur : </span>
        {message}
      </span>
    </p>
  );
}

export function HelpText({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <p id={id} className="mt-1 text-xs text-muted-foreground">
      {children}
    </p>
  );
}