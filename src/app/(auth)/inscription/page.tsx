"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { registerSchema, type RegisterInput } from "@/modules/auth/schemas";
import { Button } from "@/components/ui/button";
import { Input, Label, Select, FieldError, HelpText } from "@/components/ui/form-fields";
import { Spinner } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import { apiClient, ApiClientError, errorMessage } from "@/lib/api-client";
import { solveAltcha } from "@/lib/altcha";
import { useToast } from "@/components/ui/toast";
import { useSession } from "@/hooks/use-session";
import { CheckCircle2, Landmark, MailCheck } from "lucide-react";
import { contactHref } from "@/lib/public-links";
import { KyuRegisterForm } from "@/components/kyu/kyu-register-form";
import { TermsConsent } from "@/components/auth/terms-consent";
import { PoliciesConsent } from "@/components/auth/policies-consent";

type RegisterRole = RegisterInput["role"];

const ROLE_OPTIONS: { value: RegisterRole; label: string }[] = [
  { value: "STUDENT", label: "Étudiant" },
  { value: "RESEARCHER", label: "Chercheur indépendant" },
  { value: "PROFESSOR", label: "Professeur" },
  { value: "EXPERT", label: "Expert / Encadrant" },
  { value: "RESEARCH_CENTER", label: "Laboratoire ou centre de recherche" },
  { value: "COMPANY", label: "Entreprise" },
  { value: "INVESTOR", label: "Investisseur / Bailleur" },
  { value: "PARTNER", label: "Partenaire" },
  // Moteur d'arbitrage : seuls ces deux profils s'inscrivent eux-memes (backend SELF_REGISTRABLE_ROLES).
  { value: "SME", label: "MPME / sous-traitant (évaluation IVP)" },
  { value: "PRINCIPAL", label: "Donneur d'ordre / concessionnaire (LSO)" },
  // Guichet international (transfert de technologie).
  { value: "TECH_HOLDER", label: "Détenteur de technologie" },
  // Dossier v7.5 : donateurs, fidèles Foi et Prospérité, porteurs d'idée, mentors, parents.
  { value: "PARTICULIER", label: "Particulier" },
  // Note GCL-SITE-2026-11-RIT : bouton « Je candidate » de la page /reserve-ingenieurs.
  { value: "RESERVE_ENGINEER", label: "Ingénieur (Réserve du transfert)" },
];

/** `?profil=` : les pages publiques renvoient vers l'inscription avec le profil preselectionne. */
const PROFILE_PARAM: Record<string, RegisterRole> = {
  etudiant: "STUDENT",
  chercheur: "RESEARCHER",
  // Note NS-GCL-PORTAIL-ACCUEIL-2026 : « Chercheurs indépendants », « Encadreurs scientifiques »,
  // « Entreprises & Donneurs d'Ordres » (fiches FE-GCL-ETUDIANT/ENCADREUR/DONNEUR-ORDRES-2026).
  "chercheur-independant": "RESEARCHER",
  encadreur: "PROFESSOR",
  "donneur-ordres": "PRINCIPAL",
  professeur: "PROFESSOR",
  expert: "EXPERT",
  entreprise: "COMPANY",
  investisseur: "INVESTOR",
  partenaire: "PARTNER",
  pme: "SME",
  "donneur-ordre": "PRINCIPAL",
  particulier: "PARTICULIER",
  detenteur: "TECH_HOLDER",
  laboratoire: "RESEARCH_CENTER",
  ingenieur: "RESERVE_ENGINEER",
  "reserve-ingenieurs": "RESERVE_ENGINEER",
};

/**
 * Comptes « Institutions » (dossier v3.1, Partie C) : ouverts uniquement par l'equipe du Programme, sur
 * invitation (`/admin/institutions`). Un visiteur arrive encore avec `?profil=institution` : il est informe.
 */
const ADMIN_ONLY_PROFILES = new Set(["institution"]);

/**
 * Fiche d'enregistrement completee apres la creation du compte, dans l'espace (« Ma fiche d'enregistrement ») :
 * l'inscription reste limitee a l'identite, l'adresse e-mail, le mot de passe et le consentement.
 */
