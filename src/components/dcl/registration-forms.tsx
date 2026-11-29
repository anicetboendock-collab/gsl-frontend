"use client";

import Link from "next/link";
import { useMemo, useState, type FormEvent } from "react";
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
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/form-fields";
import { TermsConsent } from "@/components/auth/terms-consent";
import { PoliciesConsent } from "@/components/auth/policies-consent";
import { Field, checkboxClass } from "@/components/dcl/ui";

const POLICIES_REQUIRED = "Acceptez la Politique anticorruption et la Politique de tolérance zéro (acte d'engagement individuel).";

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

/** Envoi du code de confirmation du téléphone (POST /dcl/inscription/telephone). */
function PhoneConfirm({
  phone,
  setPhone,
  code,
  setCode,
  id,
}: {
  phone: string;
  setPhone: (v: string) => void;
  code: string;
  setCode: (v: string) => void;
  id: string;
}) {
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true);
    setInfo(null);
    try {
      const res = await apiClient.post<{ demoCode?: string }>("/dcl/inscription/telephone", { telephone: phone });
      setInfo(res.data?.demoCode ? `Code envoyé (démonstration : ${res.data.demoCode}).` : "Code envoyé par SMS.");
    } catch (error) {
      setInfo(friendly(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Téléphone" htmlFor={`${id}-tel`} hint="Un numéro, un compte. Confirmé par un code reçu par SMS.">
        <div className="flex gap-2">
          <Input id={`${id}-tel`} required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+243 8x xxx xxxx" />
          <Button type="button" variant="outline" onClick={send} loading={busy} disabled={phone.length < 9}>
            Recevoir le code
          </Button>
        </div>
      </Field>
      <Field label="Code reçu par SMS" htmlFor={`${id}-code`}>
        <Input id={`${id}-code`} required inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} />
      </Field>
      {info && <p className="text-sm text-muted-foreground sm:col-span-2">{info}</p>}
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
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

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

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!consent) return setError("Le consentement au traitement de vos données est obligatoire.");
    if (!egliseId && !nonPartenaire.trim()) return setError("Indiquez votre communauté.");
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
        if (!terms) throw new Error("Acceptez les conditions d'utilisation.");
        if (!policies) throw new Error(POLICIES_REQUIRED);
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

  if (done) {
    return (
      <div role="status" className="max-w-2xl rounded-lg bg-success/10 p-6">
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
  }

  return (
    <form onSubmit={submit} className="max-w-3xl space-y-8" noValidate>
      <fieldset className="space-y-4">
        <legend className="font-display text-lg font-semibold">1. Ma sous-entrée et ma communauté</legend>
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
        <div className="max-h-64 space-y-1 overflow-y-auto rounded-lg border border-border p-2" role="radiogroup" aria-label="Communauté">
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
          <Field label="Nom de ma communauté" htmlFor="dcl-nonpart">
            <Input id="dcl-nonpart" value={nonPartenaire} onChange={(e) => setNonPartenaire(e.target.value)} />
          </Field>
        )}
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-3">
        <legend className="mb-2 font-display text-lg font-semibold sm:col-span-3">2. Ma fiche</legend>
        <Field label="Nom" htmlFor="dcl-nom">
          <Input id="dcl-nom" required value={form.nom} onChange={set("nom")} />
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
        <Field label="Année de naissance" htmlFor="dcl-an">
          <Input id="dcl-an" required inputMode="numeric" value={form.anneeNaissance} onChange={set("anneeNaissance")} />
        </Field>
        <Field label={`Membre de cette communauté depuis (année)`} htmlFor="dcl-depuis">
          <Input id="dcl-depuis" required inputMode="numeric" value={form.membreDepuisAnnee} onChange={set("membreDepuisAnnee")} />
        </Field>
        <Field label="Commune" htmlFor="dcl-commune">
          <Input id="dcl-commune" required value={form.commune} onChange={set("commune")} />
        </Field>
        <Field label="Ville" htmlFor="dcl-ville">
          <Input id="dcl-ville" required value={form.ville} onChange={set("ville")} />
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
          <Field label="À préciser" htmlFor="dcl-resp-autre">
            <Input id="dcl-resp-autre" value={form.responsabiliteAutre} onChange={set("responsabiliteAutre")} />
          </Field>
        )}
        <div className="sm:col-span-3">
          <p className="mb-1.5 text-sm font-medium">Département(s) ou ministère(s) ({meta.sousEntree})</p>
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

      <fieldset className="space-y-4">
        <legend className="font-display text-lg font-semibold">3. Mon téléphone et mon compte</legend>
        <PhoneConfirm id="dcl-fidele" phone={phone} setPhone={setPhone} code={code} setCode={setCode} />
        {!user && !sessionLoading && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Adresse e-mail (connexion)" htmlFor="dcl-email">
              <Input id="dcl-email" type="email" required autoComplete="email" value={form.email} onChange={set("email")} />
            </Field>
            <Field label="Mot de passe" htmlFor="dcl-pwd" hint="12 caractères au moins : minuscule, majuscule, chiffre et caractère spécial.">
              <Input id="dcl-pwd" type="password" required autoComplete="new-password" value={form.password} onChange={set("password")} />
            </Field>
          </div>
        )}
        {user && <p className="text-sm text-muted-foreground">Vous êtes connecté : votre fiche de fidèle sera rattachée à votre compte ({user.email}).</p>}
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="font-display text-lg font-semibold">4. Consentement</legend>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className={checkboxClass} checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>
            J&apos;accepte que mes données personnelles, y compris mon appartenance à une communauté de foi (donnée religieuse sensible),
            soient traitées pour le parcours « Foi et Prospérité ». Responsable du traitement : l&apos;Incubateur Génération Contenu Local
            (IGCL-ASBL), {DCL_DATA_EMAIL}.
          </span>
        </label>
        {!user && <TermsConsent checked={terms} onChange={(e) => setTerms(e.target.checked)} />}
        {!user && <PoliciesConsent checked={policies} onChange={(e) => setPolicies(e.target.checked)} />}
      </fieldset>

      {error && (
        <p role="alert" className="rounded-lg bg-danger/10 p-3 text-sm text-danger">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" loading={busy}>
        Je m&apos;inscris
      </Button>
      <p className="text-sm text-muted-foreground">{codeNotice(tradition)}</p>
    </form>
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
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function submit(event: FormEvent) {
    event.preventDefault();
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
        if (!terms) throw new Error("Acceptez les conditions d'utilisation.");
        if (!policies) throw new Error(POLICIES_REQUIRED);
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

  if (done) {
    return (
      <div role="status" className="max-w-2xl rounded-lg bg-success/10 p-6">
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
  }

  return (
    <form onSubmit={submit} className="max-w-3xl space-y-8" noValidate>
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 font-display text-lg font-semibold sm:col-span-2">1. La communauté</legend>
        <Field label="Sous-entrée" htmlFor="c-trad" className="sm:col-span-2">
          <Select id="c-trad" value={tradition} onChange={(e) => setTradition(e.target.value as Tradition)}>
            {Object.values(TRADITION_META).map((t) => (
              <option key={t.tradition} value={t.tradition}>
                {t.numero}. {t.sousEntree}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={`Nom (${meta.eglise})`} htmlFor="c-nom">
          <Input id="c-nom" required value={f.nom} onChange={set("nom")} />
        </Field>
        <Field label="Dénomination" htmlFor="c-den">
          <Input id="c-den" required value={f.denomination} onChange={set("denomination")} />
        </Field>
        <Field label="Ville" htmlFor="c-ville">
          <Input id="c-ville" required value={f.ville} onChange={set("ville")} />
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
        <Field label="Courriel" htmlFor="c-mail">
          <Input id="c-mail" type="email" value={f.courriel} onChange={set("courriel")} />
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
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 font-display text-lg font-semibold sm:col-span-2">2. Les responsables</legend>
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
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 font-display text-lg font-semibold sm:col-span-2">3. Le compte « Fonds des Bâtisseurs »</legend>
        <Field label="Banque : intitulé et numéro du compte" htmlFor="c-banque" hint={`Conservé chiffré ; visible du responsable religieux (${meta.pasteur.toLowerCase()}), du trésorier et de GCL.`}>
          <Input id="c-banque" value={f.fondsBanque} onChange={set("fondsBanque")} />
        </Field>
        <Field label="Référence marchand Mobile Money" htmlFor="c-mm" hint="Affichée aux donateurs avec la référence de collecte de chaque projet.">
          <Input id="c-mm" value={f.fondsMobileRef} onChange={set("fondsMobileRef")} />
        </Field>
        <p className="text-sm text-muted-foreground sm:col-span-2">GCL ne détient jamais les fonds : l&apos;argent collecté reste sur le compte de la communauté.</p>
      </fieldset>
      {!user && !sessionLoading && (
        <fieldset className="space-y-4">
          <legend className="font-display text-lg font-semibold">4. Mon compte de représentant</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nom complet" htmlFor="c-fn">
              <Input id="c-fn" required value={f.fullName} onChange={set("fullName")} />
            </Field>
            <Field label="Adresse e-mail (connexion)" htmlFor="c-em">
              <Input id="c-em" type="email" required value={f.email} onChange={set("email")} />
            </Field>
            <Field label="Mot de passe" htmlFor="c-pw" hint="12 caractères au moins : minuscule, majuscule, chiffre et caractère spécial.">
              <Input id="c-pw" type="password" required autoComplete="new-password" value={f.password} onChange={set("password")} />
            </Field>
          </div>
          <PhoneConfirm id="dcl-comm" phone={phone} setPhone={setPhone} code={code} setCode={setCode} />
          <TermsConsent checked={terms} onChange={(e) => setTerms(e.target.checked)} />
          <PoliciesConsent checked={policies} onChange={(e) => setPolicies(e.target.checked)} />
        </fieldset>
      )}
      {user && <p className="text-sm text-muted-foreground">Vous êtes connecté ({user.email}) : vous deviendrez responsable religieux du compte.</p>}
      {error && (
        <p role="alert" className="rounded-lg bg-danger/10 p-3 text-sm text-danger">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" loading={busy}>
        Inscrire ma communauté
      </Button>
    </form>
  );
}
