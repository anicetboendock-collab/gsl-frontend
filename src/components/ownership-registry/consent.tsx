"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { apiClient, errorMessage } from "@/lib/api-client";
import { countryLabel, formatDate, pct, type OtpSent, type PersonRow, type TextVersion } from "@/lib/ownership-registry";
import { Button } from "@/components/ui/button";
import { Label, Select, Textarea } from "@/components/ui/form-fields";
import { Skeleton } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { ErrorNote, OtpSignature, PrivateToolNote, Section } from "./shared";

interface ConsentData {
  company: string;
  person: PersonRow;
  participation: { capital: string; votes: string } | null;
  text: TextVersion;
  channels: ("SMS" | "EMAIL")[];
  expiresAt: string;
}

/** Lien à usage unique d'un bénéficiaire effectif (sans compte) : vérification de ses données et consentement. */
export function ConsentPage({ token }: { token: string }) {
  const { push } = useToast();
  const [signed, setSigned] = useState(false);
  const [kind, setKind] = useState("RECTIFICATION");
  const [message, setMessage] = useState("");
  const { data, error, isLoading, refetch } = useQuery({ queryKey: ["consentement", token], queryFn: async () => (await apiClient.get<ConsentData>(`/propriete-reelle/consentement/${token}`)).data!, retry: false });
  if (signed) {
    return (
      <p role="status" className="flex items-center gap-2 rounded-lg bg-success/5 p-4 text-sm">
        <CheckCircle2 className="h-5 w-5 text-success" aria-hidden /> Votre consentement est enregistré. Ce lien ne peut plus être utilisé.
      </p>
    );
  }
  if (isLoading) return <Skeleton className="h-64 w-full" />;
  if (error || !data) return <ErrorNote error={error ?? new Error("Lien invalide.")} onRetry={() => void refetch()} />;
  const p = data.person;
  return (
    <div className="space-y-6">
      <p className="text-sm">
        <span className="font-semibold">{data.company}</span> vous a déclaré(e) comme bénéficiaire effectif. Vérifiez les informations qui vous concernent avant de signer. Lien valable jusqu&apos;au {formatDate(data.expiresAt)}.
      </p>
      <Section title="Informations vous concernant">
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
          {(
            [
              ["Nom, post-nom, prénom", [p.lastName, p.middleName, p.firstName].filter(Boolean).join(" ")],
              ["Date et lieu de naissance", `${formatDate(p.birthDate)}, ${p.birthPlace}`],
              ["Nationalité(s)", p.nationalities.map(countryLabel).join(", ")],
              ["Adresse de résidence", p.address],
              ["Pièce d'identité", `${p.idDocumentType} n° ${p.idDocumentNumber ?? ""}`],
              ["Fonction dans l'entreprise", p.function],
              ["Participation effective", data.participation ? `capital ${pct(data.participation.capital)}, droits de vote ${pct(data.participation.votes)}` : "aucune participation déclarée"],
              ["Personne politiquement exposée", p.isPep ? `oui : ${p.pepFunction} (${p.pepPeriod})` : "non"],
            ] as [string, string | undefined][]
          ).map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="[overflow-wrap:anywhere]">{v || "-"}</dd>
            </div>
          ))}
        </dl>
      </Section>
      <OtpSignature
        title="Mon consentement"
        text={data.text}
        channels={data.channels}
        onRequestCode={async (channel) => (await apiClient.post<OtpSent>(`/propriete-reelle/consentement/${token}/code`, { channel })).data!}
        onSign={async (code, textId) => {
          await apiClient.post(`/propriete-reelle/consentement/${token}`, { code, textId, accepted: true });
          setSigned(true);
        }}
      />
      <Section title="Une information est inexacte ?" description="Demande d'accès, de rectification ou d'opposition, transmise à protection.donnees@generationcontenulocal.cd et suivie dans un registre des demandes.">
        <div className="max-w-xs">
          <Label htmlFor="rights-kind">Nature de la demande</Label>
          <Select id="rights-kind" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="ACCES">Accès</option>
            <option value="RECTIFICATION">Rectification</option>
            <option value="OPPOSITION">Opposition</option>
          </Select>
        </div>
        <Label htmlFor="rights-message">Votre demande</Label>
        <Textarea id="rights-message" value={message} onChange={(e) => setMessage(e.target.value)} />
        <Button
          variant="outline"
          onClick={async () => {
            try {
              await apiClient.post(`/propriete-reelle/consentement/${token}/droits`, { kind, message });
              push({ title: "Demande transmise", variant: "success" });
              setMessage("");
            } catch (e) {
              push({ title: "Demande non transmise", description: errorMessage(e), variant: "error" });
            }
          }}
        >
          Transmettre ma demande
        </Button>
      </Section>
      <PrivateToolNote />
    </div>
  );
}
