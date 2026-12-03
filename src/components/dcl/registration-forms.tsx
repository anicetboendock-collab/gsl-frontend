"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient, ApiClientError, errorMessage } from "@/lib/api-client";
import { solveAltcha } from "@/lib/altcha";
import { useSession } from "@/hooks/use-session";
import {
  DCL_BASE,
  DCL_DATA_EMAIL,
  RESPONSABILITES,
  TRADITION_META,
  codeNotice,
  type EgliseResume,
  type Tradition,
} from "@/lib/dcl";
import {
  DATA_CONSENT_MESSAGE,
  accountConsentSchema,
  accountSchema,
  communitySchema,
  dataConsentSchema,
  fideleCommunitySchema,
  fideleProfileSchema,
  phoneSchema,
  representativeSchema,
  zodErrors,
  type Errors,
} from "@/lib/dcl-forms";
import { Button } from "@/components/ui/button";
import { FieldError, Input, Select, Textarea } from "@/components/ui/form-fields";
import { MultiStepModal } from "@/components/ui/multi-step-modal";
import { TermsConsent } from "@/components/auth/terms-consent";
import { PoliciesConsent } from "@/components/auth/policies-consent";
import { ErrorNote, Field, Loading, checkboxClass } from "@/components/dcl/ui";
import { AnnexError } from "@/components/admin-programme/kit";

const SESSION_PENDING = "Vérification de votre session en cours : patientez un instant.";

const SMS_ERRORS: Record<string, string> = {
  TELEPHONE_NON_CONFIRME: "Téléphone non confirmé : demandez un code par SMS.",
  CODE_SMS_INVALIDE: "Code SMS incorrect.",
};

function friendly(error: unknown): string {
  if (error instanceof ApiClientError) {
    if (error.status === 409) return error.message || "Ce numéro ou cette adresse a déjà un compte.";
    return SMS_ERRORS[error.code] ?? error.message;
  }
  return errorMessage(error);
}

const invalid = (message: string | undefined) => (message ? true : undefined);

function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-lg bg-danger/10 p-3 text-sm text-danger">
      {message}
    </p>
  );
}

/** Envoi du code de confirmation du téléphone (POST /dcl/inscription/telephone). */
function PhoneConfirm({
  phone,
  setPhone,
  code,
  setCode,
  id,
  errors,
}: {
  phone: string;
  setPhone: (v: string) => void;
  code: string;
  setCode: (v: string) => void;
  id: string;
  errors: Errors;
}) {
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true);
    setInfo(null);
    try {
      const res = await apiClient.post<{ demoCode?: string }>("/dcl/inscription/telephone", { telephone: phone });
      // Aucun fournisseur de SMS n'est branché : un code affiché à l'écran n'est jamais présenté comme un SMS envoyé.
      setInfo(
        res.data?.demoCode
          ? `Mode démonstration : aucun SMS n'est envoyé par ce serveur. Code de démonstration : ${res.data.demoCode}.`
          : "Code demandé : saisissez le code reçu par SMS.",
      );
    } catch (error) {
      setInfo(friendly(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Téléphone" htmlFor={`${id}-tel`} hint="Un numéro, un compte. Confirmé par un code à usage unique." error={errors.telephone}>
        <div className="flex flex-wrap gap-2">
          <Input
            id={`${id}-tel`}
            className="min-w-0 flex-1"
            required
            autoComplete="tel"
            aria-invalid={invalid(errors.telephone)}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+243 8x xxx xxxx"
          />
          <Button type="button" variant="outline" onClick={send} loading={busy} disabled={phone.length < 9}>
            Recevoir le code
          </Button>
        </div>
      </Field>
      <Field label="Code reçu par SMS" htmlFor={`${id}-code`} error={errors.codeSms}>
        <Input id={`${id}-code`} required inputMode="numeric" maxLength={6} aria-invalid={invalid(errors.codeSms)} value={code} onChange={(e) => setCode(e.target.value)} />
      </Field>
      {info && (
        <p role="status" className="text-sm text-muted-foreground sm:col-span-2">
          {info}
        </p>
      )}
    </div>
  );
}

/** Page d'inscription : la modale s'ouvre d'emblée ; la saisie est conservée si on la ferme puis la rouvre. */
function Launcher({ label, onOpen }: { label: string; onOpen: () => void }) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Le formulaire s&apos;ouvre dans une fenêtre. Si vous la fermez, rouvrez-le avec le bouton ci-dessous : votre saisie est conservée tant que vous restez sur
        cette page.
      </p>
      <Button type="button" size="lg" onClick={onOpen}>
        {label}
      </Button>
    </div>
  );
}

