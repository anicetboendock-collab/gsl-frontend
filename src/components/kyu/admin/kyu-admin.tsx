"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FieldError, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { apiClient, errorMessage } from "@/lib/api-client";
import { parseKyuParameter } from "@/lib/kyu/forms";
import { DIVISION_LEVEL_LABELS, formatDateTime } from "@/lib/kyu/labels";
import type { KyuAdminUniversity, KyuAgent, KyuDivision, KyuParameter } from "@/lib/kyu/types";
import { FormModal } from "@/components/admin/motif-modal";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { AgentsTable } from "@/components/kyu/review/review-pages";
import { KyuConfirmModal } from "@/components/kyu/confirm-modal";
import { QueryState } from "@/components/admin-programme/kit";
import { COURRIEL_BRANCHE } from "@/components/public/service-notices";

/**
 * Administration du KYU (spec §2 « Administrateur », §12) : parametres,
 * referentiel administratif, fiches universites, comptes d'agents. Jamais de
 * piece, de dossier ni de bouton de decision (KYU-SEC-06).
 */

const TABS = [
  { href: "/admin/kyu", label: "Paramètres", exact: true },
  { href: "/admin/kyu/divisions", label: "Découpage administratif" },
  { href: "/admin/kyu/universites", label: "Universités" },
  { href: "/admin/kyu/agents", label: "Agents KYU" },
  { href: "/admin/kyu/tableau-de-bord", label: "Délai de 72 h" },
];

