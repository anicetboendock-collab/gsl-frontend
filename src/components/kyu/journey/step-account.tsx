"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Circle, KeyRound, MessageSquareText, ShieldCheck, FlaskConical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/form-fields";
import { useToast } from "@/components/ui/toast";
import { apiClient, ApiClientError, errorMessage } from "@/lib/api-client";
import { normalizePhone } from "@/lib/kyu/validation";
import type { KyuApplicantDossier, KyuOtpSent } from "@/lib/kyu/types";
import { Field, StepIntro } from "@/components/kyu/journey/common";
import { SMS_BRANCHE } from "@/components/public/service-notices";

/**
 * Etape 1 (KYU-INS-01 a 05) : e-mail confirme (deja fait pour se connecter),
 * politique de donnees, telephone verifie par OTP SMS, puis enrolement TOTP.
 * L'ordre est impose par le serveur (409 KYU_STEP_LOCKED).
 */

function Item({ done, label }: { done: boolean; label: string }) {
  return (
    <li className="flex items-center gap-2 text-sm">
      {done ? <CheckCircle2 className="h-4 w-4 text-success" /> : <Circle className="h-4 w-4 text-muted-foreground" />}
      <span className={done ? "text-foreground" : "text-muted-foreground"}>{label}</span>
    </li>
  );
}

const OTP_ERRORS: Record<string, string> = {
  OTP_INVALID: "Code incorrect. Vérifiez le SMS reçu.",
  OTP_EXPIRED: "Ce code a expiré (10 minutes). Demandez-en un nouveau.",
  OTP_TOO_MANY_ATTEMPTS: "Trop d'essais pour ce code. Demandez-en un nouveau.",
  OTP_RESEND_TOO_SOON: "Patientez avant de demander un nouveau code (60 secondes entre deux envois, 5 par heure).",
};