// --- Fidele -----------------------------------------------------------------------------------------------

export function FideleRegistrationForm({ tradition: initial }: { tradition: Tradition }) {
  const { user, isLoading: sessionLoading } = useSession();
  const [tradition, setTradition] = useState<Tradition>(initial);
  const meta = TRADITION_META[tradition];
  const [search, setSearch] = useState("");
  const [egliseId, setEgliseId] = useState<string>("");
  const [nonPartenaire, setNonPartenaire] = useState("");
  const [form, setForm] = useState({
    nom: "",
    postnom: "",
    prenom: "",
    sexe: "F",
    anneeNaissance: "",
    commune: "",
    ville: "",
    membreDepuisAnnee: "",
    responsabilite: "MEMBRE_SIMPLE",
    responsabiliteAutre: "",
    profession: "",
    email: "",
    password: "",
  });
  const [departements, setDepartements] = useState<string[]>([]);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [consent, setConsent] = useState(false);
  const [terms, setTerms] = useState(false);
  const [policies, setPolicies] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [open, setOpen] = useState(true);

  const eglises = useQuery({
    queryKey: ["dcl", "eglises", tradition],
    queryFn: async () => (await apiClient.get<EgliseResume[]>(`/dcl/eglises?tradition=${tradition}`)).data ?? [],
  });
  const deps = useQuery({
    queryKey: ["dcl", "departements", tradition],
    queryFn: async () => (await apiClient.get<{ id: string; libelle: string }[]>(`/dcl/departements?tradition=${tradition}`)).data ?? [],
  });
  const filtered = useMemo(
    () => (eglises.data ?? []).filter((e) => !search || `${e.nom} ${e.ville}`.toLowerCase().includes(search.toLowerCase())),
    [eglises.data, search],
  );
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const check = (found: Errors) => {
    setErrors(found);
    return Object.keys(found).length === 0;
  };
  const validateContact = () => {
    if (sessionLoading) return check({ session: SESSION_PENDING });
    return check({
      ...zodErrors(phoneSchema, { telephone: phone, codeSms: code }),
      ...(user ? {} : zodErrors(accountSchema, { email: form.email, password: form.password })),
    });
  };
  const validateConsent = () =>
    check({ ...zodErrors(dataConsentSchema, { consent }), ...(user ? {} : zodErrors(accountConsentSchema, { terms, policies })) });

  async function submit() {
    setError(null);
    if (!consent) return setError(DATA_CONSENT_MESSAGE);
    setBusy(true);
    const body: Record<string, unknown> = {
      tradition,
      egliseId: egliseId || null,
      egliseNonPartenaire: egliseId ? "" : nonPartenaire,
      nom: form.nom,
      postnom: form.postnom,
      prenom: form.prenom,
      sexe: form.sexe,
      anneeNaissance: Number(form.anneeNaissance),
      telephone: phone,
      codeSms: code,
      commune: form.commune,
      ville: form.ville,
      membreDepuisAnnee: Number(form.membreDepuisAnnee),
      responsabilite: form.responsabilite,
      responsabiliteAutre: form.responsabiliteAutre,
      departements,
      profession: form.profession,
      consentementDonnees: consent,
    };
    try {
      if (user) {
        await apiClient.post("/dcl/moi/rejoindre", body);
      } else {
        const altcha = await solveAltcha().catch(() => "");
        await apiClient.post("/dcl/inscription", { ...body, email: form.email, password: form.password, acceptTerms: terms, acceptPolicies: policies, altcha });
      }
      setDone(true);
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  }

  const success = (
    <div role="status" className="rounded-lg bg-success/10 p-6">
      <p className="font-display text-xl font-semibold text-foreground">Bienvenue ! Votre compte est actif.</p>
      <p className="mt-2 text-foreground/90">
        Pour déposer un projet, vous aurez besoin du code de {meta.votreEglise} : demandez-le à {meta.votreResponsable} ou à l&apos;Ambassadeur GCL.
      </p>
      <Link
        href={user ? `${DCL_BASE}/espace` : `/connexion?next=${encodeURIComponent(`${DCL_BASE}/espace`)}`}
        className="mt-4 inline-flex font-semibold text-primary underline-offset-4 hover:underline"
      >
        {user ? "Ouvrir mon tableau de bord" : "Me connecter à mon tableau de bord"}
      </Link>
    </div>
  );

  const communityStep = (
    <fieldset className="space-y-4">
      <legend className="sr-only">Ma sous-entrée et ma communauté</legend>
      <Field label="Sous-entrée" htmlFor="dcl-tradition">
        <Select
          id="dcl-tradition"
          value={tradition}
          onChange={(e) => {
            setTradition(e.target.value as Tradition);
            setEgliseId("");
            setDepartements([]);
          }}
        >
          {Object.values(TRADITION_META).map((t) => (
            <option key={t.tradition} value={t.tradition}>
              {t.numero}. {t.sousEntree}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Rechercher ma communauté (nom ou ville)" htmlFor="dcl-search">
        <Input id="dcl-search" value={search} onChange={(e) => setSearch(e.target.value)} />
      </Field>
      <ErrorNote error={eglises.error} onRetry={() => void eglises.refetch()} />
      <div className="max-h-52 space-y-1 overflow-y-auto rounded-lg border border-border p-2" role="radiogroup" aria-label="Communauté">
        {eglises.isLoading && <Loading className="h-16" />}
        {filtered.map((e) => (
          <label key={e.id} className="flex cursor-pointer items-start gap-2 rounded-md p-2 text-sm hover:bg-surface-muted">
            <input type="radio" name="eglise" className={checkboxClass} checked={egliseId === e.id} onChange={() => setEgliseId(e.id)} />
            <span>
              <span className="font-medium">{e.nom}</span> · {e.denomination}, {e.ville}
            </span>
          </label>
        ))}
        <label className="flex cursor-pointer items-start gap-2 rounded-md p-2 text-sm hover:bg-surface-muted">
          <input type="radio" name="eglise" className={checkboxClass} checked={egliseId === ""} onChange={() => setEgliseId("")} />
          <span>Ma communauté n&apos;est pas encore partenaire</span>
        </label>
      </div>
      {egliseId === "" && (
        <Field label="Nom de ma communauté" htmlFor="dcl-nonpart" error={errors.egliseNonPartenaire}>
          <Input id="dcl-nonpart" aria-invalid={invalid(errors.egliseNonPartenaire)} value={nonPartenaire} onChange={(e) => setNonPartenaire(e.target.value)} />
        </Field>
      )}
    </fieldset>
  );

  const profileStep = (
    <fieldset className="grid gap-4 sm:grid-cols-3">
      <legend className="sr-only">Ma fiche</legend>
      <Field label="Nom" htmlFor="dcl-nom" error={errors.nom}>
        <Input id="dcl-nom" required aria-invalid={invalid(errors.nom)} value={form.nom} onChange={set("nom")} />
      </Field>
      <Field label="Post-nom" htmlFor="dcl-postnom">
        <Input id="dcl-postnom" value={form.postnom} onChange={set("postnom")} />
      </Field>
      <Field label="Prénom" htmlFor="dcl-prenom">
        <Input id="dcl-prenom" value={form.prenom} onChange={set("prenom")} />
      </Field>
      <Field label="Sexe" htmlFor="dcl-sexe">
        <Select id="dcl-sexe" value={form.sexe} onChange={set("sexe")}>
          <option value="F">Femme</option>
          <option value="M">Homme</option>
        </Select>
      </Field>
      <Field label="Année de naissance" htmlFor="dcl-an" error={errors.anneeNaissance}>
        <Input id="dcl-an" required inputMode="numeric" aria-invalid={invalid(errors.anneeNaissance)} value={form.anneeNaissance} onChange={set("anneeNaissance")} />
      </Field>
      <Field label="Membre de cette communauté depuis (année)" htmlFor="dcl-depuis" error={errors.membreDepuisAnnee}>
        <Input id="dcl-depuis" required inputMode="numeric" aria-invalid={invalid(errors.membreDepuisAnnee)} value={form.membreDepuisAnnee} onChange={set("membreDepuisAnnee")} />
      </Field>
      <Field label="Commune" htmlFor="dcl-commune" error={errors.commune}>
        <Input id="dcl-commune" required aria-invalid={invalid(errors.commune)} value={form.commune} onChange={set("commune")} />
      </Field>
      <Field label="Ville" htmlFor="dcl-ville" error={errors.ville}>
        <Input id="dcl-ville" required aria-invalid={invalid(errors.ville)} value={form.ville} onChange={set("ville")} />
      </Field>
      <Field label="Profession ou activité actuelle" htmlFor="dcl-prof">
        <Input id="dcl-prof" value={form.profession} onChange={set("profession")} />
      </Field>
      <Field label="Responsabilité dans la communauté" htmlFor="dcl-resp" className="sm:col-span-2">
        <Select id="dcl-resp" value={form.responsabilite} onChange={set("responsabilite")}>
          {RESPONSABILITES.map((r) => (
            <option key={r.value} value={r.value}>
              {r.label}
            </option>
          ))}
        </Select>
      </Field>
      {form.responsabilite === "AUTRE" && (
        <Field label="À préciser" htmlFor="dcl-resp-autre" error={errors.responsabiliteAutre}>
          <Input id="dcl-resp-autre" aria-invalid={invalid(errors.responsabiliteAutre)} value={form.responsabiliteAutre} onChange={set("responsabiliteAutre")} />
        </Field>
      )}
      <div className="sm:col-span-3">
        <p className="mb-1.5 text-sm font-medium">Département(s) ou ministère(s) ({meta.sousEntree})</p>
        <AnnexError query={deps} message="La liste des départements n'a pas pu être chargée." className="mb-1.5" />
        <div className="flex flex-wrap gap-2">
          {(deps.data ?? []).map((d) => (
            <label key={d.id} className="flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-sm">
              <input
                type="checkbox"
                className="h-4 w-4 accent-primary"
                checked={departements.includes(d.id)}
                onChange={(e) => setDepartements((cur) => (e.target.checked ? [...cur, d.id] : cur.filter((x) => x !== d.id)))}
              />
              {d.libelle}
            </label>
          ))}
        </div>
      </div>
    </fieldset>
  );

  const contactStep = (
    <fieldset className="space-y-4">
      <legend className="sr-only">Mon téléphone et mon compte</legend>
      <PhoneConfirm id="dcl-fidele" phone={phone} setPhone={setPhone} code={code} setCode={setCode} errors={errors} />
      {!user && !sessionLoading && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Adresse e-mail (connexion)" htmlFor="dcl-email" error={errors.email}>
            <Input id="dcl-email" type="email" required autoComplete="email" aria-invalid={invalid(errors.email)} value={form.email} onChange={set("email")} />
          </Field>
          <Field label="Mot de passe" htmlFor="dcl-pwd" hint="12 caractères au moins : minuscule, majuscule, chiffre et caractère spécial." error={errors.password}>
            <Input id="dcl-pwd" type="password" required autoComplete="new-password" aria-invalid={invalid(errors.password)} value={form.password} onChange={set("password")} />
          </Field>
        </div>
      )}
      <FieldError message={errors.session} />
      {user && <p className="text-sm text-muted-foreground">Vous êtes connecté : votre fiche de fidèle sera rattachée à votre compte ({user.email}).</p>}
    </fieldset>
  );

  const consentStep = (
    <div className="space-y-3">
      <label className="flex items-start gap-2 text-sm">
        <input id="dcl-consent" type="checkbox" className={checkboxClass} aria-invalid={invalid(errors.consent)} checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>
          J&apos;accepte que mes données personnelles, y compris mon appartenance à une communauté de foi (donnée religieuse sensible),
          soient traitées pour le parcours « Foi et Prospérité ». Responsable du traitement : l&apos;Incubateur Génération Contenu Local
          (IGCL-ASBL), {DCL_DATA_EMAIL}.
        </span>
      </label>
      <FieldError message={errors.consent} />
      {!user && <TermsConsent checked={terms} error={errors.terms} onChange={(e) => setTerms(e.target.checked)} />}
      {!user && <PoliciesConsent checked={policies} error={errors.policies} onChange={(e) => setPolicies(e.target.checked)} />}
      <p className="text-sm text-muted-foreground">{codeNotice(tradition)}</p>
      <FormError message={error} />
    </div>
  );

  return (
    <>
      {done ? <div className="max-w-2xl">{success}</div> : <Launcher label="Ouvrir le formulaire d'inscription" onOpen={() => setOpen(true)} />}
      <MultiStepModal
        open={open}
        onClose={() => setOpen(false)}
        title={`Inscription du fidèle · ${meta.sousEntree}`}
        size="lg"
        submitLabel="Je m'inscris"
        submitting={busy}
        success={done ? success : undefined}
        onSubmit={submit}
        steps={[
          { id: "communaute", label: "Ma communauté", validate: () => check(zodErrors(fideleCommunitySchema, { egliseId, egliseNonPartenaire: nonPartenaire })), content: communityStep },
          { id: "fiche", label: "Ma fiche", validate: () => check(zodErrors(fideleProfileSchema, form)), content: profileStep },
          { id: "compte", label: "Téléphone et compte", validate: validateContact, content: contactStep },
          { id: "consentement", label: "Consentement", validate: validateConsent, content: consentStep },
        ]}
      />
    </>
  );
}

// --- Communaute ----------------------------------------------------------------------------------------------

export function CommunityRegistrationForm({ tradition: initial }: { tradition: Tradition }) {
  const { user, isLoading: sessionLoading } = useSession();
  const [tradition, setTradition] = useState<Tradition>(initial);
  const meta = TRADITION_META[tradition];
  const [f, setF] = useState({
    nom: "",
    denomination: "",
    ville: "",
    commune: "",
    adresse: "",
    telephone: "",
    courriel: "",
    fuseauHoraire: "Africa/Kinshasa",
    pasteurResponsable: "",
    referent: "",
    tresorier: "",
    compteurExterne: "",
    fondsBanque: "",
    fondsMobileRef: "",
    activites: "",
    fullName: "",
    email: "",
    password: "",
  });
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [terms, setTerms] = useState(false);
  const [policies, setPolicies] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [open, setOpen] = useState(true);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));

  const check = (found: Errors) => {
    setErrors(found);
    return Object.keys(found).length === 0;
  };
  const validateAccount = () => {
    if (sessionLoading) return check({ session: SESSION_PENDING });
    if (user) return check({});
    return check({
      ...zodErrors(representativeSchema, { fullName: f.fullName, email: f.email, password: f.password }),
      ...zodErrors(phoneSchema, { telephone: phone, codeSms: code }),
      ...zodErrors(accountConsentSchema, { terms, policies }),
    });
  };

  async function submit() {
    setError(null);
    setBusy(true);
    const church = {
      tradition,
      nom: f.nom,
      denomination: f.denomination,
      ville: f.ville,
      commune: f.commune,
      adresse: f.adresse,
      telephone: f.telephone,
      courriel: f.courriel,
      fuseauHoraire: f.fuseauHoraire,
      pasteurResponsable: f.pasteurResponsable,
      referent: f.referent,
      tresorier: f.tresorier,
      compteurExterne: f.compteurExterne,
      fondsBanque: f.fondsBanque,
      fondsMobileRef: f.fondsMobileRef,
      activitesExclues: f.activites.split("\n").map((a) => a.trim()).filter(Boolean),
    };
    try {
      if (user) {
        await apiClient.post("/dcl/communautes", church);
      } else {
        const altcha = await solveAltcha().catch(() => "");
        await apiClient.post("/dcl/communautes/inscription", {
          ...church,
          fullName: f.fullName,
          email: f.email,
          password: f.password,
          telephoneCompte: phone,
          codeSms: code,
          acceptTerms: terms,
          acceptPolicies: policies,
          altcha,
        });
      }
      setDone(true);
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  }

  const success = (
    <div role="status" className="rounded-lg bg-success/10 p-6">
      <p className="font-display text-xl font-semibold text-foreground">Votre demande est enregistrée.</p>
      <p className="mt-2 text-foreground/90">
        Après vérification par l&apos;Incubateur, votre communauté reçoit son code et apparaît dans la liste des communautés partenaires.
      </p>
      <Link
        href={user ? `${DCL_BASE}/communaute` : `/connexion?next=${encodeURIComponent(`${DCL_BASE}/communaute`)}`}
        className="mt-4 inline-flex font-semibold text-primary underline-offset-4 hover:underline"
      >
        Ouvrir le tableau de bord de la communauté
      </Link>
    </div>
  );

  const churchStep = (
    <fieldset className="grid gap-4 sm:grid-cols-2">
      <legend className="sr-only">La communauté</legend>
      <Field label="Sous-entrée" htmlFor="c-trad" className="sm:col-span-2">
        <Select id="c-trad" value={tradition} onChange={(e) => setTradition(e.target.value as Tradition)}>
          {Object.values(TRADITION_META).map((t) => (
            <option key={t.tradition} value={t.tradition}>
              {t.numero}. {t.sousEntree}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={`Nom (${meta.eglise})`} htmlFor="c-nom" error={errors.nom}>
        <Input id="c-nom" required aria-invalid={invalid(errors.nom)} value={f.nom} onChange={set("nom")} />
      </Field>
      <Field label="Dénomination" htmlFor="c-den" error={errors.denomination}>
        <Input id="c-den" required aria-invalid={invalid(errors.denomination)} value={f.denomination} onChange={set("denomination")} />
      </Field>
      <Field label="Ville" htmlFor="c-ville" error={errors.ville}>
        <Input id="c-ville" required aria-invalid={invalid(errors.ville)} value={f.ville} onChange={set("ville")} />
      </Field>
      <Field label="Commune" htmlFor="c-commune">
        <Input id="c-commune" value={f.commune} onChange={set("commune")} />
      </Field>
      <Field label="Adresse" htmlFor="c-adr" className="sm:col-span-2">
        <Input id="c-adr" value={f.adresse} onChange={set("adresse")} />
      </Field>
      <Field label="Téléphone" htmlFor="c-tel">
        <Input id="c-tel" value={f.telephone} onChange={set("telephone")} />
      </Field>
      <Field label="Courriel" htmlFor="c-mail" error={errors.courriel}>
        <Input id="c-mail" type="email" aria-invalid={invalid(errors.courriel)} value={f.courriel} onChange={set("courriel")} />
      </Field>
      <Field label="Fuseau horaire" htmlFor="c-tz">
        <Select id="c-tz" value={f.fuseauHoraire} onChange={set("fuseauHoraire")}>
          <option value="Africa/Kinshasa">Kinshasa</option>
          <option value="Africa/Lubumbashi">Lubumbashi (Est)</option>
        </Select>
      </Field>
      <Field label="Activités exclues (une par ligne, facultatif)" htmlFor="c-excl" className="sm:col-span-2">
        <Textarea id="c-excl" value={f.activites} onChange={set("activites")} />
      </Field>
    </fieldset>
  );

  const officersStep = (
    <fieldset className="grid gap-4 sm:grid-cols-2">
      <legend className="sr-only">Les responsables</legend>
      <Field label={`Responsable religieux (${meta.pasteur})`} htmlFor="c-past">
        <Input id="c-past" value={f.pasteurResponsable} onChange={set("pasteurResponsable")} />
      </Field>
      <Field label="Référent local (nom et téléphone)" htmlFor="c-ref">
        <Input id="c-ref" value={f.referent} onChange={set("referent")} />
      </Field>
      <Field label="Trésorier (nom et téléphone)" htmlFor="c-tres">
        <Input id="c-tres" value={f.tresorier} onChange={set("tresorier")} />
      </Field>
      <Field label="Membre extérieur du comité de comptage" htmlFor="c-ext">
        <Input id="c-ext" value={f.compteurExterne} onChange={set("compteurExterne")} />
      </Field>
    </fieldset>
  );

  const fundStep = (
    <fieldset className="grid gap-4 sm:grid-cols-2">
      <legend className="sr-only">Le compte « Fonds des Bâtisseurs »</legend>
      <Field label="Banque : intitulé et numéro du compte" htmlFor="c-banque" hint={`Conservé chiffré ; visible du responsable religieux (${meta.pasteur.toLowerCase()}), du trésorier et de GCL.`}>
        <Input id="c-banque" value={f.fondsBanque} onChange={set("fondsBanque")} />
      </Field>
      <Field label="Référence marchand Mobile Money" htmlFor="c-mm" hint="Affichée aux donateurs avec la référence de collecte de chaque projet.">
        <Input id="c-mm" value={f.fondsMobileRef} onChange={set("fondsMobileRef")} />
      </Field>
      <p className="text-sm text-muted-foreground sm:col-span-2">
        GCL ne détient jamais les fonds : l&apos;argent collecté reste sur le compte de la communauté. La plateforme n&apos;effectue aucun paiement.
      </p>
    </fieldset>
  );

  const accountStep = (
    <div className="space-y-4">
      {!user && !sessionLoading && (
        <fieldset className="space-y-4">
          <legend className="font-display text-lg font-semibold">Mon compte de représentant</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nom complet" htmlFor="c-fn" error={errors.fullName}>
              <Input id="c-fn" required autoComplete="name" aria-invalid={invalid(errors.fullName)} value={f.fullName} onChange={set("fullName")} />
            </Field>
            <Field label="Adresse e-mail (connexion)" htmlFor="c-em" error={errors.email}>
              <Input id="c-em" type="email" required autoComplete="email" aria-invalid={invalid(errors.email)} value={f.email} onChange={set("email")} />
            </Field>
            <Field label="Mot de passe" htmlFor="c-pw" hint="12 caractères au moins : minuscule, majuscule, chiffre et caractère spécial." error={errors.password}>
              <Input id="c-pw" type="password" required autoComplete="new-password" aria-invalid={invalid(errors.password)} value={f.password} onChange={set("password")} />
            </Field>
          </div>
          <PhoneConfirm id="dcl-comm" phone={phone} setPhone={setPhone} code={code} setCode={setCode} errors={errors} />
          <TermsConsent checked={terms} error={errors.terms} onChange={(e) => setTerms(e.target.checked)} />
          <PoliciesConsent checked={policies} error={errors.policies} onChange={(e) => setPolicies(e.target.checked)} />
        </fieldset>
      )}
      <FieldError message={errors.session} />
      {user && <p className="text-sm text-muted-foreground">Vous êtes connecté ({user.email}) : vous deviendrez responsable religieux du compte.</p>}
      <FormError message={error} />
    </div>
  );

  return (
    <>
      {done ? <div className="max-w-2xl">{success}</div> : <Launcher label="Ouvrir le formulaire d'inscription de la communauté" onOpen={() => setOpen(true)} />}
      <MultiStepModal
        open={open}
        onClose={() => setOpen(false)}
        title={`Inscription de la communauté · ${meta.sousEntree}`}
        size="lg"
        submitLabel="Inscrire ma communauté"
        submitting={busy}
        success={done ? success : undefined}
        onSubmit={submit}
        steps={[
          { id: "communaute", label: "La communauté", validate: () => check(zodErrors(communitySchema, f)), content: churchStep },
          { id: "responsables", label: "Les responsables", content: officersStep },
          { id: "fonds", label: "Fonds des Bâtisseurs", content: fundStep },
          { id: "compte", label: "Compte et envoi", validate: validateAccount, content: accountStep },
        ]}
      />
    </>
  );
}
