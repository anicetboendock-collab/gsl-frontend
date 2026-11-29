"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Saisie d'une empreinte a verifier (64 caracteres hexadecimaux, espaces toleres au collage). */
export function FingerprintForm({ initial = "" }: { initial?: string }) {
  const router = useRouter();
  const [value, setValue] = useState(initial);
  const clean = value.replace(/\s/g, "").toLowerCase();
  const valid = /^[0-9a-f]{64}$/.test(clean);
  return (
    <form
      className="flex flex-col gap-3 sm:flex-row"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) router.push(`/tco/verification/${clean}`);
      }}
    >
      <label htmlFor="tco-fingerprint-input" className="sr-only">
        Empreinte SHA-256
      </label>
      <input
        id="tco-fingerprint-input"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Collez l'empreinte SHA-256 (64 caractères)"
        spellCheck={false}
        autoComplete="off"
        className="focus-ring h-11 w-full min-w-0 rounded-lg border border-border bg-surface px-3 font-mono text-sm"
      />
      <Button type="submit" size="lg" disabled={!valid} className="shrink-0">
        <Search className="h-4 w-4" aria-hidden />
        Vérifier
      </Button>
    </form>
  );
}