const FICHE_BY_ROLE: Partial<Record<RegisterRole, string>> = {
  STUDENT: "FE-GCL-ETUDIANT-2026",
  RESEARCHER: "FE-GCL-ETUDIANT-2026",
  PROFESSOR: "FE-GCL-ENCADREUR-2026",
  RESEARCH_CENTER: "FE-GCL-LABORATOIRE-2026",
  COMPANY: "FE-GCL-DONNEUR-ORDRES-2026",
  PRINCIPAL: "FE-GCL-DONNEUR-ORDRES-2026",
  PARTICULIER: "FE-GCL-PARTICULIER-2026",
  RESERVE_ENGINEER: "FE-GCL-INGENIEUR-2026",
};

function roleFromProfileParam(value: string | null | undefined): RegisterRole {
  return (value && PROFILE_PARAM[value.trim().toLowerCase()]) || "STUDENT";
}

const HOLDER_TYPE_OPTIONS = [
  { value: "INDUSTRIAL_COMPANY", label: "Entreprise industrielle" },
  { value: "INVENTOR", label: "Inventeur ou titulaire de brevet" },
  { value: "FOREIGN_RESEARCH", label: "Université ou centre de recherche étranger" },
  { value: "TRANSFER_AGENCY", label: "Agence de transfert de technologie ou organisme de coopération" },
] as const;

/** Etudiant et chercheur : deux profils distincts, qui ne fournissent pas les memes informations. */
const ROLE_HELP: Partial<Record<RegisterInput["role"], string>> = {
  STUDENT:
    "Vous êtes inscrit dans une université : votre inscription est vérifiée (pièce d'identité, carte d'étudiant, attestation) avant l'accès aux candidatures.",
  RESEARCHER:
    "Chercheur indépendant, sans inscription universitaire active : aucune vérification d'inscription universitaire. Vous renseignerez votre parcours, votre institution de rattachement et vos domaines de recherche.",
  TECH_HOLDER:
    "Vous présenterez votre technologie après avoir signé l'accord de confidentialité, dans votre espace.",
  RESEARCH_CENTER:
    "Votre laboratoire ou centre est enregistré en attente de vérification par l'équipe du Programme ; vous en devenez le responsable.",
  RESERVE_ENGINEER:
    "Réserve des ingénieurs du transfert technologique : candidature gratuite, uniquement en ligne. Préparez la lettre de recommandation de votre PME et vos pièces en PDF. Aucun score TOEFL n'est demandé à l'inscription.",
};

interface PublicInvitation {
  kind: "SUPERVISOR" | "RESEARCH_CENTER" | "INSTITUTION" | "PARRAIN";
  role: "PROFESSOR" | "RESEARCH_CENTER" | "INSTITUTION" | "PARRAIN";
  invitedName: string;
  emailHint: string;
  centerName: string | null;
  centerAcronym: string | null;
  organizationName: string | null;
  inviterName: string;
  problemTitle: string | null;
  guichetName: string | null;
  expiresAt: string;
}

export default function RegisterPage() {
  return (
    <Suspense>
      <Register />
    </Suspense>
  );
}

function Register() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("invitation");
  const isInstitutionNotice = ADMIN_ONLY_PROFILES.has((params.get("profil") ?? "").trim().toLowerCase());
  return (
    <Modal
      open={true}
      onClose={() => router.push("/")}
      title="Rejoindre le programme"
      description="Créez votre compte GCL selon votre profil."
      size="lg"
    >
      {token ? (
        <InvitationRegistration token={token} />
      ) : isInstitutionNotice ? (
        <InstitutionNotice />
      ) : (
        <StandardRegistration />
      )}
    </Modal>
  );
}

