"use client";

import Link from "next/link";
import type { InputHTMLAttributes } from "react";
import { FieldError } from "@/components/ui/form-fields";

/**
 * Case non pre-cochee « J'accepte les Conditions d'utilisation et la Politique de confidentialite »
 * (dossier des contenus v1.8, mode d'emploi §4 et note p. 62), commune a tous les formulaires
 * d'inscription. L'API refuse toute inscription sans `acceptTerms: true` et journalise le
 * consentement avec la version des textes.
 */
export const TERMS_CONSENT_ID = "acceptTerms";

export function TermsConsent({
  error,
  id = TERMS_CONSENT_ID,
  ...inputProps
}: { error?: string; id?: string } & Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "id">) {
  return (
    <div>
      <label className="flex items-start gap-2 text-sm text-foreground" htmlFor={id}>
        <input
          id={id}
          type="checkbox"
          className="mt-1 h-4 w-4 shrink-0 accent-primary"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          {...inputProps}
        />
        <span>
          J&apos;accepte les{" "}
          <Link href="/conditions-utilisation" target="_blank" className="font-medium text-primary hover:underline">
            Conditions d&apos;utilisation
          </Link>{" "}
          et la{" "}
          <Link href="/confidentialite" target="_blank" className="font-medium text-primary hover:underline">
            Politique de confidentialité
          </Link>
        </span>
      </label>
      <div id={`${id}-error`}>
        <FieldError message={error} />
      </div>
    </div>
  );
}
