"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { formatDate } from "@/lib/finance";
import { auditWindowSchema, zodErrors, type FieldErrors } from "@/lib/finance-forms";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Label, Select } from "@/components/ui/form-fields";
import { ErrorBlock, LoadingBlock, PageHeader, Section } from "@/components/finance/common";
import { FormModal, errProps, useFinanceSubmit } from "@/components/finance/modals";

interface AccessData {
  rows: {
    assignments: { id: string; user: string; email: string; project: string }[];
    auditors: { id: string; user: string; email: string; validFrom: string; validUntil: string; active: boolean }[];
    partnerMembers: { id: string; user: string; email: string; partner: string }[];
    candidates: Record<"projectManagers" | "auditors" | "partners", { id: string; fullName: string; email: string }[]>;
    partners: { id: string; name: string }[];
    projects: { id: string; code: string; name: string }[];
  };
}

type Kind = "pm" | "aud" | "pa";

function Pick({ id, label, value, onChange, options, error }: { id: string; label: string; value: string; onChange: (v: string) => void; options: { id: string; label: string }[]; error?: string }) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Select id={id} value={value} onChange={(e) => onChange(e.target.value)} {...errProps({ v: error ?? "" }, "v", id)}>
        <option value="">Choisir…</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </Select>
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}

function RevokeButton({ label, onConfirm, children }: { label: string; onConfirm: () => void; children: string }) {
  return (
    <Button size="sm" variant="ghost" aria-label={label} onClick={onConfirm}>
      {children}
    </Button>
  );
}

