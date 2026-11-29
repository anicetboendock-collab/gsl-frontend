"use client";

import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ShieldAlert } from "lucide-react";
import { apiClient, ApiClientError } from "@/lib/api-client";
import { useSession, type SessionRole } from "@/hooks/use-session";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/form-fields";
import { Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";

/** Roles des tableaux de bord internes de l'Incubateur (dossier v3.1) : double authentification obligatoire. */
export const INTERNAL_ROLES: SessionRole["role"][] = ["FOLLOWUP_OFFICER", "PME_OFFICER", "JURY_OFFICER"];
// Dossier v7.5 : equipe d'ecoute et cellules du RUP (comptes nominatifs, double authentification).
INTERNAL_ROLES.push("LISTENING_TEAM", "ETHICS_CELL", "ANTICORRUPTION_CELL");
// Module « Foi et Prospérité » : equipe GCL, validateur religieux (back-office) et jury independant du Prix.
INTERNAL_ROLES.push("DCL_OFFICER", "DCL_RELIGIOUS_VALIDATOR", "DCL_JURY");
// Economiste en chef du projet : modele economique interne.
INTERNAL_ROLES.push("CHIEF_ECONOMIST");
// Module Sujets : comite technique.
INTERNAL_ROLES.push("TECH_COMMITTEE");
// Index public LSO : Comite d'evaluation LSO du Programme.
INTERNAL_ROLES.push("LSO_COMMITTEE");
// Module Documents : Secretariat General, administrateurs du Conseil, F4, Referent protection des donnees, audit interne.
INTERNAL_ROLES.push("SECRETARIAT_GENERAL", "BOARD_MEMBER", "IT_ADMIN", "DATA_PROTECTION_OFFICER", "INTERNAL_AUDITOR");

interface MfaSetupResponse {
  otpauthUrl: string;
  qrCodeDataUrl: string;
}

/**
 * Garde des espaces internes : tant que la double authentification d'un responsable n'est pas
 * activee, l'espace affiche uniquement son activation (l'API refuse de son cote toute route
 * interne avec 403 MFA_REQUIRED). Sans effet pour l'administration et les autres roles.
 */
export function InternalMfaGate({ children }: { children: ReactNode }) {
  const { user, isLoading, roles } = useSession();
  if (isLoading) {
    return (
      <div className="flex justify-center py-16" aria-live="polite">
        <Spinner />
        <span className="sr-only">Chargement de la session…</span>
      </div>
    );
  }
  const internal = roles.some((role) => INTERNAL_ROLES.includes(role));
  if (user && internal && !user.mfaEnabled) return <MfaSetupRequired />;
  return <>{children}</>;
}

/** Clé TOTP de saisie manuelle (paramètre `secret` de l'URL otpauth), pour les applications sans lecture de QR. */
function manualKey(otpauthUrl: string): string | null {
  const secret = /[?&]secret=([A-Z2-7]+)/i.exec(otpauthUrl)?.[1];
  return secret ? secret.toUpperCase().replace(/(.{4})(?=.)/g, "$1 ") : null;
}

/**
 * Activation de la double authentification (reprise par le Registre de la propriété réelle : espaces internes et
 * consultation des donneurs d'ordres, qui passent leur propre `description`).
 */
export function MfaSetupRequired({ description }: { description?: ReactNode } = {}) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [setup, setSetup] = useState<MfaSetupResponse | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  async function start() {
    setBusy(true);
    try {
      // POST /auth/mfa/setup repond sans enveloppe `data` (accounts/api.py MfaSetupView) : les deux formes sont acceptees.
      const res = (await apiClient.post<MfaSetupResponse>("/auth/mfa/setup")) as unknown as { data?: MfaSetupResponse } & Partial<MfaSetupResponse>;
      const payload = res.data ?? (res.qrCodeDataUrl ? { otpauthUrl: res.otpauthUrl ?? "", qrCodeDataUrl: res.qrCodeDataUrl } : null);
      if (payload) setSetup(payload);
    } catch (error) {
      push({
        title: "Impossible d'initier la double authentification",
        description: error instanceof ApiClientError ? error.message : "Réessayez.",
        variant: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    setBusy(true);
    try {
      await apiClient.post("/auth/mfa/verify", { code });
      push({ title: "Double authentification activée", variant: "success" });
      await queryClient.invalidateQueries();
    } catch (error) {
      push({
        title: "Code invalide",
        description: error instanceof ApiClientError ? error.message : "Réessayez.",
        variant: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl py-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
            Double authentification obligatoire
          </CardTitle>
          <CardDescription>
            {description ?? (
              <>
                Les tableaux de bord internes de l&apos;Incubateur donnent accès à des données confidentielles : activez la
                double authentification pour continuer. Elle vous sera demandée à chaque connexion.
              </>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {setup ? (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">
                Scannez ce code QR avec votre application d&apos;authentification (Google Authenticator, Authy…), puis
                saisissez le code à 6 chiffres qu&apos;elle affiche.
              </p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={setup.qrCodeDataUrl}
                alt="Code QR de double authentification"
                className="h-40 w-40 rounded-lg border border-border"
              />
              {manualKey(setup.otpauthUrl) && (
                <p className="text-sm text-muted-foreground">
                  Ou saisissez cette clé dans l&apos;application :{" "}
                  <code data-testid="mfa-setup-secret" className="select-all rounded bg-surface-muted px-1.5 py-0.5 font-mono text-foreground">
                    {manualKey(setup.otpauthUrl)}
                  </code>
                </p>
              )}
              <div className="max-w-xs">
                <Label htmlFor="internal-mfa-code">Code à 6 chiffres</Label>
                <Input
                  id="internal-mfa-code"
                  inputMode="numeric"
                  maxLength={6}
                  autoComplete="one-time-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                />
              </div>
              <Button onClick={verify} loading={busy} disabled={code.length !== 6}>
                Confirmer et accéder à mon espace
              </Button>
            </div>
          ) : (
            <Button onClick={start} loading={busy}>
              Activer la double authentification
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
