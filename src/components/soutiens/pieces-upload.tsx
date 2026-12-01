"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, FileUp, Upload } from "lucide-react";
import { ApiClientError, apiClient, errorMessage } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { FormLauncher } from "@/components/public-forms/form-launcher";
import { Skeleton } from "@/components/ui/misc";

interface PiecesStatus {
  reference: string;
  fiche: string;
  categories: { code: string; label: string }[];
  uploaded: { category: string; originalName: string; createdAt: string }[];
  remaining: number;
  expiresAt: string;
}

const MAX_BYTES = 50 * 1024 * 1024;
const ACCEPT = ".pdf,.jpg,.jpeg,.png,.doc,.docx,.odt";

/** Bouton + modale de depot ; `defaultOpen` ouvre la modale d'emblee sur la page du lien recu par courriel. */
export function PiecesUpload({ defaultOpen = false }: { defaultOpen?: boolean }) {
  const token = useSearchParams().get("jeton") ?? "";
  return (
    <FormLauncher defaultOpen={defaultOpen} label="Joindre mes documents" icon={FileUp} testId="pieces-open">
      {(onClose) => <PiecesModal token={token} onClose={onClose} />}
    </FormLauncher>
  );
}

/**
 * Depot des pieces par lien signe (aucun compte) : une piece a la fois (aucune analyse antivirus n'est garantie par le front : mention « non analysé »).
 * Pas d'etapes : chaque fichier part des son choix ; la liste des pieces recues se met a jour dans la modale.
 */
function PiecesModal({ token, onClose }: { token: string; onClose: () => void }) {
  const [status, setStatus] = useState<PiecesStatus | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiClient.get<PiecesStatus>(`/formulaires/pieces?jeton=${encodeURIComponent(token)}`);
      setStatus(res.data ?? null);
    } catch (error) {
      setFailure(error instanceof ApiClientError && error.status === 404 ? "Ce lien est invalide, expiré ou a été remplacé par un lien plus récent." : errorMessage(error));
    }
  }, [token]);

  useEffect(() => {
    if (token) void load();
    else setFailure("Ce lien est incomplet : ouvrez le lien reçu par courriel.");
  }, [token, load]);

  async function send(category: string, file: File | undefined) {
    setMessage(null);
    if (!file) return;
    if (file.size > MAX_BYTES) {
      setMessage("Le fichier dépasse 50 Mo.");
      return;
    }
    const form = new FormData();
    form.append("jeton", token);
    form.append("categorie", category);
    form.append("file", file);
    setBusy(category);
    try {
      const res = await apiClient.upload<PiecesStatus>("/formulaires/pieces", form);
      setStatus(res.data ?? null);
      setMessage(`« ${file.name} » a bien été transmis.`);
    } catch (error) {
      setMessage(errorMessage(error, "Le dépôt a échoué ; réessayez."));
    } finally {
      setBusy(null);
    }
  }

  const footer = <Button type="button" onClick={onClose} disabled={busy !== null}>Fermer</Button>;

  return (
    <Modal
      open
      onClose={onClose}
      title="Joindre les documents de votre dossier"
      description="Les fichiers sont transmis à GCL. Ils ne sont pas analysés par un antivirus à ce stade : ils portent la mention « non analysé »."
      size="lg"
      locked={busy !== null}
      footer={footer}
    >
      {failure ? (
        <p role="alert" className="text-sm text-danger">
          {failure}
        </p>
      ) : !status ? (
        <Skeleton className="h-40" />
      ) : (
        <div className="space-y-6" data-testid="pieces-upload">
          <p className="text-sm text-muted-foreground">
            Dossier <span className="font-mono font-semibold text-foreground">{status.reference}</span> ({status.fiche}).
          </p>
          {message && (
            <p role="status" className="rounded-lg border border-border bg-surface-muted/60 p-3 text-sm text-foreground">
              {message}
            </p>
          )}
          <ul className="space-y-4">
            {status.categories.map((category) => {
              const done = status.uploaded.filter((u) => u.category === category.code);
              const inputId = `piece-${category.code}`;
              return (
                <li key={category.code} className="rounded-xl border border-border p-4">
                  <p className="text-sm font-medium text-foreground">{category.label}</p>
                  {done.map((u) => (
                    <p key={`${u.originalName}-${u.createdAt}`} className="mt-1 flex items-center gap-2 text-xs text-success">
                      <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden /> <span className="break-all">{u.originalName}</span>
                    </p>
                  ))}
                  <div className="mt-3">
                    <label htmlFor={inputId} className="sr-only">
                      Choisir un fichier : {category.label}
                    </label>
                    <input
                      id={inputId}
                      type="file"
                      accept={ACCEPT}
                      disabled={busy !== null || status.remaining === 0}
                      className="block w-full min-w-0 text-sm file:mr-3 file:rounded-md file:border file:border-border file:bg-surface file:px-3 file:py-2"
                      onChange={(e) => {
                        void send(category.code, e.target.files?.[0]);
                        e.target.value = "";
                      }}
                    />
                    {busy === category.code && (
                      <Button type="button" variant="ghost" size="sm" loading className="mt-2">
                        <Upload className="h-4 w-4" aria-hidden /> Envoi en cours…
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-muted-foreground">
            PDF, image ou document bureautique, 50 Mo au plus par fichier ; {status.remaining} dépôt(s) encore possible(s). Lien valable
            jusqu&apos;au {new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Africa/Kinshasa" }).format(new Date(status.expiresAt))}.
          </p>
        </div>
      )}
    </Modal>
  );
}