/** Gestion des droits par projet, des fenêtres d'audit et des comptes partenaires (coordination). Chaque saisie s'ouvre en modale. */
export function AccessPage() {
  const query = useQuery({ queryKey: ["finances", "acces"], queryFn: async () => (await apiClient.get<AccessData>("/finances/acces")).data!.rows });
  const { busy, submit } = useFinanceSubmit([["finances", "acces"]]);
  const [modal, setModal] = useState<Kind | null>(null);
  const [pm, setPm] = useState({ userId: "", projectId: "" });
  const [aud, setAud] = useState({ userId: "", validFrom: "", validUntil: "" });
  const [pa, setPa] = useState({ userId: "", partnerId: "" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const close = () => {
    setModal(null);
    setErrors({});
  };
  if (query.isLoading) return <LoadingBlock />;
  if (query.error || !query.data) return <ErrorBlock error={query.error} onRetry={() => void query.refetch()} />;
  const d = query.data;
  const revoke = (path: string) => void submit(() => apiClient.delete(path), "Accès retiré", "Refusé");
  const need = (v: string, msg: string): FieldErrors => (v ? {} : { userId: msg });

  return (
    <div className="space-y-6">
      <PageHeader title="Accès financiers" description="Comptes nominatifs, droits par projet et par convention, révocation immédiate. Aucun droit de saisie financière pour l'administration technique." />

      <Section title="Chefs de projet (un projet chacun)" actions={<Button onClick={() => setModal("pm")}>Affecter un chef de projet</Button>}>
        {d.assignments.length === 0 && <p className="text-sm text-muted-foreground">Aucun chef de projet affecté.</p>}
        <ul className="divide-y divide-border text-sm">
          {d.assignments.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-2 py-2">
              <span>
                {a.user} ({a.email}) → {a.project}
              </span>
              <RevokeButton label={`Retirer ${a.user}`} onConfirm={() => revoke(`/finances/acces/projets/${a.id}`)}>
                Retirer
              </RevokeButton>
            </li>
          ))}
        </ul>
      </Section>
      <FormModal open={modal === "pm"} onClose={close} formId="acc-pm-form" title="Affecter un chef de projet" description="Un chef de projet ne voit que le projet qui lui est affecté." submitLabel="Affecter" busy={busy} size="sm">
        <form
          id="acc-pm-form"
          className="space-y-3"
          noValidate
          onSubmit={async (ev) => {
            ev.preventDefault();
            const e: FieldErrors = { ...need(pm.userId, "Choisissez le chef de projet."), ...(pm.projectId ? {} : { projectId: "Choisissez le projet." }) };
            setErrors(e);
            if (Object.keys(e).length > 0) return;
            if (await submit(() => apiClient.post("/finances/acces/projets", pm), "Chef de projet affecté", "Refusé")) close();
          }}
        >
          <Pick id="acc-pm" label="Chef de projet" value={pm.userId} onChange={(v) => setPm((s) => ({ ...s, userId: v }))} error={errors.userId} options={d.candidates.projectManagers.map((u) => ({ id: u.id, label: u.fullName }))} />
          <Pick id="acc-prj" label="Projet" value={pm.projectId} onChange={(v) => setPm((s) => ({ ...s, projectId: v }))} error={errors.projectId} options={d.projects.map((p) => ({ id: p.id, label: `${p.code} · ${p.name}` }))} />
        </form>
      </FormModal>

      <Section title="Auditeurs (accès limité dans le temps)" actions={<Button onClick={() => setModal("aud")}>Ouvrir un accès d&apos;audit</Button>}>
        {d.auditors.length === 0 && <p className="text-sm text-muted-foreground">Aucun accès d&apos;audit ouvert.</p>}
        <ul className="divide-y divide-border text-sm">
          {d.auditors.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-2 py-2">
              <span>
                {a.user} · du {formatDate(a.validFrom)} au {formatDate(a.validUntil)} {!a.active && <Badge tone="muted">expiré</Badge>}
              </span>
              <RevokeButton label={`Clore l'accès de ${a.user}`} onConfirm={() => revoke(`/finances/acces/auditeurs/${a.id}`)}>
                Clore
              </RevokeButton>
            </li>
          ))}
        </ul>
      </Section>
      <FormModal open={modal === "aud"} onClose={close} formId="acc-aud-form" title="Ouvrir un accès d'audit" description="L'auditeur lit les dépenses, pièces, paiements et le journal pendant cette période seulement." submitLabel="Ouvrir" busy={busy} size="sm">
        <form
          id="acc-aud-form"
          className="space-y-3"
          noValidate
          onSubmit={async (ev) => {
            ev.preventDefault();
            const e = zodErrors(auditWindowSchema, aud);
            setErrors(e);
            if (Object.keys(e).length > 0) return;
            if (await submit(() => apiClient.post("/finances/acces/auditeurs", { userId: aud.userId, validFrom: `${aud.validFrom}T00:00:00Z`, validUntil: `${aud.validUntil}T23:59:59Z` }), "Accès ouvert", "Refusé")) close();
          }}
        >
          <Pick id="acc-aud" label="Auditeur" value={aud.userId} onChange={(v) => setAud((s) => ({ ...s, userId: v }))} error={errors.userId} options={d.candidates.auditors.map((u) => ({ id: u.id, label: u.fullName }))} />
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="acc-from">Du</Label>
              <Input id="acc-from" type="date" value={aud.validFrom} onChange={(e) => setAud((s) => ({ ...s, validFrom: e.target.value }))} {...errProps(errors, "validFrom", "acc-from")} />
              <FieldError id="acc-from-error" message={errors.validFrom} />
            </div>
            <div>
              <Label htmlFor="acc-until">Au</Label>
              <Input id="acc-until" type="date" value={aud.validUntil} onChange={(e) => setAud((s) => ({ ...s, validUntil: e.target.value }))} {...errProps(errors, "validUntil", "acc-until")} />
              <FieldError id="acc-until-error" message={errors.validUntil} />
            </div>
          </div>
        </form>
      </FormModal>

      <Section title="Utilisateurs des partenaires" actions={<Button onClick={() => setModal("pa")}>Rattacher un compte partenaire</Button>}>
        {d.partnerMembers.length === 0 && <p className="text-sm text-muted-foreground">Aucun compte partenaire rattaché.</p>}
        <ul className="divide-y divide-border text-sm">
          {d.partnerMembers.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-2 py-2">
              <span>
                {m.user} ({m.email}) → {m.partner}
              </span>
              <RevokeButton label={`Retirer ${m.user}`} onConfirm={() => revoke(`/finances/acces/partenaires/${m.id}`)}>
                Retirer
              </RevokeButton>
            </li>
          ))}
        </ul>
      </Section>
      <FormModal open={modal === "pa"} onClose={close} formId="acc-pa-form" title="Rattacher un compte partenaire" description="Le partenaire ne voit que les fonds de son organisation (transparence)." submitLabel="Rattacher" busy={busy} size="sm">
        <form
          id="acc-pa-form"
          className="space-y-3"
          noValidate
          onSubmit={async (ev) => {
            ev.preventDefault();
            const e: FieldErrors = { ...need(pa.userId, "Choisissez le compte."), ...(pa.partnerId ? {} : { partnerId: "Choisissez le partenaire." }) };
            setErrors(e);
            if (Object.keys(e).length > 0) return;
            if (await submit(() => apiClient.post("/finances/acces/partenaires", pa), "Compte rattaché", "Refusé")) close();
          }}
        >
          <Pick id="acc-pu" label="Compte partenaire" value={pa.userId} onChange={(v) => setPa((s) => ({ ...s, userId: v }))} error={errors.userId} options={d.candidates.partners.map((u) => ({ id: u.id, label: `${u.fullName} (${u.email})` }))} />
          <Pick id="acc-pp" label="Partenaire" value={pa.partnerId} onChange={(v) => setPa((s) => ({ ...s, partnerId: v }))} error={errors.partnerId} options={d.partners.map((p) => ({ id: p.id, label: p.name }))} />
        </form>
      </FormModal>
    </div>
  );
}
