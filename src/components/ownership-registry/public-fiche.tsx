import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/ownership-registry";
import { serverApi } from "@/lib/server-api";

export interface PublicFiche {
  name: string;
  rccm: string;
  sector: string | null;
  status: string;
  verifiedOn: string | null;
  pcr: string | null;
  pcrDisplay: string | null;
  gclGroupParticipation: boolean;
  disclaimer: string;
  privateToolNote: string;
}

/** Rendu de la fiche publique : dénomination, RCCM, secteur, statut et date, PCR, participation de GCL Group SAS. */
export function PublicFicheView({ fiche }: { fiche: PublicFiche }) {
  return (
    <section className="mt-6 rounded-lg border border-border bg-surface p-6" data-testid="registry-public-fiche" aria-labelledby="fiche-registre-titre">
      <h2 id="fiche-registre-titre" className="font-display text-lg font-semibold text-foreground">
        Propriété réelle : fiche publique du Registre GCL
      </h2>
      <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
        <dt className="text-muted-foreground">Dénomination</dt>
        <dd className="font-medium [overflow-wrap:anywhere]">{fiche.name}</dd>
        <dt className="text-muted-foreground">RCCM</dt>
        <dd>{fiche.rccm || "-"}</dd>
        <dt className="text-muted-foreground">Secteur</dt>
        <dd>{fiche.sector ?? "-"}</dd>
        <dt className="text-muted-foreground">Statut de la vérification</dt>
        <dd>
          <Badge tone={fiche.status.startsWith("Vérifiée") ? "success" : "warning"}>{fiche.status}</Badge>
          {fiche.verifiedOn ? <span className="ml-2 text-muted-foreground">le {formatDate(fiche.verifiedOn)}</span> : null}
        </dd>
        <dt className="text-muted-foreground">Part congolaise réelle (PCR)</dt>
        <dd data-testid="registry-public-pcr">{fiche.pcrDisplay ?? "-"}</dd>
        <dt className="text-muted-foreground">Participation de GCL Group SAS</dt>
        <dd>{fiche.gclGroupParticipation ? "Oui" : "Non"}</dd>
      </dl>
      <p className="mt-4 text-xs text-muted-foreground">{fiche.disclaimer}.</p>
      <p className="mt-1 text-xs text-muted-foreground">{fiche.privateToolNote}</p>
    </section>
  );
}

/** Composant serveur : silencieux si le module est fermé ou si l'entreprise n'a pas de fiche. */
export async function RegistryPublicFiche({ code }: { code: string }) {
  let fiche: PublicFiche | null = null;
  try {
    fiche = await serverApi<PublicFiche>(`/propriete-reelle/fiche-publique/${code}`);
  } catch {
    return null;
  }
  return fiche ? <PublicFicheView fiche={fiche} /> : null;
}