/** `?profil=institution` : pas d'inscription libre, les comptes sont ouverts par l'equipe du Programme. */
function InstitutionNotice() {
  return (
    <div className="space-y-6" data-testid="institution-notice">
      <h1 className="font-display text-2xl font-bold text-foreground">Espace « Institutions »</h1>
      <div className="flex items-start gap-3 rounded-xl bg-primary-50/60 p-4 text-sm text-foreground">
        <Landmark className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        <div className="min-w-0 space-y-2">
          <p>
            Les comptes des institutions (ministères, régulateurs, organismes et entreprises publics) sont créés par
            l&apos;équipe du Programme. La personne désignée par votre institution reçoit une invitation par e-mail avec son
            lien d&apos;inscription.
          </p>
          <p className="text-muted-foreground">
            Votre institution souhaite rejoindre la plateforme ? Écrivez à l&apos;équipe du Programme en précisant le nom de
            l&apos;institution, ainsi que le nom, la fonction et l&apos;adresse e-mail de la personne de contact.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        <Link href={contactHref("autre")}>
          <Button>Contacter l&apos;équipe du Programme</Button>
        </Link>
        <Link href="/inscription">
          <Button variant="outline">Créer un autre type de compte</Button>
        </Link>
      </div>
      <p className="text-sm text-muted-foreground">
        Déjà invité(e) ? Ouvrez le lien reçu par e-mail ou{" "}
        <Link href="/connexion" className="font-medium text-primary hover:underline">
          connectez-vous
        </Link>
        .
      </p>
    </div>
  );
}

function RegistrationDone({ active, institution }: { active?: boolean; institution?: boolean }) {
  const router = useRouter();
  // Retour demande avant l'inscription (ex. formulaire Elle Fournit 2027), conserve jusqu'a la connexion.
  const next = useSearchParams().get("next");
  const loginHref = next && next.startsWith("/") && !next.startsWith("//") ? `/connexion?next=${encodeURIComponent(next)}` : "/connexion";
  return (
    <div className="text-center">
      <CheckCircle2 className="mx-auto h-12 w-12 text-success" />
      <h1 className="mt-4 font-display text-2xl font-bold text-foreground">
        {active ? "Votre compte est prêt" : "Vérifiez votre boîte mail"}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {institution
          ? "Connectez-vous pour ouvrir l'espace de votre institution."
          : active
          ? "Connectez-vous pour consulter la demande qui vous a été adressée et y répondre."
          : "Un lien de confirmation vient de vous être envoyé. Cliquez dessus pour activer votre compte."}
      </p>
      <Button className="mt-8 w-full justify-center" onClick={() => router.push(loginHref)}>
        Aller à la connexion
      </Button>
    </div>
  );
}

