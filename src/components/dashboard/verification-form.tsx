"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isReferenceNumber, normalizeReference, verificationHref } from "@/lib/reference-documents";

/** Numero d'attestation LSO (GCL-LSO-AAAA-NNNNN) : page /lso/verifier/<numero>. */
const LSO_NUMBER = /^GCL-LSO-\d{4}-\d{5}$/;
/** Identifiant d'un exemplaire de classeur (specification GCL-CLS-2026-01-DEV) : page /verifier/classeur/<identifiant>. */
const CLASSEUR_ID = /^GCL-CLS-[A-Z0-9][A-Z0-9-]{1,40}-(\d{6}|MODELE)$/;

/**
 * Saisie du code de verification d'une attestation (XXXX-XXXX-XXXX ; tirets, espaces et minuscules toleres), d'un numero
 * d'attestation LSO, de l'identifiant d'un exemplaire de classeur ou du numero d'un document de reference.
 */
export function VerificationForm({ initial = "" }: { initial?: string }) {
  const router = useRouter();
  const [value, setValue] = useState(initial);
  const upper = value.trim().toUpperCase();
  const lso = LSO_NUMBER.test(upper);
  const classeur = CLASSEUR_ID.test(upper);
  const compact = value.replace(/[\s-]/g, "").toUpperCase();
  const valid = /^[A-Z0-9]{12}$/.test(compact);
  const code = valid ? `${compact.slice(0, 4)}-${compact.slice(4, 8)}-${compact.slice(8)}` : "";
  // Numero d'un document de reference (GCL-NT-2026-01, GCL-MAN-2026-01) : page /verification.
  const reference = !lso && !classeur && isReferenceNumber(value);
  return (
    <form
      className="flex flex-col gap-3 sm:flex-row"
      onSubmit={(e) => {
        e.preventDefault();
        if (lso) router.push(`/lso/verifier/${encodeURIComponent(upper)}`);
        else if (classeur) router.push(`/verifier/classeur/${encodeURIComponent(upper)}`);
        else if (reference) router.push(verificationHref(normalizeReference(value)));
        else if (valid) router.push(`/verifier/${code}`);
      }}
    >
      <label htmlFor="verification-code" className="sr-only">
        Code de vérification
      </label>
      <input
        id="verification-code"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Code (ABCD-EFGH-JKLM) ou numéro (GCL-LSO-2028-00001)"
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="characters"
        className="focus-ring h-11 w-full min-w-0 rounded-lg border border-border bg-surface px-3 font-mono text-sm uppercase"
      />
      <Button type="submit" size="lg" disabled={!valid && !reference && !lso && !classeur} className="shrink-0">
        <Search className="h-4 w-4" aria-hidden />
        Vérifier
      </Button>
    </form>
  );
}
