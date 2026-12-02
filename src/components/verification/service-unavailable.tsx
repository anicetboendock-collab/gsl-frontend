import { cn } from "@/lib/cn";

/** État honnête d'une page publique dont les données ne peuvent pas être lues (API injoignable ou en erreur). */
export function ServiceUnavailable({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div role="status" className={cn("max-w-3xl rounded-lg border border-border bg-warning/5 p-6", className)} data-testid="service-indisponible">
      <p className="font-display text-lg font-semibold text-foreground">{children}</p>
      <p className="mt-1 text-sm text-muted-foreground">Réessayez dans quelques instants.</p>
    </div>
  );
}
