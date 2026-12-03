"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "framer-motion";
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from "lucide-react";

type ToastVariant = "success" | "error" | "warning" | "info";

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  push: (toast: Omit<ToastItem, "id">) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

/**
 * Only the icon carries the color. The background stays opaque and the text
 * stays in the text color, so it remains readable over any content.
 */
const VARIANT_STYLES: Record<ToastVariant, { icon: typeof Info; iconClass: string }> = {
  success: { icon: CheckCircle2, iconClass: "text-success" },
  error: { icon: XCircle, iconClass: "text-danger" },
  warning: { icon: AlertTriangle, iconClass: "text-warning" },
  info: { icon: Info, iconClass: "text-primary" },
};

/** Errors and warnings stay longer because they require an action. */
const DURATION_MS: Record<ToastVariant, number> = {
  success: 5000,
  info: 5000,
  warning: 9000,
  error: 9000,
};

function ToastCard({ toast, onDismiss }: { toast: ToastItem; onDismiss: (id: string) => void }) {
  const [paused, setPaused] = useState(false);
  const reduceMotion = useReducedMotion();
  const { icon: Icon, iconClass } = VARIANT_STYLES[toast.variant];

  const role = toast.variant === "error" || toast.variant === "warning" ? "alert" : "status";

  // The timer stops on hover and on keyboard focus.
  // WCAG 2.2.1: the reading time belongs to the user.
  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => onDismiss(toast.id), DURATION_MS[toast.variant]);
    return () => clearTimeout(timer);
  }, [paused, toast.id, toast.variant, onDismiss]);

  return (
    <motion.div
      initial={{ opacity: 0, y: reduceMotion ? 0 : -12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: reduceMotion ? 0 : -8 }}
      transition={{ duration: 0.2, ease: "easeOut" }}
      role={role}
      aria-atomic="true"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-lg border border-border bg-surface p-4 shadow-md"
    >
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${iconClass}`} aria-hidden />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-medium text-foreground">{toast.title}</p>
        {toast.description && <p className="mt-0.5 text-muted-foreground">{toast.description}</p>}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        className="focus-ring -m-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
        aria-label="Fermer la notification"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </motion.div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const counter = useRef(0);

  // A counter is used instead of crypto.randomUUID because the latter does not
  // exist outside a secure context (HTTP).
  const push = useCallback((toast: Omit<ToastItem, "id">) => {
    counter.current += 1;
    const id = `toast-${counter.current}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
  }, []);

  const dismiss = useCallback(
    (id: string) => setToasts((prev) => prev.filter((t) => t.id !== id)),
    [],
  );

  return (
    <ToastContext.Provider value={{ push }}>
      {children}

      {/* Landmark only. Each toast announces itself: `role="alert"` for errors and
          warnings, `role="status"` otherwise. A live region here as well would
          announce every toast a second time. */}
      <div
        role="region"
        aria-label="Notifications"
        className="pointer-events-none fixed inset-x-0 top-4 z-[100] flex max-h-[100dvh] flex-col items-center gap-2 overflow-y-auto px-4 sm:left-auto sm:right-4 sm:items-end"
      >
        {/* Reduced motion: framer-motion follows the system preference. */}
        <MotionConfig reducedMotion="user">
          <AnimatePresence initial={false}>
            {toasts.map((toast) => (
              <ToastCard key={toast.id} toast={toast} onDismiss={dismiss} />
            ))}
          </AnimatePresence>
        </MotionConfig>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>.");
  return ctx;
}