function PhoneVerification({ dossier, onDone }: { dossier: KyuApplicantDossier; onDone: () => void }) {
  const { push } = useToast();
  const [phone, setPhone] = useState(dossier.account.phone ?? "+243 ");
  const [sent, setSent] = useState<KyuOtpSent | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"send" | "verify" | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  async function send() {
    setError(null);
    const normalized = normalizePhone(phone);
    if (!normalized) {
      setError("Numéro invalide : format international, +243 par défaut (ex. +243 812 345 678).");
      return;
    }
    setBusy("send");
    try {
      const res = await apiClient.post<KyuOtpSent>("/kyu/demandeur/telephone/code", normalized !== dossier.account.phone ? { phone: normalized } : {});
      setSent(res.data!);
      setCooldown(res.data!.resendAfterSeconds);
      push(
        res.data!.demoCode
          ? { title: "Code généré (démonstration)", description: "Aucun SMS n'est envoyé sur ce serveur : le code s'affiche à l'écran.", variant: "info" }
          : { title: "Code envoyé", description: `SMS envoyé au ${res.data!.phone}.`, variant: "info" },
      );
    } catch (e) {
      setError(e instanceof ApiClientError ? (OTP_ERRORS[e.code] ?? e.message) : errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function verify() {
    setError(null);
    if (!/^\d{6}$/.test(code)) {
      setError("Le code comporte 6 chiffres.");
      return;
    }
    setBusy("verify");
    try {
      await apiClient.post("/kyu/demandeur/telephone/verification", { code });
      push({ title: "Téléphone vérifié", variant: "success" });
      onDone();
    } catch (e) {
      setError(e instanceof ApiClientError ? (OTP_ERRORS[e.code] ?? e.message) : errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <MessageSquareText className="h-4 w-4 text-primary" /> Vérifier votre téléphone
        </CardTitle>
        <CardDescription>
          {SMS_BRANCHE
            ? "Un code à 6 chiffres vous est envoyé ; il est valable 10 minutes. L'envoi réel par SMS dépend d'un service externe : sur un serveur de démonstration, le code s'affiche à l'écran à la place."
            : "Demandez un code à 6 chiffres, valable 10 minutes. L'envoi de SMS n'est pas encore actif : sur un serveur de démonstration, le code s'affiche à l'écran."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <Field id="kyu-phone" label="Numéro de téléphone" className="min-w-0 flex-1" help="Format international, +243 par défaut.">
            <Input id="kyu-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
          <Button type="button" variant={sent ? "outline" : "primary"} loading={busy === "send"} disabled={cooldown > 0} onClick={() => void send()}>
            {cooldown > 0 ? `Renvoyer le code (${cooldown} s)` : sent ? "Renvoyer le code" : "Recevoir le code"}
          </Button>
        </div>

        {sent?.demoCode && (
          <div role="note" data-testid="demo-otp" className="rounded-xl bg-accent-50 p-3 text-sm text-accent-foreground">
            <p className="flex items-center gap-2 font-semibold">
              <FlaskConical className="h-4 w-4" /> Mode démonstration
            </p>
            <p className="mt-1">
              Aucun SMS n&apos;est envoyé sur ce serveur de démonstration. Code : <span className="font-mono text-base font-bold" data-testid="demo-otp-code">{sent.demoCode}</span>
            </p>
          </div>
        )}

        {sent && (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <Field id="kyu-otp" label="Code reçu par SMS" className="min-w-0 flex-1">
              <Input
                id="kyu-otp"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              />
            </Field>
            <Button type="button" loading={busy === "verify"} onClick={() => void verify()}>
              Vérifier le code
            </Button>
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function TotpEnrolment({ onDone }: { onDone: () => void }) {
  const { push } = useToast();
  const [setup, setSetup] = useState<{ otpauthUrl: string; qrCodeDataUrl: string } | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const secret = setup ? new URL(setup.otpauthUrl).searchParams.get("secret") : null;

  async function begin() {
    setError(null);
    setBusy(true);
    try {
      const res = (await apiClient.post<{ otpauthUrl: string; qrCodeDataUrl: string }>("/auth/mfa/setup")) as unknown as {
        data?: { otpauthUrl: string; qrCodeDataUrl: string };
        otpauthUrl?: string;
        qrCodeDataUrl?: string;
      };
      const data = res.data ?? { otpauthUrl: res.otpauthUrl!, qrCodeDataUrl: res.qrCodeDataUrl! };
      setSetup(data);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    setError(null);
    if (!/^\d{6}$/.test(code)) {
      setError("Le code comporte 6 chiffres.");
      return;
    }
    setBusy(true);
    try {
      await apiClient.post("/auth/mfa/verify", { code });
      push({ title: "Application d'authentification activée", variant: "success" });
      onDone();
    } catch (e) {
      setError(e instanceof ApiClientError && e.status === 400 ? "Code incorrect : vérifiez l'heure de votre téléphone et saisissez le code affiché." : errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <KeyRound className="h-4 w-4 text-primary" /> Activer une application d&apos;authentification
        </CardTitle>
        <CardDescription>
          Google Authenticator, Microsoft Authenticator, FreeOTP… Le code de cette application vous sera demandé à chaque connexion et à la
          soumission du dossier. Le SMS ne sert jamais de second facteur.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!setup ? (
          <Button type="button" loading={busy} onClick={() => void begin()}>
            Configurer l&apos;application
          </Button>
        ) : (
          <div className="grid gap-4 sm:grid-cols-[auto_minmax(0,1fr)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={setup.qrCodeDataUrl} alt="QR code à scanner avec l'application d'authentification" className="h-44 w-44 rounded-lg border border-border bg-white p-2" />
            <div className="min-w-0 space-y-3">
              <p className="text-sm text-muted-foreground">Scannez le QR code, ou saisissez cette clé dans l&apos;application :</p>
              <p className="break-all rounded-lg bg-surface-muted px-3 py-2 font-mono text-sm" data-testid="totp-secret">
                {secret}
              </p>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <Field id="kyu-totp" label="Code affiché par l'application" className="min-w-0 flex-1">
                  <Input
                    id="kyu-totp"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  />
                </Field>
                <Button type="button" loading={busy} onClick={() => void verify()}>
                  Activer
                </Button>
              </div>
            </div>
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

export function StepAccount({ dossier, onChange }: { dossier: KyuApplicantDossier; onChange: () => void }) {
  const { push } = useToast();
  const items = dossier.steps[0]?.items ?? { emailVerified: true, phoneVerified: false, totpEnrolled: false, dataPolicyAccepted: false };
  const [policyChecked, setPolicyChecked] = useState(false);
  const [busy, setBusy] = useState(false);

  async function acceptPolicy() {
    setBusy(true);
    try {
      await apiClient.post("/kyu/demandeur/politique-donnees");
      onChange();
    } catch (e) {
      push({ title: "Action impossible", description: errorMessage(e), variant: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <StepIntro title="Étape 1 : Votre compte">
        Ces vérifications sont faites une fois pour toutes. Les étapes suivantes restent fermées tant qu&apos;elles ne sont pas terminées.
      </StepIntro>
      <ul className="grid gap-2 sm:grid-cols-2" data-testid="account-items">
        <Item done={items.emailVerified} label="Adresse e-mail confirmée" />
        <Item done={items.dataPolicyAccepted} label="Politique de traitement des données acceptée" />
        <Item done={items.phoneVerified} label="Téléphone vérifié par SMS" />
        <Item done={items.totpEnrolled} label="Application d'authentification activée" />
      </ul>

      {!items.dataPolicyAccepted && (
        <Card>
          <CardContent className="space-y-3 pt-5">
            <label className="flex items-start gap-2 text-sm" htmlFor="kyu-policy">
              <input id="kyu-policy" type="checkbox" className="mt-1 h-4 w-4 accent-primary" checked={policyChecked} onChange={(e) => setPolicyChecked(e.target.checked)} />
              <span>
                J&apos;accepte la{" "}
                <a href="/confidentialite" target="_blank" className="font-medium text-primary hover:underline">
                  politique de traitement des données
                </a>
                .
              </span>
            </label>
            <Button type="button" size="sm" disabled={!policyChecked} loading={busy} onClick={() => void acceptPolicy()}>
              Valider
            </Button>
          </CardContent>
        </Card>
      )}

      {!items.phoneVerified && <PhoneVerification dossier={dossier} onDone={onChange} />}

      {items.phoneVerified && !items.totpEnrolled && <TotpEnrolment onDone={onChange} />}

      {items.phoneVerified && items.totpEnrolled && items.dataPolicyAccepted && (
        <p className="flex items-center gap-2 rounded-xl bg-success/10 p-4 text-sm text-success">
          <ShieldCheck className="h-4 w-4" /> Votre compte est prêt : cliquez sur « Suivant ».
        </p>
      )}
    </div>
  );
}