function StandardRegistration() {
  const { push } = useToast();
  const initialRole = roleFromProfileParam(useSearchParams().get("profil"));
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors },
  } = useForm<RegisterInput>({ resolver: zodResolver(registerSchema), defaultValues: { role: initialRole } });
  // Etudiant : le compte n'est cree qu'au travers du parcours KYU (etape 1 : e-mail, telephone, mot de passe, politique de donnees).
  const role = watch("role");
  const isStudent = role === "STUDENT";
  const isHolder = role === "TECH_HOLDER";
  const isLab = role === "RESEARCH_CENTER";

  async function onSubmit(values: RegisterInput) {
    const organization = values.organization?.trim() ?? "";
    if (isLab && organization.length < 2) {
      setError("organization", { message: "Indiquez le nom du laboratoire ou du centre." });
      return;
    }
    // Champs d'organisation : uniquement pour les profils concernes, jamais vides (l'API refuse une chaine vide).
    const extra: Record<string, string> = {};
    if ((isHolder || isLab) && organization) extra.organization = organization;
    if (isLab && values.organizationAcronym?.trim()) extra.organizationAcronym = values.organizationAcronym.trim();
    if (isHolder && values.holderType) extra.holderType = values.holderType;
    if (isHolder && values.country?.trim()) extra.country = values.country.trim();
    setSubmitting(true);
    try {
      await apiClient.post("/auth/register", {
        email: values.email,
        password: values.password,
        fullName: values.fullName,
        ...(values.phone ? { phone: values.phone } : {}),
        role: values.role,
        acceptTerms: true,
        acceptPolicies: true,
        ...extra,
        altcha: await solveAltcha(),
      });
      setDone(true);
    } catch (error) {
      if (error instanceof ApiClientError) {
        push({ title: "Inscription impossible", description: error.message, variant: "error" });
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (done) return <RegistrationDone />;

  return (
    <div>
      <h1 className="font-display text-2xl font-bold text-foreground">Rejoindre le programme</h1>
      <p className="mt-2 text-sm text-muted-foreground">Créez votre compte GCL selon votre profil.</p>

      <div className="mt-8">
        <Label htmlFor="role">Je suis</Label>
        <Select id="role" {...register("role")}>
          {ROLE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </Select>
        {ROLE_HELP[role] && <HelpText>{ROLE_HELP[role]}</HelpText>}
        {FICHE_BY_ROLE[role] && (
          <HelpText>
            {role === "STUDENT"
              ? `Une fois votre inscription vérifiée, vous compléterez votre fiche d'enregistrement ${FICHE_BY_ROLE[role]} dans votre espace.`
              : `Après la création de votre compte, vous compléterez votre fiche d'enregistrement ${FICHE_BY_ROLE[role]} dans votre espace.`}
          </HelpText>
        )}
      </div>

      {isStudent ? (
        <div className="mt-5">
          <KyuRegisterForm />
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-5" noValidate>
          <div>
            <Label htmlFor="fullName">Nom complet</Label>
            <Input id="fullName" autoComplete="name" {...register("fullName")} />
            <FieldError message={errors.fullName?.message} />
          </div>

          <div>
            <Label htmlFor="email">Adresse email</Label>
            <Input id="email" type="email" autoComplete="email" {...register("email")} />
            <FieldError message={errors.email?.message} />
          </div>

          <div>
            <Label htmlFor="phone">Téléphone (optionnel)</Label>
            <Input id="phone" type="tel" autoComplete="tel" placeholder="+243 8xx xxx xxx" {...register("phone")} />
            <FieldError message={errors.phone?.message} />
          </div>

          {isLab && (
            <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_8rem]">
              <div className="min-w-0">
                <Label htmlFor="organization">Nom du laboratoire ou du centre</Label>
                <Input id="organization" autoComplete="organization" {...register("organization")} />
                <FieldError message={errors.organization?.message} />
              </div>
              <div className="min-w-0">
                <Label htmlFor="organizationAcronym">Sigle (optionnel)</Label>
                <Input id="organizationAcronym" {...register("organizationAcronym")} />
              </div>
            </div>
          )}

          {isHolder && (
            <>
              <div>
                <Label htmlFor="organization">Organisation (optionnel)</Label>
                <Input id="organization" autoComplete="organization" {...register("organization")} />
                <HelpText>Entreprise, université, centre de recherche ou agence que vous représentez.</HelpText>
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="min-w-0">
                  <Label htmlFor="holderType">Type d&apos;organisation (optionnel)</Label>
                  <Select id="holderType" {...register("holderType")}>
                    <option value="">Choisir…</option>
                    {HOLDER_TYPE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="min-w-0">
                  <Label htmlFor="country">Pays (optionnel)</Label>
                  <Input id="country" autoComplete="country-name" {...register("country")} />
                </div>
              </div>
            </>
          )}

          <div>
            <Label htmlFor="password">Mot de passe</Label>
            <Input id="password" type="password" autoComplete="new-password" {...register("password")} />
            <FieldError message={errors.password?.message} />
            <HelpText>12 caractères minimum, avec majuscule, minuscule, chiffre et caractère spécial.</HelpText>
          </div>

          <TermsConsent error={errors.acceptTerms?.message} {...register("acceptTerms")} />
          <PoliciesConsent error={errors.acceptPolicies?.message} {...register("acceptPolicies")} />

          <Button type="submit" className="w-full justify-center" size="lg" loading={submitting}>
            Créer mon compte
          </Button>
        </form>
      )}

      <p className="mt-8 text-center text-sm text-muted-foreground">
        Déjà inscrit ?{" "}
        <Link href="/connexion" className="font-medium text-primary hover:underline">
          Se connecter
        </Link>
      </p>
    </div>
  );
}

const INVITED_ROLE_LABEL = {
  PROFESSOR: "Encadreur (professeur)",
  RESEARCH_CENTER: "Centre de recherche",
  INSTITUTION: "Institution publique",
  PARRAIN: "Parrain (Collège des Parrains institutionnels)",
} as const;

/**
 * Inscription par lien d'invitation (encadreur, centre de recherche ou institution) : le role est impose,
 * l'adresse doit etre celle a laquelle l'invitation a ete envoyee ; le compte est actif d'emblee.
 * Institution (invitation de l'administration) : nom de l'institution pre-rempli, corrigeable.
 */
function InvitationRegistration({ token }: { token: string }) {
  const { push } = useToast();
  const router = useRouter();
  const { user } = useSession();
  const { data: invitation, isLoading, isError } = useQuery({
    queryKey: ["invitation", token],
    queryFn: async () => (await apiClient.get<PublicInvitation>(`/invitations/${encodeURIComponent(token)}`)).data ?? null,
    retry: false,
  });
  const [form, setForm] = useState<{
    fullName: string | null;
    organization: string | null;
    email: string;
    phone: string;
    password: string;
    acceptTerms: boolean;
    acceptPolicies: boolean;
  }>({
    fullName: null,
    organization: null,
    email: "",
    phone: "",
    password: "",
    acceptTerms: false,
    acceptPolicies: false,
  });
  const [submitting, setSubmitting] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [done, setDone] = useState(false);

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }

  if (isError || !invitation) {
    return (
      <div className="space-y-6" data-testid="invitation-invalid">
        <h1 className="font-display text-2xl font-bold text-foreground">Invitation invalide ou expirée</h1>
        <p className="text-sm text-muted-foreground">
          Ce lien a déjà été utilisé, a expiré (30 jours) ou a été remplacé. Demandez à la personne qui vous a invité de
          renouveler son invitation, ou créez un compte normalement.
        </p>
        <Link href="/inscription">
          <Button variant="outline">Créer un compte</Button>
        </Link>
      </div>
    );
  }

  const isInstitution = invitation.kind === "INSTITUTION";
  if (done) return <RegistrationDone active institution={isInstitution} />;

  const fullName = form.fullName ?? invitation.invitedName;
  const organization = form.organization ?? invitation.organizationName ?? "";
  const center = invitation.centerName ? `${invitation.centerName}${invitation.centerAcronym ? ` (${invitation.centerAcronym})` : ""}` : null;
  const subject = invitation.problemTitle ? ` sur la problématique « ${invitation.problemTitle} »` : "";
  const message = isInstitution
    ? `L'équipe du Programme vous invite à ouvrir l'espace « Institutions » de « ${invitation.organizationName ?? ""} ».`
    : invitation.kind === "SUPERVISOR"
      ? `${invitation.inviterName} vous a désigné(e) comme encadreur de son mémoire${subject}.`
      : invitation.guichetName
        ? `${invitation.inviterName} souhaite que son mémoire${subject} soit accueilli par le centre de recherche « ${center} ».`
        : `${invitation.inviterName} vous invite à représenter le centre de recherche « ${center} ».`;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    try {
      await apiClient.post("/auth/register", {
        email: form.email.trim().toLowerCase(),
        password: form.password,
        fullName: fullName.trim(),
        ...(form.phone.trim() ? { phone: form.phone.trim() } : {}),
        ...(isInstitution && organization.trim() ? { organization: organization.trim() } : {}),
        invitationToken: token,
        acceptTerms: true,
        acceptPolicies: true,
        altcha: await solveAltcha(),
      });
      setDone(true);
    } catch (error) {
      push({ title: "Inscription impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setSubmitting(false);
    }
  }

  async function acceptWithAccount() {
    setAccepting(true);
    try {
      await apiClient.post(`/invitations/${encodeURIComponent(token)}/accepter`);
      push({
        title: "Invitation acceptée",
        description: "Reconnectez-vous pour accéder à votre nouvel espace.",
        variant: "success",
      });
      await apiClient.post("/auth/logout").catch(() => undefined);
      router.push("/connexion");
    } catch (error) {
      push({ title: "Acceptation impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setAccepting(false);
    }
  }

  return (
    <div>
      <h1 className="font-display text-2xl font-bold text-foreground">Rejoindre la plateforme</h1>
      <div
        className="mt-4 flex items-start gap-3 rounded-xl bg-primary-50/60 p-4 text-sm text-foreground"
        data-testid="invitation-banner"
      >
        <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
        <div className="min-w-0 space-y-1">
          <p className="break-words">{message}</p>
          <p className="text-muted-foreground">
            {isInstitution
              ? "Créez votre compte pour déposer et suivre les verrous de votre institution et consulter les indicateurs agrégés du Programme."
              : "Créez votre compte pour consulter la demande et indiquer si vous acceptez de travailler sur ce mémoire."}
          </p>
        </div>
      </div>

      {user && (
        <div className="mt-4 rounded-xl border border-border p-4 text-sm">
          <p className="text-foreground">
            Vous êtes connecté(e) en tant que {user.email}. Si l&apos;invitation est adressée à cette adresse, acceptez-la avec
            votre compte.
          </p>
          <Button className="mt-3" variant="outline" onClick={acceptWithAccount} loading={accepting}>
            Accepter avec mon compte
          </Button>
        </div>
      )}

      <form onSubmit={submit} className="mt-6 space-y-5" noValidate>
        <div>
          <Label htmlFor="role">Profil</Label>
          <Select id="role" value={invitation.role} disabled>
            <option value={invitation.role}>{INVITED_ROLE_LABEL[invitation.role]}</option>
          </Select>
          <HelpText>Le profil est fixé par l&apos;invitation.</HelpText>
        </div>
        {isInstitution && (
          <div>
            <Label htmlFor="organization">Nom de l&apos;institution</Label>
            <Input
              id="organization"
              autoComplete="organization"
              value={organization}
              onChange={(e) => setForm((f) => ({ ...f, organization: e.target.value }))}
            />
            <HelpText>Pré-rempli d&apos;après l&apos;invitation ; corrigez-le si nécessaire.</HelpText>
          </div>
        )}
        <div>
          <Label htmlFor="fullName">Nom complet</Label>
          <Input id="fullName" autoComplete="name" value={fullName} onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))} />
        </div>
        <div>
          <Label htmlFor="email">Adresse email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
          />
          <HelpText>Utilisez l&apos;adresse à laquelle l&apos;invitation a été envoyée ({invitation.emailHint}).</HelpText>
        </div>
        <div>
          <Label htmlFor="phone">Téléphone (optionnel)</Label>
          <Input
            id="phone"
            type="tel"
            autoComplete="tel"
            placeholder="+243 8xx xxx xxx"
            value={form.phone}
            onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
          />
        </div>
        <div>
          <Label htmlFor="password">Mot de passe</Label>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            value={form.password}
            onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
          />
          <HelpText>12 caractères minimum, avec majuscule, minuscule, chiffre et caractère spécial.</HelpText>
        </div>
        <TermsConsent checked={form.acceptTerms} onChange={(e) => setForm((f) => ({ ...f, acceptTerms: e.target.checked }))} />
        <PoliciesConsent checked={form.acceptPolicies} onChange={(e) => setForm((f) => ({ ...f, acceptPolicies: e.target.checked }))} />
        <Button
          type="submit"
          className="w-full justify-center"
          size="lg"
          loading={submitting}
          disabled={
            fullName.trim().length < 2 ||
            (isInstitution && organization.trim().length < 2) ||
            !form.email.trim() ||
            form.password.length < 12 ||
            !form.acceptTerms ||
            !form.acceptPolicies
          }
        >
          Créer mon compte
        </Button>
      </form>

      <p className="mt-8 text-center text-sm text-muted-foreground">
        Déjà inscrit ?{" "}
        <Link href={`/connexion?next=${encodeURIComponent(`/inscription?invitation=${token}`)}`} className="font-medium text-primary hover:underline">
          Se connecter puis accepter
        </Link>
      </p>
    </div>
  );
}
