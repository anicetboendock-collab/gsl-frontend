"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Download, FilePlus2 } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formatDate, OFFICIAL_STATUS_TONE, type OfficialDocumentAdmin } from "@/lib/dashboard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FieldError, HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { useToast } from "@/components/ui/toast";
import { Modal } from "@/components/tco/dialog";
import { ReferenceRegister } from "@/components/verification/reference-register";
import { AnnexError, LoadError } from "@/components/admin-programme/kit";

interface KindInfo {
  kind: string;
  label: string;
  prefix: string;
  defaultValidityYears: number | null;
}

interface UserItem {
  id: string;
  email: string;
  fullName: string;
  roles: { role: string }[];
}

const EMPTY = { holderId: "", holderLabel: "", kind: "", title: "", object: "", holderName: "", validUntil: "" };

function plusYears(years: number): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() + years);
  return d.toISOString().slice(0, 10);
}

/** Documents officiels : emission par l'Incubateur, revocation motivee, consultation (permission `official-document:issue`). */
export default function AdminDocumentsOfficielsPage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState(EMPTY);
  const [userSearch, setUserSearch] = useState("");
  const [attachment, setAttachment] = useState<File | null>(null);
  const [issuing, setIssuing] = useState(false);
  const [issueOpen, setIssueOpen] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);
  const [filter, setFilter] = useState({ status: "", kind: "", search: "" });
  const [revoking, setRevoking] = useState<OfficialDocumentAdmin | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const kinds = useQuery({
    queryKey: ["admin", "documents-officiels", "types"],
    queryFn: async () => (await apiClient.get<KindInfo[]>("/admin/documents-officiels/types")).data ?? [],
  });
  const users = useQuery({
    queryKey: ["admin", "users", "search", userSearch],
    queryFn: async () => (await apiClient.get<UserItem[]>(`/admin/users?search=${encodeURIComponent(userSearch.trim())}`)).data ?? [],
    enabled: userSearch.trim().length >= 2 && !form.holderId,
  });
  const list = useQuery({
    queryKey: ["admin", "documents-officiels", filter],
    queryFn: async () => {
      const params = new URLSearchParams();
      Object.entries(filter).forEach(([k, v]) => v && params.set(k, v));
      return (await apiClient.get<OfficialDocumentAdmin[]>(`/admin/documents-officiels?${params}`)).data ?? [];
    },
  });

  // Titre et validite proposes a partir du type choisi (Attestation GCL : 2 ans).
  function chooseKind(kind: string) {
    const info = kinds.data?.find((k) => k.kind === kind);
    setForm((f) => ({
      ...f,
      kind,
      title: info?.label ?? f.title,
      validUntil: info?.defaultValidityYears ? plusYears(info.defaultValidityYears) : "",
    }));
  }

  async function issue() {
    setIssuing(true);
    try {
      let attachmentId: string | undefined;
      if (attachment) {
        const data = new FormData();
        data.append("file", attachment);
        data.append("confidentiality", "CONFIDENTIAL");
        attachmentId = (await apiClient.upload<{ id: string }>("/documents", data)).data!.id;
      }
      const res = await apiClient.post<OfficialDocumentAdmin>("/admin/documents-officiels", {
        holderId: form.holderId,
        kind: form.kind,
        title: form.title.trim(),
        object: form.object.trim(),
        holderName: form.holderName.trim(),
        validUntil: form.validUntil || null,
        ...(attachmentId ? { attachmentId } : {}),
      });
      push({ variant: "success", title: "Document délivré", description: `N° ${res.data!.number}. Le titulaire est prévenu.` });
      setForm(EMPTY);
      setUserSearch("");
      setAttachment(null);
      setIssueOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["admin", "documents-officiels"] });
    } catch (error) {
      push({ variant: "error", title: "Délivrance impossible", description: errorMessage(error) });
    } finally {
      setIssuing(false);
    }
  }

  async function revoke() {
    if (!revoking) return;
    setBusy(true);
    try {
      await apiClient.post(`/admin/documents-officiels/${revoking.id}/revocation`, { reason: reason.trim() });
      push({ variant: "success", title: "Document révoqué", description: "Il reste vérifiable, au statut « révoquée »." });
      setRevoking(null);
      setReason("");
      await queryClient.invalidateQueries({ queryKey: ["admin", "documents-officiels"] });
    } catch (error) {
      push({ variant: "error", title: "Révocation impossible", description: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  }

  const fail = (message: string | null) => {
    setStepError(message);
    return message === null;
  };
  const checkHolder = () => (form.holderId ? fail(null) : fail("Choisissez le titulaire dans la liste des résultats."));
  const checkDocument = () => {
    if (!form.kind) return fail("Choisissez le type de document.");
    if (form.object.trim().length < 5) return fail("L'objet du document est requis (5 caractères au moins).");
    return fail(null);
  };

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Documents officiels</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Documents délivrés par l&apos;Incubateur via la plateforme : numérotés, datés et non modifiables, vérifiables sur la page publique{" "}
          <Link href="/verifier" className="font-medium text-primary-700 hover:underline">
            « Vérifier une attestation »
          </Link>
          . Les accusés de réception de candidature et les rapports TCO acceptés sont délivrés automatiquement.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Délivrer un document</CardTitle>
          <CardDescription>Convention, décision du Jury Spécial, Attestation GCL, attestation de participation, d&apos;encadrement, de laboratoire partenaire…</CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            onClick={() => {
              setStepError(null);
              setIssueOpen(true);
            }}
            data-testid="official-issue-open"
          >
            <FilePlus2 className="h-4 w-4" aria-hidden /> Délivrer un document
          </Button>
        </CardContent>
      </Card>
      <MultiStepModal
        open={issueOpen}
        onClose={() => setIssueOpen(false)}
        size="lg"
        title="Délivrer un document officiel"
        description="Numéroté, daté et non modifiable après délivrance ; le titulaire est prévenu."
        submitLabel="Délivrer le document"
        submitting={issuing}
        onSubmit={issue}
        steps={[
          {
            id: "titulaire",
            label: "Titulaire",
            validate: checkHolder,
            content: (
              <div className="grid gap-4 md:grid-cols-2">
              {stepError && (
                <div className="md:col-span-2">
                  <FieldError message={stepError} />
                </div>
              )}
            <div className="min-w-0 md:col-span-2">
              <Label htmlFor="official-holder">Titulaire</Label>
              {form.holderId ? (
                <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                  <Badge tone="primary">{form.holderLabel}</Badge>
                  <button type="button" className="text-xs font-medium text-primary-700 hover:underline" onClick={() => setForm({ ...form, holderId: "", holderLabel: "" })}>
                    Changer
                  </button>
                </div>
              ) : (
                <>
                  <Input id="official-holder" value={userSearch} onChange={(e) => setUserSearch(e.target.value)} placeholder="Nom ou e-mail du titulaire" />
                  <AnnexError query={users} message="La recherche du titulaire a échoué." />
                  {(users.data ?? []).length > 0 && (
                    <ul className="mt-1 max-h-48 overflow-y-auto rounded-lg border border-border" data-testid="official-holder-results">
                      {(users.data ?? []).slice(0, 8).map((u) => (
                        <li key={u.id}>
                          <button
                            type="button"
                            className="focus-ring w-full px-3 py-2 text-left text-sm hover:bg-surface-muted"
                            onClick={() => setForm({ ...form, holderId: u.id, holderLabel: `${u.fullName} (${u.email})` })}
                          >
                            {u.fullName} <span className="text-muted-foreground">· {u.email}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>
              </div>
            ),
          },
          {
            id: "document",
            label: "Document",
            validate: checkDocument,
            content: (
              <div className="grid gap-4 md:grid-cols-2">
              {stepError && (
                <div className="md:col-span-2">
                  <FieldError message={stepError} />
                </div>
              )}
            <div className="min-w-0">
              <Label htmlFor="official-kind">Type de document</Label>
              <Select id="official-kind" value={form.kind} onChange={(e) => chooseKind(e.target.value)} required>
                <option value="">Choisir…</option>
                {(kinds.data ?? []).map((k) => (
                  <option key={k.kind} value={k.kind}>
                    {k.label}
                  </option>
                ))}
              </Select>
              <AnnexError query={kinds} message="Les types de documents n'ont pas pu être chargés." />
            </div>
            <div className="min-w-0">
              <Label htmlFor="official-title">Intitulé</Label>
              <Input id="official-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={220} />
            </div>
            <div className="min-w-0 md:col-span-2">
              <Label htmlFor="official-object">Objet</Label>
              <Textarea id="official-object" value={form.object} onChange={(e) => setForm({ ...form, object: e.target.value })} maxLength={4000} required />
            </div>
              </div>
            ),
          },
          {
            id: "options",
            label: "Options",
            content: (
              <div className="grid gap-4 md:grid-cols-2">
            <div className="min-w-0">
              <Label htmlFor="official-holder-name">Nom affiché du titulaire (facultatif)</Label>
              <Input id="official-holder-name" value={form.holderName} onChange={(e) => setForm({ ...form, holderName: e.target.value })} maxLength={220} />
              <HelpText>Par défaut : nom de la personne, ou raison sociale pour une entreprise.</HelpText>
            </div>
            <div className="min-w-0">
              <Label htmlFor="official-valid-until">Valable jusqu&apos;au (facultatif)</Label>
              <Input id="official-valid-until" type="date" value={form.validUntil} onChange={(e) => setForm({ ...form, validUntil: e.target.value })} />
            </div>
            <div className="min-w-0 md:col-span-2">
              <Label htmlFor="official-attachment">Pièce signée jointe (facultatif, PDF)</Label>
              <input
                id="official-attachment"
                type="file"
                accept="application/pdf"
                onChange={(e) => setAttachment(e.target.files?.[0] ?? null)}
                className="mt-1 block w-full min-w-0 text-sm"
              />
            </div>
              </div>
            ),
          },
        ]}
      />

      <div className="flex flex-wrap gap-3">
        <div className="min-w-0">
          <Label htmlFor="filter-status">Statut</Label>
          <Select id="filter-status" value={filter.status} onChange={(e) => setFilter({ ...filter, status: e.target.value })}>
            <option value="">Tous</option>
            <option value="VALID">Valide</option>
            <option value="EXPIRED">Expirée</option>
            <option value="REVOKED">Révoquée</option>
          </Select>
        </div>
        <div className="min-w-0">
          <Label htmlFor="filter-kind">Type</Label>
          <Select id="filter-kind" value={filter.kind} onChange={(e) => setFilter({ ...filter, kind: e.target.value })}>
            <option value="">Tous</option>
            {(kinds.data ?? []).map((k) => (
              <option key={k.kind} value={k.kind}>
                {k.label}
              </option>
            ))}
          </Select>
          <AnnexError query={kinds} message="Les types de documents n'ont pas pu être chargés." />
        </div>
        <div className="min-w-0 flex-1 sm:max-w-xs">
          <Label htmlFor="filter-search">Recherche</Label>
          <Input id="filter-search" value={filter.search} onChange={(e) => setFilter({ ...filter, search: e.target.value })} placeholder="Titulaire ou numéro" />
        </div>
      </div>

      {list.isLoading ? (
        <Skeleton className="h-48 w-full" />
      ) : list.isError ? (
        <LoadError error={list.error} onRetry={() => void list.refetch()} />
      ) : (list.data ?? []).length === 0 ? (
        <EmptyState title="Aucun document" description="Aucun document officiel ne correspond à ces critères." />
      ) : (
        <Card>
          <CardContent className="p-0">
            <table className="table-stack w-full text-sm" data-testid="official-documents">
              <thead className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Document</th>
                  <th className="px-4 py-3 font-medium">Titulaire</th>
                  <th className="px-4 py-3 font-medium">Délivrance</th>
                  <th className="px-4 py-3 font-medium">Statut</th>
                  <th className="px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {(list.data ?? []).map((d) => (
                  <tr key={d.id} className="border-b border-border last:border-0 align-top">
                    <td data-primary className="px-4 py-3">
                      <p className="font-medium text-foreground [overflow-wrap:anywhere]">{d.title}</p>
                      <p className="font-mono text-xs text-muted-foreground">
                        {d.number} · {d.verificationCode}
                      </p>
                    </td>
                    <td data-label="Titulaire" className="px-4 py-3">
                      <p>{d.holderName}</p>
                      <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{d.holderEmail}</p>
                    </td>
                    <td data-label="Délivrance" className="px-4 py-3">
                      <p>{formatDate(d.issuedAt)}</p>
                      <p className="text-xs text-muted-foreground">
                        {d.validUntil ? `jusqu'au ${formatDate(d.validUntil)}` : "sans limite"} · {d.issuedByName ?? "automatique"}
                      </p>
                    </td>
                    <td data-label="Statut" className="px-4 py-3">
                      <Badge tone={OFFICIAL_STATUS_TONE[d.status]}>{d.statusLabel}</Badge>
                      {d.revocationReason && <p className="mt-1 text-xs text-danger">{d.revocationReason}</p>}
                    </td>
                    <td data-label="Actions" className="px-4 py-3">
                      <div className="flex flex-wrap gap-2">
                        <a
                          href={`/api/v1/documents-officiels/${d.id}/pdf`}
                          download
                          className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium hover:bg-surface-muted"
                        >
                          <Download className="h-4 w-4" aria-hidden /> PDF
                        </a>
                        {d.status !== "REVOKED" && (
                          <Button size="sm" variant="outline" onClick={() => setRevoking(d)}>
                            <Ban className="h-4 w-4" aria-hidden /> Révoquer
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <Modal
        open={revoking !== null}
        onClose={() => setRevoking(null)}
        title="Révoquer le document"
        description={revoking ? `${revoking.title}, n° ${revoking.number}. La révocation est définitive ; le document reste vérifiable.` : undefined}
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void revoke();
          }}
        >
          <Label htmlFor="revocation-reason">Motif</Label>
          <Textarea id="revocation-reason" value={reason} onChange={(e) => setReason(e.target.value)} minLength={5} maxLength={2000} required />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setRevoking(null)}>
              Annuler
            </Button>
            <Button type="submit" variant="danger" loading={busy} disabled={reason.trim().length < 5}>
              Révoquer
            </Button>
          </div>
        </form>
      </Modal>
      {/* Registre des documents de reference (Note technique, Manifeste) : verifiables par numero. */}
      <ReferenceRegister />
    </div>
  );
}
