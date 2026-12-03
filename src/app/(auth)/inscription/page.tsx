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
import { MultiStepModal, type ModalStep } from "@/components/ui/multi-step-modal";
import { apiClient, errorMessage } from "@/lib/api-client";
import { solveAltcha } from "@/lib/altcha";
import { useToast } from "@/components/ui/toast";
import { useSession } from "@/hooks/use-session";
import { CheckCircle2, Landmark, MailCheck } from "lucide-react";
import { contactHref } from "@/lib/public-links";
import { KyuNotice, KyuRegisterDone, useKyuRegistration } from "@/components/kyu/kyu-register-form";
import { TermsConsent } from "@/components/auth/terms-consent";
import { PoliciesConsent } from "@/components/auth/policies-consent";
import {
  LAB_NAME_REQUIRED,
  STANDARD_STEP_FIELDS,
  invitationBody,
  invitationErrors,
  isInvitationRefused,
  isLabNameMissing,
  registerBody,
  roleFromProfileParam,
  withNext,
  type InvitationStep,
  type InvitationValues,
  type RegisterRole,
} from "@/components/auth/registration-logic";
import { COURRIEL_BRANCHE } from "@/components/public/service-notices";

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
  const params = useSearchParams();
  const token = params.get("invitation");
  const isInstitutionNotice = ADMIN_ONLY_PROFILES.has((params.get("profil") ?? "").trim().toLowerCase());
  if (token) return <InvitationRegistration token={token} />;
  if (isInstitutionNotice) return <InstitutionNotice />;
  return <StandardRegistration />;
}

/** `?profil=institution` : pas d'inscription libre, les comptes sont ouverts par l'equipe du Programme. */
function InstitutionNotice() {
  const router = useRouter();
  return (
    <Modal open={true} onClose={() => router.push("/")} title="Espace « Institutions »" size="lg">
      <div className="space-y-6" data-testid="institution-notice">
        <div className="flex items-start gap-3 rounded-xl bg-primary-50/60 p-4 text-sm text-foreground">
          <Landmark className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0 space-y-2">
            {COURRIEL_BRANCHE ? (
              <p>
                Les comptes des institutions (ministères, régulateurs, organismes et entreprises publics) sont créés par
                l&apos;équipe du Programme. La personne désignée par votre institution reçoit une invitation par e-mail avec son
                lien d&apos;inscription.
              </p>
            ) : (
              <p>
                Les comptes des institutions (ministères, régulateurs, organismes et entreprises publics) sont créés par
                l&apos;équipe du Programme, sur invitation. L&apos;envoi de courriels n&apos;est pas encore actif : l&apos;invitation
                ne peut pas parvenir par e-mail, contactez l&apos;équipe du Programme.
              </p>
            )}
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
    </Modal>
  );
}

/** Ecran de fin d'inscription (le titre est porte par la modale). */
function RegistrationDone({ active, institution }: { active?: boolean; institution?: boolean }) {
  const router = useRouter();
  // Retour demande avant l'inscription (ex. formulaire Elle Fournit 2027), conserve jusqu'a la connexion.
  const next = useSearchParams().get("next");
  return (
    <div className="text-center">
      <CheckCircle2 className="mx-auto h-12 w-12 text-success" />
      <p className="mt-4 text-sm text-muted-foreground">
        {institution
          ? "Connectez-vous pour ouvrir l'espace de votre institution."
          : active
            ? "Connectez-vous pour consulter la demande qui vous a été adressée et y répondre."
            : COURRIEL_BRANCHE
              ? "Un lien de confirmation vient de vous être envoyé. Cliquez dessus pour activer votre compte."
              : "L'envoi de courriels n'est pas encore actif : vous ne recevrez pas de lien de confirmation. Connectez-vous avec votre adresse et votre mot de passe : la connexion active votre compte."}
      </p>
      <Button className="mt-8 w-full justify-center" onClick={() => router.push(withNext("/connexion", next))}>
        Aller à la connexion
      </Button>
    </div>
  );
}

const doneTitle = (active?: boolean) =>
  active ? "Votre compte est prêt" : COURRIEL_BRANCHE ? "Vérifiez votre boîte mail" : "Inscription enregistrée";

/**
 * Inscription libre en modale a etapes : profil, identite, puis mot de passe et accords. Profil « Étudiant » : le
 * compte n'est cree qu'au travers du parcours KYU (e-mail, telephone, mot de passe, politique de donnees).
 */
