"use client";

import type { InputHTMLAttributes } from "react";
import { FieldError } from "@/components/ui/form-fields";

/**
 * Case non pré-cochée « Politique anticorruption et Politique de tolérance zéro » (dossier v7.5, p. 162),
 * commune aux formulaires d'inscription : l'acceptation est horodatée par l'API (`acceptPolicies`).
 */
export const POLICIES_CONSENT_ID = "acceptPolicies";
export const ANTICORRUPTION_POLICY_HREF = "/telechargements/Politique_Anticorruption_GCL-POL-COR-2026-05.pdf";
export const ZERO_TOLERANCE_POLICY_HREF = "/telechargements/Politique_Tolerance_Zero_Harcelement_GCL-POL-ETH-2026-02.pdf";

export function PoliciesConsent({
  error,
  id = POLICIES_CONSENT_ID,
  ...inputProps
}: { error?: string; id?: string } & Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "id">) {
  return (
    <div>
      <label className="flex items-start gap-2 text-sm text-foreground" htmlFor={id}>
        <input id={id} type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-primary" aria-invalid={error ? true : undefined} {...inputProps} />
        <span>
          J&apos;ai 18 ans révolus, j&apos;accepte la{" "}
          <a href={ANTICORRUPTION_POLICY_HREF} target="_blank" rel="noreferrer" className="font-medium text-primary hover:underline">
            Politique anticorruption (GCL-POL-COR-2026-05)
          </a>{" "}
          et la{" "}
          <a href={ZERO_TOLERANCE_POLICY_HREF} target="_blank" rel="noreferrer" className="font-medium text-primary hover:underline">
            Politique de tolérance zéro (GCL-POL-ETH-2026-02)
          </a>{" "}
          et je signe en ligne l&apos;acte d&apos;engagement individuel
        </span>
      </label>
      <FieldError message={error} />
    </div>
  );
}
