"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FieldError, HelpText, Input, Label } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { cleanFingerprint, validateFingerprint } from "@/lib/tco-forms";

const FORM_ID = "tco-fingerprint-form";

/** Bouton ouvrant la saisie d'une empreinte à vérifier ; le résultat s'affiche sur `/tco/verification/<empreinte>`. */
export function FingerprintForm({ initial = "" }: { initial?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | undefined>();

  function submit() {
    const problem = validateFingerprint(value);
    setError(problem);
    if (problem) return;
    setOpen(false);
    router.push(`/tco/verification/${cleanFingerprint(value)}`);
  }

  return (
    <>
      <Button type="button" size="lg" onClick={() => setOpen(true)}>
        <Search className="h-4 w-4" aria-hidden />
        Vérifier une empreinte
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Vérifier une empreinte"
        description="L'empreinte figure sur le rapport PDF, à côté du QR code."
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" form={FORM_ID}>
              Vérifier
            </Button>
          </>
        }
      >
        <form
          id={FORM_ID}
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <Label htmlFor="tco-fingerprint-input">Empreinte SHA-256</Label>
          <Input
            id="tco-fingerprint-input"
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setError(undefined);
            }}
            placeholder="Collez les 64 caractères"
            spellCheck={false}
            autoComplete="off"
            className="font-mono"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "tco-fingerprint-error" : undefined}
          />
          <FieldError id="tco-fingerprint-error" message={error} />
          <HelpText>{cleanFingerprint(value).length} caractère(s) sur 64 ; les espaces sont ignorés.</HelpText>
        </form>
      </Modal>
    </>
  );
}