function StandardRegistration() {
  const { push } = useToast();
  const router = useRouter();
  const initialRole = roleFromProfileParam(useSearchParams().get("profil"));
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const kyu = useKyuRegistration();

  const {
    register,
    handleSubmit,
    watch,
    trigger,
    getValues,
    setError,
    formState: { errors },
  } = useForm<RegisterInput>({ resolver: zodResolver(registerSchema), defaultValues: { role: initialRole } });
  const role = watch("role");
  const isStudent = role === "STUDENT";
  const isHolder = role === "TECH_HOLDER";
  const isLab = role === "RESEARCH_CENTER";

  function checkLabName(): boolean {
    if (!isLabNameMissing(getValues("role"), getValues("organization"))) return true;
    setError("organization", { message: LAB_NAME_REQUIRED }, { shouldFocus: true });
    return false;
  }

  async function send(values: RegisterInput) {
    if (!checkLabName()) return;
    setSubmitting(true);
    try {
      await apiClient.post("/auth/register", { ...registerBody(values), altcha: await solveAltcha() });
      setDone(true);
    } catch (error) {
      push({ title: "Inscription impossible", description: errorMessage(error), variant: "error" });
    } finally {
      setSubmitting(false);
    }
  }

  const profileStep: ModalStep = {
    id: "profil",
    label: "Profil",
    content: (
      <div className="space-y-5">
        <div>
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
        {isStudent && <KyuNotice />}
        <p className="text-center text-sm text-muted-foreground">
          Déjà inscrit ?{" "}
          <Link href="/connexion" className="font-medium text-primary hover:underline">
            Se connecter
          </Link>
        </p>
      </div>
    ),
  };

  const standardSteps: ModalStep[] = [
    {
      id: "identite",
      label: "Identité",
      validate: async () => (await trigger(STANDARD_STEP_FIELDS.identite, { shouldFocus: true })) && checkLabName(),
      content: (
        <div className="space-y-5">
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
                <FieldError message={errors.organizationAcronym?.message} />
              </div>
            </div>
          )}

          {isHolder && (
            <>
              <div>
                <Label htmlFor="organization">Organisation (optionnel)</Label>
                <Input id="organization" autoComplete="organization" {...register("organization")} />
                <FieldError message={errors.organization?.message} />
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
                  <FieldError message={errors.holderType?.message} />
                </div>
                <div className="min-w-0">
                  <Label htmlFor="country">Pays (optionnel)</Label>
                  <Input id="country" autoComplete="country-name" {...register("country")} />
                  <FieldError message={errors.country?.message} />
                </div>
              </div>
            </>
          )}
        </div>
      ),
    },
    {
      id: "securite",
      label: "Mot de passe et accords",
      validate: () => trigger(STANDARD_STEP_FIELDS.securite, { shouldFocus: true }),
      content: (
        <div className="space-y-5">
          <div>
            <Label htmlFor="password">Mot de passe</Label>
            <Input id="password" type="password" autoComplete="new-password" {...register("password")} />
            <FieldError message={errors.password?.message} />
            <HelpText>12 caractères minimum, avec majuscule, minuscule, chiffre et caractère spécial.</HelpText>
          </div>

          <TermsConsent error={errors.acceptTerms?.message} {...register("acceptTerms")} />
          <PoliciesConsent error={errors.acceptPolicies?.message} {...register("acceptPolicies")} />
        </div>
      ),
    },
  ];

  const submitStandard = handleSubmit(send, () =>
    push({ title: "Formulaire incomplet", description: "Vérifiez les champs signalés, y compris aux étapes précédentes.", variant: "warning" }),
  );

  const finished = isStudent ? kyu.doneEmail !== null : done;
  let success: React.ReactNode;
  if (finished) success = isStudent && kyu.doneEmail ? <KyuRegisterDone email={kyu.doneEmail} /> : <RegistrationDone />;

  return (
    <MultiStepModal
      open={true}
      onClose={() => router.push("/")}
      title={finished ? doneTitle() : "Rejoindre le programme"}
      description={finished ? undefined : "Créez votre compte GCL selon votre profil."}
      size="lg"
      steps={[profileStep, ...(isStudent ? kyu.steps : standardSteps)]}
      onSubmit={isStudent ? kyu.submit : () => submitStandard()}
      submitLabel="Créer mon compte"
      submitting={isStudent ? kyu.submitting : submitting}
      success={success}
    />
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
  const { data: invitation, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["invitation", token],
    queryFn: async () => (await apiClient.get<PublicInvitation>(`/invitations/${encodeURIComponent(token)}`)).data ?? null,
    retry: false,
  });
  const [form, setForm] = useState<
    Omit<InvitationValues, "fullName" | "organization"> & { fullName: string | null; organization: string | null }
  >({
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
  // Les erreurs d'une etape ne s'affichent qu'apres une premiere tentative de la quitter, puis suivent la saisie.
  const [checked, setChecked] = useState<Record<InvitationStep, boolean>>({ identite: false, securite: false });
  const close = () => router.push("/");

  if (isLoading) {
    return (
      <Modal open={true} onClose={close} title="Rejoindre la plateforme" size="lg">
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      </Modal>
    );
  }

  if (isError && isInvitationRefused(error)) {
    return (
      <Modal open={true} onClose={close} title="Invitation invalide ou expirée" size="lg">
        <div className="space-y-6" data-testid="invitation-invalid">
          <p className="text-sm text-muted-foreground">
            Ce lien a déjà été utilisé, a expiré (30 jours) ou a été remplacé. Demandez à la personne qui vous a invité de
            renouveler son invitation, ou créez un compte normalement.
          </p>
          <Link href="/inscription">
            <Button variant="outline">Créer un compte</Button>
          </Link>
        </div>
      </Modal>
    );
  }

  // Panne (réseau, serveur, trop de demandes) : le lien n'est pas en cause, on propose de réessayer.
  if (!invitation) {
    return (
      <Modal open={true} onClose={close} title="Invitation impossible à vérifier" size="lg">
        <div className="space-y-6" data-testid="invitation-indisponible">
          <p role="alert" className="text-sm text-muted-foreground">
            Votre invitation n&apos;a pas pu être lue pour le moment. Cela ne signifie pas qu&apos;elle est invalide : réessayez
            dans un instant. {errorMessage(error, "")}
          </p>
          <Button type="button" onClick={() => void refetch()}>
            Réessayer
          </Button>
        </div>
      </Modal>
    );
  }

  const isInstitution = invitation.kind === "INSTITUTION";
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

  const values: InvitationValues = { ...form, fullName, organization };
  const errors = {
    ...(checked.identite ? invitationErrors("identite", values, isInstitution) : {}),
    ...(checked.securite ? invitationErrors("securite", values, isInstitution) : {}),
  };

  function validateStep(step: InvitationStep): boolean {
    setChecked((c) => ({ ...c, [step]: true }));
    return Object.keys(invitationErrors(step, values, isInstitution)).length === 0;
  }

  async function submit() {
    setSubmitting(true);
    try {
      await apiClient.post("/auth/register", { ...invitationBody(values, token, isInstitution), altcha: await solveAltcha() });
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

  const steps: ModalStep[] = [
    {
      id: "identite",
      label: "Identité",
      validate: () => validateStep("identite"),
      content: (
        <div className="space-y-5">
          <div className="flex items-start gap-3 rounded-xl bg-primary-50/60 p-4 text-sm text-foreground" data-testid="invitation-banner">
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
            <div className="rounded-xl border border-border p-4 text-sm">
              <p className="text-foreground">
                Vous êtes connecté(e) en tant que {user.email}. Si l&apos;invitation est adressée à cette adresse, acceptez-la avec
                votre compte.
              </p>
              <Button type="button" className="mt-3" variant="outline" onClick={acceptWithAccount} loading={accepting}>
                Accepter avec mon compte
              </Button>
            </div>
          )}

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
                aria-invalid={errors.organization ? true : undefined}
                value={organization}
                onChange={(e) => setForm((f) => ({ ...f, organization: e.target.value }))}
              />
              <FieldError message={errors.organization} />
              <HelpText>Pré-rempli d&apos;après l&apos;invitation ; corrigez-le si nécessaire.</HelpText>
            </div>
          )}
          <div>
            <Label htmlFor="fullName">Nom complet</Label>
            <Input
              id="fullName"
              autoComplete="name"
              aria-invalid={errors.fullName ? true : undefined}
              value={fullName}
              onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
            />
            <FieldError message={errors.fullName} />
          </div>
          <div>
            <Label htmlFor="email">Adresse email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              aria-invalid={errors.email ? true : undefined}
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            />
            <FieldError message={errors.email} />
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

          <p className="text-center text-sm text-muted-foreground">
            Déjà inscrit ?{" "}
            <Link href={withNext("/connexion", `/inscription?invitation=${token}`)} className="font-medium text-primary hover:underline">
              Se connecter puis accepter
            </Link>
          </p>
        </div>
      ),
    },
    {
      id: "securite",
      label: "Mot de passe et accords",
      validate: () => validateStep("securite"),
      content: (
        <div className="space-y-5">
          <div>
            <Label htmlFor="password">Mot de passe</Label>
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              aria-invalid={errors.password ? true : undefined}
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
            />
            <FieldError message={errors.password} />
            <HelpText>12 caractères minimum, avec majuscule, minuscule, chiffre et caractère spécial.</HelpText>
          </div>
          <TermsConsent
            error={errors.acceptTerms}
            checked={form.acceptTerms}
            onChange={(e) => setForm((f) => ({ ...f, acceptTerms: e.target.checked }))}
          />
          <PoliciesConsent
            error={errors.acceptPolicies}
            checked={form.acceptPolicies}
            onChange={(e) => setForm((f) => ({ ...f, acceptPolicies: e.target.checked }))}
          />
        </div>
      ),
    },
  ];

  return (
    <MultiStepModal
      open={true}
      onClose={close}
      title={done ? doneTitle(true) : "Rejoindre la plateforme"}
      size="lg"
      steps={steps}
      onSubmit={submit}
      submitLabel="Créer mon compte"
      submitting={submitting}
      success={done ? <RegistrationDone active institution={isInstitution} /> : undefined}
    />
  );
}
