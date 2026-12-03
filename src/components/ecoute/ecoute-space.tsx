"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Download, HeartHandshake, Mail, MessageCircle, Phone, ShieldCheck, TriangleAlert } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import {
  CELLULE_ECOUTE,
  ECOUTE_CHANNEL_LABELS,
  ECOUTE_STATUS_LABELS,
  ECOUTE_TIME_LABELS,
  ECOUTE_WORKSHOP_KIND_LABELS,
  formatDateTime,
  type EcouteChannel,
  type EcouteSpace,
  type EcouteTime,
} from "@/lib/ecoute";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { HelpText, Input, Label, Select, Textarea } from "@/components/ui/form-fields";
import { Spinner } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { LoadError } from "@/components/admin-programme/kit";

/**
 * Rubrique « Écoute et soutien » des tableaux de bord Étudiants et chercheurs, Encadreurs et Laboratoires
 * (dossier v7.5, p. 212). La demande de soutien n'est transmise qu'à l'équipe d'écoute ; elle n'a aucun
 * lien avec l'évaluation, les livrables ni la bourse.
 */
export function EcouteSpaceView() {
  const query = useQuery({
    queryKey: ["ecoute-space"],
    queryFn: async () => (await apiClient.get<EcouteSpace>("/ecoute/espace")).data,
  });
  if (query.isError && !query.data) {
    return (
      <div className="space-y-4">
        <LoadError error={query.error} onRetry={() => void query.refetch()} />
        <p className="text-sm text-foreground">
          Vous pouvez joindre directement la cellule d&apos;écoute au{" "}
          <a href={CELLULE_ECOUTE.telHref} className="font-semibold text-primary underline">
            {CELLULE_ECOUTE.phone}
          </a>
          .
        </p>
      </div>
    );
  }
  if (query.isLoading || !query.data) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }
  const space = query.data;
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl font-bold text-foreground">Écoute et soutien</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          Une cellule d&apos;écoute en santé mentale : des psychologues et des assistants sociaux vous écoutent{" "}
          {space.line.availability}, gratuitement et en toute confidentialité.
        </p>
      </header>
      <LineCard space={space} />
      <RequestForm canAskAdvice={space.canAskAdvice} />
      {space.requests.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Mes demandes</CardTitle>
            <CardDescription>Seule l&apos;équipe d&apos;écoute en connaît le contenu.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border text-sm">
              {space.requests.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    {r.reference} · {formatDateTime(r.createdAt)} · {ECOUTE_CHANNEL_LABELS[r.channel]}
                  </span>
                  <Badge tone={r.status === "CLOSED" ? "muted" : "primary"}>{ECOUTE_STATUS_LABELS[r.status]}</Badge>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
      <Workshops space={space} />
      <Card>
        <CardHeader>
          <CardTitle>Ressources téléchargeables</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="space-y-2 text-sm">
            {space.resources.map((r) => (
              <li key={r.code} className="flex flex-wrap items-center justify-between gap-2">
                <span>{r.title}</span>
                {r.status === "AVAILABLE" && r.href ? (
                  <a href={r.href} className="inline-flex items-center gap-1 font-medium text-primary hover:underline" download>
                    <Download className="h-4 w-4" /> Télécharger
                  </a>
                ) : (
                  <Badge tone="muted">À paraître</Badge>
                )}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

function LineCard({ space }: { space: EcouteSpace }) {
  return (
    <Card className="bg-primary-50/60">
      <CardContent className="space-y-3 pt-6">
        <div className="flex flex-wrap items-center gap-3">
          <a
            href={space.line.phoneHref}
            className="focus-ring inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
          >
            <Phone className="h-4 w-4" /> Appeler la ligne d&apos;écoute : {space.line.phone}
          </a>
          {/* Note GCL-SITE-2026-11-SM : WhatsApp 24 h/24, sans aucune information du compte dans le lien. */}
          <a
            href={CELLULE_ECOUTE.whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
          >
            <MessageCircle className="h-4 w-4" /> Écrire sur WhatsApp
          </a>
          <a href={`mailto:${space.line.email}`} className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline">
            <Mail className="h-4 w-4" /> {space.line.email}
          </a>
          <span className="text-sm text-muted-foreground">{space.line.availability}</span>
        </div>
        <p className="flex items-start gap-2 text-sm font-semibold text-danger">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> {space.line.danger}
        </p>
        <p className="flex items-start gap-2 text-sm text-foreground">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> {space.line.confidentiality}
        </p>
      </CardContent>
    </Card>
  );
}

function RequestForm({ canAskAdvice }: { canAskAdvice: boolean }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ contact: "", preferredTime: "ANY" as EcouteTime, channel: "CALLBACK" as EcouteChannel, message: "", purpose: "SELF" });
  const mutation = useMutation({
    mutationFn: () => apiClient.post("/ecoute/demandes", { ...form, purpose: canAskAdvice ? form.purpose : undefined }),
    onSuccess: () => {
      push({ title: "Demande transmise à l'équipe d'écoute", description: "Vous serez recontacté(e) au moment indiqué.", variant: "success" });
      setOpen(false);
      setForm({ contact: "", preferredTime: "ANY", channel: "CALLBACK", message: "", purpose: "SELF" });
      void queryClient.invalidateQueries({ queryKey: ["ecoute-space"] });
    },
    onError: (error) => push({ title: "Envoi impossible", description: errorMessage(error), variant: "error" }),
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <HeartHandshake className="h-5 w-5 text-primary" /> Demander un soutien
        </CardTitle>
        <CardDescription>La demande est transmise uniquement à l&apos;équipe d&apos;écoute.</CardDescription>
      </CardHeader>
      <CardContent>
        <Button onClick={() => setOpen(true)}>Demander un soutien</Button>
        <Modal
          open={open}
          onClose={() => setOpen(false)}
          title="Demander un soutien"
          description="La demande est transmise uniquement à l'équipe d'écoute."
          size="lg"
          locked={mutation.isPending}
          footer={
            <>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={mutation.isPending}>
                Annuler
              </Button>
              <Button type="submit" form="ecoute-support-form" loading={mutation.isPending}>
                Envoyer ma demande
              </Button>
            </>
          }
        >
          <form
            id="ecoute-support-form"
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              mutation.mutate();
            }}
          >
            {canAskAdvice && (
              <div className="sm:col-span-2">
                <Label htmlFor="ecoute-purpose">Ma demande concerne</Label>
                <Select id="ecoute-purpose" value={form.purpose} onChange={(e) => setForm({ ...form, purpose: e.target.value })}>
                  <option value="SELF">Un soutien pour moi-même</option>
                  <option value="ADVICE">Un conseil pour accompagner un étudiant</option>
                </Select>
              </div>
            )}
            <div>
              <Label htmlFor="ecoute-contact">Comment vous joindre</Label>
              <Input
                id="ecoute-contact"
                required
                minLength={3}
                value={form.contact}
                onChange={(e) => setForm({ ...form, contact: e.target.value })}
                placeholder="Téléphone ou adresse e-mail"
              />
            </div>
            <div>
              <Label htmlFor="ecoute-time">Moment préféré</Label>
              <Select id="ecoute-time" value={form.preferredTime} onChange={(e) => setForm({ ...form, preferredTime: e.target.value as EcouteTime })}>
                {Object.entries(ECOUTE_TIME_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>
            <fieldset className="sm:col-span-2">
              <legend className="mb-1 text-sm font-medium text-foreground">Rappel téléphonique ou message</legend>
              <div className="flex flex-wrap gap-4 text-sm">
                {(Object.keys(ECOUTE_CHANNEL_LABELS) as EcouteChannel[]).map((value) => (
                  <label key={value} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="ecoute-channel"
                      value={value}
                      checked={form.channel === value}
                      onChange={() => setForm({ ...form, channel: value })}
                      className="accent-primary"
                    />
                    {ECOUTE_CHANNEL_LABELS[value]}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="sm:col-span-2">
              <Label htmlFor="ecoute-message">Quelques mots (facultatif)</Label>
              <Textarea id="ecoute-message" rows={3} maxLength={2000} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
              <HelpText>Aucune information n&apos;est transmise à votre encadreur, à l&apos;Incubateur ni au jury.</HelpText>
            </div>
          </form>
        </Modal>
      </CardContent>
    </Card>
  );
}

function Workshops({ space }: { space: EcouteSpace }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const toggle = useMutation({
    mutationFn: ({ id, registered }: { id: string; registered: boolean }) =>
      registered ? apiClient.delete(`/ecoute/ateliers/${id}/inscription`) : apiClient.post(`/ecoute/ateliers/${id}/inscription`),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["ecoute-space"] }),
    onError: (error) => push({ title: "Inscription impossible", description: errorMessage(error), variant: "error" }),
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CalendarDays className="h-5 w-5 text-primary" /> Ateliers et groupes de parole
        </CardTitle>
        <CardDescription>Votre inscription n&apos;est visible que de l&apos;équipe d&apos;écoute.</CardDescription>
      </CardHeader>
      <CardContent>
        {space.workshops.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun atelier programmé pour le moment.</p>
        ) : (
          <ul className="divide-y divide-border">
            {space.workshops.map((w) => (
              <li key={w.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <p className="font-medium text-foreground">
                    {w.title} <Badge tone="muted">{ECOUTE_WORKSHOP_KIND_LABELS[w.kind] ?? w.kind}</Badge>
                  </p>
                  <p className="text-muted-foreground">
                    {formatDateTime(w.startsAt)} · {w.durationMinutes} min · {w.location}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant={w.registered ? "outline" : "primary"}
                  disabled={!!w.full}
                  loading={toggle.isPending && toggle.variables?.id === w.id}
                  onClick={() => toggle.mutate({ id: w.id, registered: !!w.registered })}
                >
                  {w.registered ? "Me désinscrire" : w.full ? "Complet" : "M'inscrire"}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
