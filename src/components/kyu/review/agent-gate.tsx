"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Hourglass, KeyRound, ShieldAlert, ShieldCheck, Usb } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/form-fields";
import { Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { apiClient, ApiClientError } from "@/lib/api-client";
import { useSession } from "@/hooks/use-session";
import { presentSecurityKey, registerSecurityKey, webauthnErrorMessage, webauthnSupported } from "@/lib/kyu/webauthn";
import type { KyuQueueOverview } from "@/lib/kyu/types";

/**
 * Porte d'entree de l'espace des agents KYU. Le serveur verifie, dans l'ordre
 * (contrat §7) : role (FORBIDDEN), pas d'ADMIN (KYU_ACCESS_DENIED), role approuve
 * par un autre superviseur (KYU_AGENT_NOT_APPROVED), cle de securite enregistree
 * (WEBAUTHN_ENROLLMENT_REQUIRED) puis presentee dans la session (WEBAUTHN_REQUIRED).
 * La sonde est `GET /kyu/revue/file` ; tant qu'elle echoue, rien d'autre n'est affiche.
 */

interface AgentContextValue {
  isSupervisor: boolean;
  agentName: string;
  agentId: string;
  /** A appeler quand une requete renvoie une erreur d'acces (session non verifiee, verrou...). */
  recheck: () => void;
}

const AgentContext = createContext<AgentContextValue | null>(null);

export function useAgent(): AgentContextValue {
  const ctx = useContext(AgentContext);
  if (!ctx) throw new Error("useAgent doit etre utilise dans <KyuAgentGate>.");
  return ctx;
}

export const AGENT_PROBE_KEY = ["kyu", "agent", "probe"];

/** Codes qui doivent renvoyer l'agent a la porte d'entree. */
export const GATE_CODES = new Set(["WEBAUTHN_REQUIRED", "WEBAUTHN_ENROLLMENT_REQUIRED", "KYU_AGENT_NOT_APPROVED", "KYU_ACCESS_DENIED"]);

function Screen({ icon: Icon, title, children }: { icon: typeof ShieldCheck; title: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-xl py-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Icon className="h-5 w-5 text-primary" /> {title}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">{children}</CardContent>
      </Card>
    </div>
  );
}

/** Mention honnête : la clé physique est exigée en production ; le serveur de démonstration la remplace. */
function DemoKeyNote() {
  return (
    <p className="rounded-lg bg-accent-50 p-3 text-xs text-accent-foreground" role="note" data-testid="security-key-demo-note">
      En production, une clé de sécurité physique est obligatoire. Sur un serveur de démonstration, elle est remplacée par l&apos;empreinte de
      l&apos;appareil : ce n&apos;est pas une vraie clé de sécurité.
    </p>
  );
}

function EnrollKey({ onDone }: { onDone: () => void }) {
  const { push } = useToast();
  const [name, setName] = useState("Clé de sécurité");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function enroll() {
    setBusy(true);
    setError(null);
    try {
      await registerSecurityKey(name.trim() || "Clé de sécurité");
      // L'enregistrement ne vaut pas presentation : la cle est demandee une seconde fois pour ouvrir la session.
      await presentSecurityKey();
      push({ title: "Clé de sécurité enregistrée", variant: "success" });
      onDone();
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : webauthnErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen icon={Usb} title="Enregistrez votre clé de sécurité">
      <CardDescription>
        L&apos;accès aux dossiers KYU exige une clé de sécurité physique (USB ou NFC) personnelle. Branchez-la, puis touchez-la quand elle
        clignote. Elle vous sera demandée à chaque nouvelle connexion.
      </CardDescription>
      <div>
        <Label htmlFor="key-name">Nom de la clé</Label>
        <Input id="key-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
      </div>
      {!webauthnSupported() && <p className="text-sm text-danger">Ce navigateur ne prend pas en charge les clés de sécurité.</p>}
      <DemoKeyNote />
      <Button type="button" loading={busy} disabled={!webauthnSupported()} onClick={() => void enroll()}>
        <KeyRound className="h-4 w-4" /> Enregistrer ma clé
      </Button>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </Screen>
  );
}

function PresentKey({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function present() {
    setBusy(true);
    setError(null);
    try {
      await presentSecurityKey();
      onDone();
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : webauthnErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen icon={KeyRound} title="Présentez votre clé de sécurité">
      <CardDescription>
        Pour ouvrir les dossiers KYU pendant cette session, branchez votre clé de sécurité et touchez-la quand elle clignote.
      </CardDescription>
      <DemoKeyNote />
      <Button type="button" loading={busy} onClick={() => void present()}>
        <KeyRound className="h-4 w-4" /> Présenter ma clé
      </Button>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </Screen>
  );
}

export function KyuAgentGate({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { user, isLoading: sessionLoading } = useSession();
  const probe = useQuery({
    queryKey: AGENT_PROBE_KEY,
    queryFn: async () => (await apiClient.get<KyuQueueOverview>("/kyu/revue/file")).data!,
    retry: false,
    staleTime: 30_000,
  });
  const recheck = () => {
    void queryClient.invalidateQueries({ queryKey: AGENT_PROBE_KEY });
    void queryClient.invalidateQueries({ queryKey: ["session"] });
  };

  if (probe.isLoading || sessionLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }

  const code = probe.error instanceof ApiClientError ? probe.error.code : probe.error ? "UNKNOWN" : null;
  if (code === "WEBAUTHN_ENROLLMENT_REQUIRED") return <EnrollKey onDone={recheck} />;
  if (code === "WEBAUTHN_REQUIRED") return <PresentKey onDone={recheck} />;
  if (code === "KYU_AGENT_NOT_APPROVED") {
    return (
      <Screen icon={Hourglass} title="En attente d'approbation">
        <p className="text-sm text-muted-foreground" data-testid="agent-not-approved">
          Votre rôle d&apos;agent KYU a été attribué par un administrateur ; il ne sera actif qu&apos;après son approbation par un
          superviseur. Vous serez ensuite invité à enregistrer votre clé de sécurité.
        </p>
      </Screen>
    );
  }
  // L'administrateur est arrete des le controle de permission (FORBIDDEN) ou par KYU_ACCESS_DENIED.
  if (code === "KYU_ACCESS_DENIED" || (code && user?.roles.some((r) => r.role === "ADMIN"))) {
    return (
      <Screen icon={ShieldAlert} title="Accès refusé">
        <p className="text-sm text-muted-foreground" data-testid="kyu-access-denied">
          L&apos;administrateur n&apos;a pas accès aux dossiers KYU ni aux décisions (spécification KYU, section 2).
        </p>
      </Screen>
    );
  }
  if (code === "UNKNOWN" || (probe.error && !(probe.error instanceof ApiClientError))) {
    return (
      <Screen icon={ShieldAlert} title="Espace indisponible">
        <p role="alert" className="text-sm text-muted-foreground">
          La vérification de votre accès n&apos;a pas pu être faite. Vérifiez votre connexion puis réessayez.
        </p>
        <Button type="button" variant="outline" onClick={recheck}>
          Réessayer
        </Button>
      </Screen>
    );
  }
  if (code) {
    return (
      <Screen icon={ShieldAlert} title="Accès refusé">
        <p className="text-sm text-muted-foreground">Cet espace est réservé aux vérificateurs et superviseurs KYU.</p>
      </Screen>
    );
  }

  const roles = user?.kyu?.approvedAgentRoles ?? [];
  return (
    <AgentContext.Provider
      value={{ isSupervisor: roles.includes("KYU_SUPERVISOR"), agentName: user?.fullName ?? "", agentId: user?.id ?? "", recheck }}
    >
      {children}
    </AgentContext.Provider>
  );
}
