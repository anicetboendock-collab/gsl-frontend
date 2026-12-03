"use client";

import { useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, FileSignature } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formatDateTime, useNdaStatus } from "@/lib/technologies";
import { useSession } from "@/hooks/use-session";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HelpText, Input, Label } from "@/components/ui/form-fields";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { HOLDER_BASE, PageHeading } from "@/components/technologies/shared";
import { FormError, LoadError } from "@/components/admin-programme/kit";

/**
 * Accord de confidentialite du Guichet international : lecture de la version en vigueur, puis
 * signature electronique simple (nom saisi + case d'acceptation). Signe avant tout echange detaille.
 */
export function NdaPage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const { user } = useSession();
  const { data: status, isLoading, isError, error, refetch } = useNdaStatus();
  const [signatureName, setSignatureName] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [signing, setSigning] = useState(false);
  const [open, setOpen] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const name = signatureName ?? user?.fullName ?? "";

  async function sign(event: React.FormEvent) {
    event.preventDefault();
    if (!status || !agreed || name.trim().length < 2) return;
    setSigning(true);
    setFailure(null);
    try {
      await apiClient.post("/detenteur/accord-confidentialite/accepter", {
        version: status.current.version,
        signatureName: name.trim(),
        accept: true,
      });
      push({ title: "Accord signé", description: "Vous pouvez maintenant présenter votre technologie.", variant: "success" });
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["detenteur"] });
    } catch (error) {
      setFailure(errorMessage(error));
      push({ title: "Signature impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setSigning(false);
    }
  }

  return (
    <div className="mx-auto min-w-0 max-w-3xl space-y-6">
      <PageHeading
        title="Accord de confidentialité"
        description="Les informations techniques que vous nous confiez sont protégées par un accord de confidentialité, signé avant tout échange détaillé."
      />

      {isError && !status ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : isLoading || !status ? (
        <Skeleton className="h-96 w-full" />
      ) : (
        <>
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <CardTitle className="break-words text-base">{status.current.title}</CardTitle>
                  <CardDescription>Version {status.current.version}</CardDescription>
                </div>
                {status.accepted ? <Badge tone="success">Signé</Badge> : <Badge tone="warning">À signer</Badge>}
              </div>
            </CardHeader>
            <CardContent>
              <div
                className="max-h-[28rem] overflow-y-auto whitespace-pre-wrap break-words rounded-xl border border-border bg-surface-muted/50 p-4 text-sm leading-relaxed text-foreground"
                tabIndex={0}
                aria-label="Texte de l'accord de confidentialité"
                data-testid="nda-text"
              >
                {status.current.body}
              </div>
            </CardContent>
          </Card>

          {status.accepted && status.acceptance ? (
            <Card data-testid="nda-accepted">
              <CardContent className="flex flex-col gap-3 p-6 sm:flex-row sm:items-center sm:justify-between">
                <p className="flex items-start gap-2 text-sm text-foreground">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" />
                  <span>
                    Signé par {status.acceptance.signatureName} le {formatDateTime(status.acceptance.acceptedAt)}.
                  </span>
                </p>
                <Link href={`${HOLDER_BASE}/technologie`}>
                  <Button variant="outline">
                    Présenter ma technologie <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <FileSignature className="h-4 w-4 text-primary" />
                  Signature
                </CardTitle>
                <CardDescription>Lisez le texte ci-dessus, puis signez au nom de votre organisation.</CardDescription>
              </CardHeader>
              <CardContent>
                <Button type="button" onClick={() => setOpen(true)}>
                  Signer l&apos;accord
                </Button>
                <Modal
                  open={open}
                  onClose={() => setOpen(false)}
                  locked={signing}
                  title="Signature de l'accord de confidentialité"
                  description={`${status.current.title}, version ${status.current.version}`}
                  icon={<FileSignature />}
                  footer={
                    <>
                      <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={signing}>
                        Annuler
                      </Button>
                      <Button type="submit" form="nda-sign-form" loading={signing} disabled={!agreed || name.trim().length < 2}>
                        Confirmer la signature
                      </Button>
                    </>
                  }
                >
                  <form id="nda-sign-form" onSubmit={sign} className="space-y-5" noValidate>
                    <div>
                      <Label htmlFor="signatureName">Nom complet du signataire</Label>
                      <Input id="signatureName" autoComplete="name" value={name} onChange={(e) => setSignatureName(e.target.value)} />
                      <HelpText>La saisie de votre nom vaut signature ; la date et l&apos;heure sont enregistrées.</HelpText>
                    </div>
                    <label className="flex items-start gap-2 text-sm text-foreground" htmlFor="ndaAccept">
                      <input
                        id="ndaAccept"
                        type="checkbox"
                        className="mt-1 h-4 w-4 shrink-0 accent-primary"
                        checked={agreed}
                        onChange={(e) => setAgreed(e.target.checked)}
                      />
                      <span>J&apos;ai lu l&apos;accord de confidentialité et je l&apos;accepte au nom de mon organisation.</span>
                    </label>
                    <FormError message={failure} />
                  </form>
                </Modal>
              </CardContent>
            </Card>
          )}

          {status.history.length > 1 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Versions signées</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-1.5 text-sm text-foreground">
                  {status.history.map((a) => (
                    <li key={a.id}>
                      Version {a.version} : {a.signatureName}, le {formatDateTime(a.acceptedAt)}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