export function KyuAdminTabs() {
  const pathname = usePathname();
  return (
    <div className="space-y-3">
      <div>
        <h1 className="font-display text-2xl font-bold text-foreground">Vérification KYU des étudiants</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          L&apos;administration règle le dispositif ; elle n&apos;a accès à aucune pièce et ne rend aucune décision sur un dossier.
        </p>
      </div>
      <nav className="flex gap-1 overflow-x-auto border-b border-border" aria-label="Sections KYU">
        {TABS.map((t) => {
          const active = t.exact ? pathname === t.href : pathname.startsWith(t.href);
          return (
            <Link
              key={t.href}
              href={t.href}
              className={cn(
                "shrink-0 border-b-2 px-3 py-2 text-sm font-medium",
                active ? "border-primary text-primary-700" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

function ParameterRow({ p }: { p: KyuParameter }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const isList = p.kind === "list";
  const initial = p.value === null ? "" : isList ? JSON.stringify(p.value, null, 2) : String(p.value);
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(initial);
  const [undefinedValue, setUndefinedValue] = useState(p.value === null);
  const [error, setError] = useState<string | undefined>();

  function openModal() {
    setValue(initial);
    setUndefinedValue(p.value === null);
    setError(undefined);
    setOpen(true);
  }

  async function save() {
    const parsed = parseKyuParameter(p, value, undefinedValue);
    if (!parsed.ok) {
      setError(`${parsed.title}. ${parsed.message}`);
      return;
    }
    try {
      await apiClient.patch(`/kyu/admin/parametres/${p.key}`, { value: parsed.value });
      push({ title: `${p.key} modifié`, description: "Effet immédiat ; ancienne et nouvelle valeur inscrites au journal d'audit.", variant: "success" });
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["kyu", "admin", "params"] });
    } catch (e) {
      push({ title: "Modification refusée", description: errorMessage(e), variant: "error" });
    }
  }

  const dirty = undefinedValue !== (p.value === null) || (!undefinedValue && value !== initial);
  return (
    <tr data-testid={`param-${p.key}`}>
      <td className="px-4 py-3 align-top" data-primary>
        <p className="font-mono text-xs font-semibold text-foreground">{p.key}</p>
        <p className="text-sm text-foreground">{p.label}</p>
        <p className="text-xs text-muted-foreground">
          {p.usedBy}
          {p.addition ? " · ajout au tableau §12" : ""}
        </p>
        {p.notes && <p className="mt-1 text-xs text-muted-foreground">{p.notes}</p>}
      </td>
      <td className="px-4 py-3 align-top" data-label="Valeur">
        {p.value === null ? (
          <span className="text-muted-foreground">À définir (aucune purge)</span>
        ) : isList ? (
          <pre className="max-h-40 max-w-xs overflow-auto whitespace-pre-wrap break-all font-mono text-xs">{initial}</pre>
        ) : (
          <span>
            {initial} <span className="text-xs text-muted-foreground">{p.unit}</span>
          </span>
        )}
      </td>
      <td className="px-4 py-3 align-top text-xs text-muted-foreground" data-label="Défaut">
        {p.default === null ? "À définir" : isList ? "liste" : `${String(p.default)} ${p.unit}`}
      </td>
      <td className="px-4 py-3 text-right align-top">
        <Button size="sm" variant="outline" onClick={openModal}>
          Modifier
        </Button>
        <FormModal
          open={open}
          onClose={() => setOpen(false)}
          title={`Modifier ${p.key}`}
          description={`${p.label}. Effet immédiat, sans redéploiement ; la modification est inscrite au journal d'audit.`}
          submitLabel="Enregistrer"
          canSubmit={dirty}
          onSubmit={save}
        >
          <div className="space-y-3 text-left">
            {isList ? (
              <Textarea
                aria-label={`Valeur de ${p.key}`}
                className="min-h-[160px] font-mono text-xs"
                value={value}
                disabled={undefinedValue}
                aria-invalid={error ? true : undefined}
                onChange={(e) => {
                  setValue(e.target.value);
                  setError(undefined);
                }}
              />
            ) : (
              <div className="flex items-center gap-2">
                <Input
                  aria-label={`Valeur de ${p.key}`}
                  inputMode="numeric"
                  className="w-28"
                  value={value}
                  disabled={undefinedValue}
                  aria-invalid={error ? true : undefined}
                  onChange={(e) => {
                    setValue(e.target.value);
                    setError(undefined);
                  }}
                />
                <span className="text-xs text-muted-foreground">{p.unit}</span>
              </div>
            )}
            {p.nullable && (
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  className="accent-primary"
                  checked={undefinedValue}
                  onChange={(e) => {
                    setUndefinedValue(e.target.checked);
                    setError(undefined);
                  }}
                />{" "}
                À définir (aucune purge)
              </label>
            )}
            <FieldError message={error} />
          </div>
        </FormModal>
      </td>
    </tr>
  );
}

export function KyuParametersEditor() {
  const q = useQuery({
    queryKey: ["kyu", "admin", "params"],
    queryFn: async () => (await apiClient.get<KyuParameter[]>("/kyu/admin/parametres")).data ?? [],
  });
  return (
    <div className="space-y-4">
      <p className="flex items-start gap-2 rounded-xl bg-primary-50/60 p-3 text-sm text-primary-800">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        Chaque modification prend effet immédiatement, sans redéploiement, et est inscrite au journal d&apos;audit avec l&apos;ancienne et la nouvelle
        valeur. Les valeurs proposées par la spécification sont des points de départ ; les durées de conservation doivent être validées juridiquement
        (KYU-CON-02).
      </p>
      <QueryState
        isLoading={q.isLoading}
        error={q.data ? null : q.error}
        onRetry={() => void q.refetch()}
        isEmpty={!q.data?.length}
        emptyTitle="Aucun paramètre"
      >
        <Card>
          <div className="overflow-x-auto max-sm:px-4">
            <table className="w-full min-w-[820px] text-left text-sm table-stack">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-3 font-medium">Paramètre</th>
                  <th className="px-4 py-3 font-medium">Valeur</th>
                  <th className="px-4 py-3 font-medium">Défaut</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(q.data ?? []).map((p) => (
                  <ParameterRow key={p.key} p={p} />
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </QueryState>
    </div>
  );
}

const CHILD_LEVELS: Record<string, string[]> = {
  root: ["PROVINCE"],
  PROVINCE: ["VILLE", "TERRITOIRE"],
  VILLE: ["COMMUNE"],
  TERRITOIRE: ["SECTEUR", "CHEFFERIE", "COMMUNE"],
};

function DivisionRow({ d, onOpen }: { d: KyuDivision; onOpen?: () => void }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [validating, setValidating] = useState(false);
  const [name, setName] = useState(d.name);
  const [code, setCode] = useState(d.code ?? "");

  async function patch(body: Record<string, unknown>): Promise<boolean> {
    try {
      await apiClient.patch(`/kyu/admin/divisions/${d.id}`, body);
      push({ title: "Division mise à jour", variant: "success" });
      void queryClient.invalidateQueries({ queryKey: ["kyu", "admin", "divisions"] });
      void queryClient.invalidateQueries({ queryKey: ["kyu", "divisions"] });
      return true;
    } catch (e) {
      push({ title: "Modification refusée", description: errorMessage(e), variant: "error" });
      return false;
    }
  }

  function openEditor() {
    setName(d.name);
    setCode(d.code ?? "");
    setEditing(true);
  }

  return (
    <tr>
      <td className="px-4 py-3" data-primary>
        <button type="button" className="text-left font-medium text-foreground hover:text-primary disabled:hover:text-foreground" disabled={!onOpen} onClick={onOpen}>
          {d.name} {d.code && <span className="text-xs text-muted-foreground">({d.code})</span>}
          {onOpen && <ChevronRight className="ml-1 inline h-3.5 w-3.5" />}
        </button>
      </td>
      <td className="px-4 py-3" data-label="Niveau">
        {DIVISION_LEVEL_LABELS[d.level]}
      </td>
      <td className="px-4 py-3" data-label="Subdivisions">
        {d.childrenCount ?? "-"}
      </td>
      <td className="px-4 py-3" data-label="État">
        <div className="flex flex-wrap gap-1">
          {d.isActive ? <Badge tone="success">Active</Badge> : <Badge tone="muted">Inactive</Badge>}
          {d.toValidate && <Badge tone="warning">À valider</Badge>}
        </div>
      </td>
      <td className="px-4 py-3 text-right">
        <div className="flex flex-wrap justify-end gap-1">
          <Button size="sm" variant="ghost" onClick={openEditor}>
            Modifier
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void patch({ isActive: !d.isActive })}>
            {d.isActive ? "Désactiver" : "Activer"}
          </Button>
          {d.toValidate && (
            <Button size="sm" variant="ghost" onClick={() => setValidating(true)}>
              Marquer validée
            </Button>
          )}
        </div>
        <FormModal
          open={editing}
          onClose={() => setEditing(false)}
          title="Modifier la division"
          description={`${DIVISION_LEVEL_LABELS[d.level]} : ${d.name}`}
          submitLabel="Enregistrer"
          canSubmit={name.trim().length >= 2}
          onSubmit={async () => {
            if (await patch({ name: name.trim(), code: code.trim() })) setEditing(false);
          }}
        >
          <div className="grid gap-3 text-left sm:grid-cols-2">
            <div>
              <Label htmlFor={`div-edit-name-${d.id}`}>Nom</Label>
              <Input id={`div-edit-name-${d.id}`} value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <Label htmlFor={`div-edit-code-${d.id}`}>Code (facultatif)</Label>
              <Input id={`div-edit-code-${d.id}`} value={code} onChange={(e) => setCode(e.target.value)} />
            </div>
          </div>
        </FormModal>
        <KyuConfirmModal
          open={validating}
          onClose={() => setValidating(false)}
          title="Marquer la division validée ?"
          description={`${DIVISION_LEVEL_LABELS[d.level]} : ${d.name}`}
          confirmLabel="Confirmer la validation"
          onConfirm={async () => {
            if (await patch({ toValidate: false })) setValidating(false);
          }}
        >
          <p className="text-left text-sm text-muted-foreground">La mention « À valider » sera retirée ; elle ne peut pas être remise depuis cet écran.</p>
        </KyuConfirmModal>
      </td>
    </tr>
  );
}

export function DivisionsEditor() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [path, setPath] = useState<KyuDivision[]>([]);
  const parent = path[path.length - 1];
  const levels = CHILD_LEVELS[parent?.level ?? "root"] ?? [];
  const [form, setForm] = useState({ level: "", name: "", code: "" });
  const [adding, setAdding] = useState(false);
  const q = useQuery({
    queryKey: ["kyu", "admin", "divisions", parent?.id ?? "root"],
    queryFn: async () => (await apiClient.get<KyuDivision[]>(`/kyu/admin/divisions${parent ? `?parentId=${parent.id}` : ""}`)).data ?? [],
  });

  async function create() {
    try {
      await apiClient.post("/kyu/admin/divisions", {
        level: form.level || levels[0],
        name: form.name.trim(),
        code: form.code.trim(),
        parentId: parent?.id,
      });
      push({ title: "Division ajoutée", variant: "success" });
      setForm({ level: "", name: "", code: "" });
      setAdding(false);
      void queryClient.invalidateQueries({ queryKey: ["kyu", "admin", "divisions"] });
      void queryClient.invalidateQueries({ queryKey: ["kyu", "divisions"] });
    } catch (e) {
      push({ title: "Ajout refusé", description: errorMessage(e), variant: "error" });
    }
  }

  return (
    <div className="space-y-4">
      <nav className="flex flex-wrap items-center gap-1 text-sm" aria-label="Fil d'Ariane">
        <button type="button" className="font-medium text-primary hover:underline" onClick={() => setPath([])}>
          Provinces
        </button>
        {path.map((p, i) => (
          <span key={p.id} className="flex items-center gap-1">
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
            <button type="button" className="font-medium text-primary hover:underline" onClick={() => setPath(path.slice(0, i + 1))}>
              {p.name}
            </button>
          </span>
        ))}
      </nav>
      <QueryState
        isLoading={q.isLoading}
        error={q.data ? null : q.error}
        onRetry={() => void q.refetch()}
        isEmpty={!q.data?.length}
        emptyTitle="Aucune subdivision"
        emptyDescription="Les demandeurs saisiront la commune en texte libre tant qu'aucune n'est ajoutée."
      >
        <Card>
          <div className="overflow-x-auto max-sm:px-4">
            <table className="w-full min-w-[720px] text-left text-sm table-stack">
              <thead>
                <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-3 font-medium">Nom</th>
                  <th className="px-4 py-3 font-medium">Niveau</th>
                  <th className="px-4 py-3 font-medium">Subdivisions</th>
                  <th className="px-4 py-3 font-medium">État</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(q.data ?? []).map((d) => (
                  <DivisionRow key={d.id} d={d} onOpen={CHILD_LEVELS[d.level] ? () => setPath([...path, d]) : undefined} />
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </QueryState>
      {levels.length > 0 && (
        <>
          <Button onClick={() => setAdding(true)}>Ajouter {parent ? `sous « ${parent.name} »` : "une province"}</Button>
          <FormModal
            open={adding}
            onClose={() => setAdding(false)}
            title={`Ajouter ${parent ? `sous « ${parent.name} »` : "une province"}`}
            submitLabel="Ajouter"
            canSubmit={form.name.trim().length >= 2}
            onSubmit={create}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="div-level">Niveau</Label>
                <Select id="div-level" value={form.level || levels[0]} onChange={(e) => setForm({ ...form, level: e.target.value })}>
                  {levels.map((l) => (
                    <option key={l} value={l}>
                      {DIVISION_LEVEL_LABELS[l]}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="div-name">Nom</Label>
                <Input id="div-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="div-code">Code (facultatif)</Label>
                <Input id="div-code" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
              </div>
            </div>
          </FormModal>
        </>
      )}
    </div>
  );
}

const UNI_STATUS: Record<string, { label: string; tone: "success" | "warning" | "danger" }> = {
  VERIFIED: { label: "Vérifiée", tone: "success" },
  PENDING: { label: "À vérifier", tone: "warning" },
  REJECTED: { label: "Rejetée", tone: "danger" },
};

function UniversityEditor({ u, onDone, onClose }: { u: KyuAdminUniversity; onDone: () => void; onClose: () => void }) {
  const { push } = useToast();
  const [f, setF] = useState({
    name: u.name ?? "",
    acronym: u.acronym ?? "",
    city: u.city ?? "",
    province: u.province ?? "",
    commune: u.commune ?? "",
    address: u.address ?? "",
    officialCode: u.officialCode ?? "",
    foundedYear: u.foundedYear ? String(u.foundedYear) : "",
    officialEmail: u.officialEmail ?? "",
    website: u.website ?? "",
    phone: u.phone ?? "",
    contacts: (u.registrarContacts ?? []).map((c) => [c.name, c.role, c.email, c.phone].map((x) => x ?? "").join(" ; ")).join("\n"),
  });
  const [busy, setBusy] = useState(false);

  async function save() {
    const body: Record<string, unknown> = {};
    for (const k of ["name", "acronym", "city", "province", "commune", "address", "officialCode", "officialEmail", "website", "phone"] as const) {
      const v = f[k].trim();
      const before = (u[k] as string | null) ?? "";
      if (v !== before && (v || ["acronym", "commune", "address", "officialCode"].includes(k))) body[k] = v;
    }
    if (f.foundedYear && Number(f.foundedYear) !== u.foundedYear) body.foundedYear = Number(f.foundedYear);
    const contacts = f.contacts
      .split("\n")
      .map((l) => l.split(";").map((x) => x.trim()))
      .filter((c) => c[0])
      .map(([name, role, email, phone]) => ({ name, ...(role ? { role } : {}), ...(email ? { email } : {}), ...(phone ? { phone } : {}) }));
    body.registrarContacts = contacts;
    setBusy(true);
    try {
      await apiClient.patch(`/universites/${u.id}`, body);
      push({ title: "Fiche modifiée", description: "Modification tracée au journal d'audit (avant / après).", variant: "success" });
      onDone();
    } catch (e) {
      push({ title: "Modification refusée", description: errorMessage(e), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  const field = (k: keyof typeof f, label: string) => (
    <div>
      <Label htmlFor={`uni-${k}`}>{label}</Label>
      <Input id={`uni-${k}`} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </div>
  );
  return (
    <MultiStepModal
      open
      onClose={onClose}
      title="Modifier la fiche université"
      description={u.name}
      size="lg"
      submitLabel="Enregistrer la fiche"
      submitting={busy}
      onSubmit={save}
      steps={[
        {
          id: "identite",
          label: "Identité",
          validate: () => {
            if (f.name.trim().length < 2) {
              push({ title: "Le nom officiel est obligatoire", variant: "error" });
              return false;
            }
            if (f.foundedYear && !/^\d{4}$/.test(f.foundedYear.trim())) {
              push({ title: "L'année de création doit comporter 4 chiffres", variant: "error" });
              return false;
            }
            return true;
          },
          content: (
            <div className="grid gap-3 sm:grid-cols-2">
              {field("name", "Nom officiel")}
              {field("acronym", "Sigle")}
              {field("officialCode", "Code officiel")}
              {field("foundedYear", "Année de création")}
            </div>
          ),
        },
        {
          id: "localisation",
          label: "Localisation",
          content: (
            <div className="grid gap-3 sm:grid-cols-2">
              {field("province", "Province")}
              {field("city", "Ville")}
              {field("commune", "Commune")}
              {field("address", "Adresse")}
            </div>
          ),
        },
        {
          id: "contacts",
          label: "Contacts",
          content: (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                {field("officialEmail", "E-mail officiel")}
                {field("website", "Site web")}
                {field("phone", "Téléphone")}
              </div>
              <div>
                <Label htmlFor="uni-contacts">Contacts de la scolarité (un par ligne : nom ; fonction ; e-mail ; téléphone)</Label>
                <Textarea id="uni-contacts" value={f.contacts} onChange={(e) => setF({ ...f, contacts: e.target.value })} />
              </div>
            </div>
          ),
        },
      ]}
    />
  );
}

export function UniversitiesAdmin() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ["kyu", "admin", "universities", status],
    queryFn: async () => (await apiClient.get<KyuAdminUniversity[]>(`/kyu/admin/universites${status ? `?statut=${status}` : ""}`)).data ?? [],
  });
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Une fiche saisie par un demandeur reste « à vérifier » jusqu&apos;à sa confirmation par un vérificateur sur une source indépendante. Seul
        l&apos;administrateur modifie une fiche vérifiée ; chaque modification est tracée (KYU-UNI-05). Le statut ne se change pas ici.
      </p>
      <div className="max-w-xs">
        <Label htmlFor="uni-status">Statut</Label>
        <Select id="uni-status" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Toutes</option>
          <option value="VERIFIED">Vérifiées</option>
          <option value="PENDING">À vérifier</option>
          <option value="REJECTED">Rejetées</option>
        </Select>
      </div>
      <QueryState
        isLoading={q.isLoading}
        error={q.data ? null : q.error}
        onRetry={() => void q.refetch()}
        isEmpty={!q.data?.length}
        emptyTitle="Aucune fiche"
        emptyDescription="Aucune fiche d'université ne correspond au statut choisi."
      >
        <Card>
          <ul className="divide-y divide-border">
            {(q.data ?? []).map((u) => (
              <li key={u.id}>
                <div className="flex flex-wrap items-center justify-between gap-2 p-4">
                  <div className="min-w-0">
                    <p className="font-medium text-foreground">
                      {u.name} {u.acronym && <span className="text-muted-foreground">({u.acronym})</span>}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {[u.city, u.province].filter(Boolean).join(", ")}
                      {u.verifiedAt ? ` · vérifiée le ${formatDateTime(u.verifiedAt)}` : ""}
                      {u.verificationSource ? ` · source : ${u.verificationSource}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={UNI_STATUS[u.status]?.tone ?? "warning"}>{UNI_STATUS[u.status]?.label ?? u.status}</Badge>
                    {u.status === "VERIFIED" && (
                      <Button size="sm" variant="outline" onClick={() => setOpen(open === u.id ? null : u.id)}>
                        Modifier
                      </Button>
                    )}
                  </div>
                </div>
                {open === u.id && (
                  <UniversityEditor
                    u={u}
                    onClose={() => setOpen(null)}
                    onDone={() => {
                      setOpen(null);
                      void queryClient.invalidateQueries({ queryKey: ["kyu", "admin", "universities"] });
                    }}
                  />
                )}
              </li>
            ))}
          </ul>
        </Card>
      </QueryState>
    </div>
  );
}

export function KyuAgentsAdmin() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ email: "", fullName: "", phone: "", role: "KYU_VERIFIER" });
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [resetting, setResetting] = useState<KyuAgent | null>(null);
  const q = useQuery({
    queryKey: ["kyu", "admin", "agents"],
    queryFn: async () => (await apiClient.get<KyuAgent[]>("/kyu/admin/agents")).data ?? [],
  });

  async function create() {
    setBusy(true);
    try {
      await apiClient.post("/kyu/admin/agents", { email: form.email.trim(), fullName: form.fullName.trim(), phone: form.phone.trim() || undefined, role: form.role });
      push({
        title: "Compte d'agent créé",
        description: COURRIEL_BRANCHE
          ? "Un lien de définition du mot de passe (48 h) lui est envoyé. Son rôle attend l'approbation d'un superviseur."
          : "L'envoi de courriels n'est pas encore actif : le lien de définition du mot de passe ne lui parvient pas. Son rôle attend l'approbation d'un superviseur.",
        variant: "success",
      });
      setForm({ email: "", fullName: "", phone: "", role: "KYU_VERIFIER" });
      setCreating(false);
      void queryClient.invalidateQueries({ queryKey: ["kyu", "admin", "agents"] });
    } catch (e) {
      push({ title: "Création refusée", description: errorMessage(e), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function resetKeys(a: KyuAgent) {
    try {
      const res = await apiClient.delete<never>(`/kyu/admin/agents/${a.userId}/cles-securite`);
      push({ title: "Clés retirées", description: res.message as string | undefined, variant: "success" });
      setResetting(null);
      void queryClient.invalidateQueries({ queryKey: ["kyu", "admin", "agents"] });
    } catch (e) {
      push({ title: "Action refusée", description: errorMessage(e), variant: "error" });
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Comptes nominatifs uniquement (KYU-ACT-03). Un administrateur ne peut pas être agent KYU. Pour un compte existant, attribuez le rôle depuis{" "}
        <Link href="/admin/utilisateurs" className="font-medium text-primary hover:underline">
          Utilisateurs
        </Link>{" "}
        ; il restera inactif jusqu&apos;à l&apos;approbation d&apos;un superviseur.
      </p>
      <Button onClick={() => setCreating(true)}>Créer un compte d&apos;agent</Button>
      <FormModal
        open={creating}
        onClose={() => setCreating(false)}
        title="Créer un compte d'agent"
        description={
          COURRIEL_BRANCHE
            ? "Un lien de définition du mot de passe (48 h) est envoyé à l'agent."
            : "L'envoi de courriels n'est pas encore actif : le lien de définition du mot de passe n'est ni reçu par l'agent ni affiché."
        }
        submitLabel="Créer"
        canSubmit={form.fullName.trim().length >= 3 && form.email.includes("@") && !busy}
        onSubmit={create}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label htmlFor="agent-name">Nom complet</Label>
            <Input id="agent-name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="agent-email">E-mail nominatif</Label>
            <Input id="agent-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="agent-role">Rôle</Label>
            <Select id="agent-role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              <option value="KYU_VERIFIER">Vérificateur</option>
              <option value="KYU_SUPERVISOR">Superviseur</option>
            </Select>
          </div>
          <div>
            <Label htmlFor="agent-phone">Téléphone (facultatif)</Label>
            <Input id="agent-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </div>
        </div>
      </FormModal>
      <FormModal
        open={resetting !== null}
        onClose={() => setResetting(null)}
        title="Retirer les clés de sécurité"
        size="sm"
        submitLabel="Retirer les clés"
        onSubmit={() => (resetting ? resetKeys(resetting) : undefined)}
      >
        <p className="text-sm text-foreground">
          Toutes les clés de sécurité de {resetting?.fullName} seront retirées. L&apos;agent devra en enregistrer une nouvelle avant de se
          reconnecter. Cette action est définitive.
        </p>
      </FormModal>
      <QueryState isLoading={q.isLoading} error={q.data ? null : q.error} onRetry={() => void q.refetch()} isEmpty={!q.data?.length} emptyTitle="Aucun agent">
        <AgentsTable
          agents={q.data ?? []}
          action={(a) =>
            a.securityKeys > 0 ? (
              <Button size="sm" variant="ghost" onClick={() => setResetting(a)}>
                Retirer les clés
              </Button>
            ) : null
          }
        />
      </QueryState>
    </div>
  );
}
