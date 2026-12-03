/**
 * Mode hors ligne : réponses de démonstration des routes `/dcl/*` déjà appelées par le front (module
 * « Foi et Prospérité »). Toutes les personnes, communautés et sommes sont FICTIVES (« exemple »).
 * Les formes suivent les types de `src/lib/dcl.ts` et des composants `src/components/dcl/*`.
 */
import {
  TRADITIONS,
  TRADITION_META,
  type Dimanche,
  type EgliseResume,
  type Libelles,
  type MaCommunaute,
  type Montants,
  type ProjetDetail,
  type PvItem,
  type Ressource,
  type Tradition,
  type TrancheItem,
  type Transparence,
} from "@/lib/dcl";

const libelles = (t: Tradition): Libelles => {
  const m = TRADITION_META[t];
  return {
    tradition: t,
    sousEntree: m.sousEntree,
    eglise: m.eglise,
    pasteur: m.pasteur,
    dimanche: m.sousEntree,
    jour: m.jour,
    culte: m.culte,
    kit: m.kit,
    contribution: m.contribution,
    slug: m.slug,
  };
};

const eglise = (id: string, tradition: Tradition, nom: string, ville: string): EgliseResume => ({
  id,
  tradition,
  sousEntree: TRADITION_META[tradition].sousEntree,
  nom,
  denomination: "Dénomination fictive",
  ville,
  commune: "Commune d'exemple",
  statut: "ACTIVE",
});

const EGLISES: EgliseResume[] = [
  eglise("egl-ex-1", "CHRETIEN_DIMANCHE", "Communauté La Source (exemple)", "Kinshasa"),
  eglise("egl-ex-2", "MUSULMAN_VENDREDI", "Mosquée An-Nour (exemple)", "Lubumbashi"),
  eglise("egl-ex-3", "ADVENTISTE_SABBAT", "Église adventiste Béthel (exemple)", "Goma"),
];
const EGL = EGLISES[0]!;

const montants: Montants = { usd: "1850", cdf: "0", equivalentUsd: "1850", tauxCdfParUsd: "2850", publieLe: "2026-11-15T10:00:00Z" };

const tranche: TrancheItem = {
  id: "tr-ex-1",
  rang: 1,
  montantUsd: "1200",
  jalonRequis: "M3",
  beneficiairePaiement: "Fournisseur d'exemple SARL",
  statut: "DEBLOCABLE",
  signePasteurLe: null,
  signeTresorierLe: null,
  verseeLe: null,
  projet: "Atelier de transformation du manioc (exemple)",
};

const projet: ProjetDetail = {
  id: "prj-ex-1",
  titre: "Atelier de transformation du manioc (exemple)",
  secteur: "Agro-industrie",
  statut: "EN_ETUDE",
  eglise: EGL,
  porteur: "Esther Mbuyi (fictive)",
  besoinEstimeUsd: "4500",
  montantCibleUsd: "4000",
  montantReuniPublie: montants,
  referenceCollecte: "FP-EXEMPLE-001",
  trimestreCollecte: "2027-T1",
  soumisLe: "2026-10-20T09:00:00Z",
  creeLe: "2026-10-01T09:00:00Z",
  prochainJalon: { code: "M3", echeance: "2027-03-31", pieces: ["Photo de l'atelier"] },
  marcheVise: "Marchés de quartier (exemple).",
  description: "Projet fictif destiné à la démonstration hors ligne.",
  besoinDetail: "Une râpeuse et un séchoir.",
  motifRetour: "",
  businessPlanId: null,
  lienPlanAffaires: "/foi-et-prosperite/espace/plan-affaires",
  mentor: null,
  demandeValidation: null,
  pieces: [],
  historique: [{ de: "SOUMIS", vers: "EN_ETUDE", motif: "", le: "2026-11-02T09:00:00Z", par: "Équipe GCL (exemple)" }],
  avis: [],
  postesBudget: [{ libelle: "Râpeuse", montantUsd: "2500" }],
  tranches: [tranche],
  jalons: [{ id: "jal-ex-1", code: "M3", libelle: "M3 · Formalisation", echeance: "2027-03-31", attesteLe: null, piecesAttendues: ["RCCM"], commentaire: "" }],
  maturite: [{ code: "FORMALISATION", libelle: "Entreprise formalisée", remplie: false, commentaire: "" }],
  montantReuniTotal: montants,
  porteurFiche: { userId: "usr-ex-1", email: "esther.mbuyi@exemple.cd", identiteVerifiee: true, sexe: "F", anneeNaissance: 1996, ville: "Kinshasa" },
};

const ressource: Ressource = {
  id: "res-ex-1",
  code: "KIT-EXEMPLE-01",
  version: 1,
  categorie: "GUIDE_MENSUEL",
  tradition: "CHRETIEN_DIMANCHE",
  moisCycle: 1,
  titre: "Guide mensuel (exemple)",
  referencesTxt: "Références d'exemple",
  ideeCentrale: "Texte de démonstration, sans valeur officielle.",
  themeSession: "Produire localement",
  statut: "VALIDE",
  validationReligieuse: true,
  visibleFidele: true,
  contenuMd: "Contenu fictif.",
  sections: [{ titre: "Introduction", contenu: "Contenu fictif." }],
};

function dimanches(tradition: Tradition, annee: number): Dimanche[] {
  const host = EGLISES.find((e) => e.tradition === tradition) ?? EGL;
  return [11, 12].map((mois) => ({
    id: `dim-ex-${annee}-${mois}`,
    date: `${annee}-${mois}-20`,
    tradition,
    type: mois === 12 ? "LEVEE_FONDS" : "MENSUEL",
    egliseHote: host,
    theme: "Thème d'exemple",
    moisCycle: mois - 10,
    trimestre: `${annee}-T4`,
    clotureSoumissions: `${annee}-${mois}-01`,
    reportDimanche: false,
    horaire: "14 h",
    communautes: [host],
  }));
}

const pv: PvItem = {
  id: "pv-ex-1",
  dimanche: dimanches("CHRETIEN_DIMANCHE", 2026)[1]!,
  egliseId: EGL.id,
  saisiLe: "2026-11-20T17:00:00Z",
  verrouilleLe: null,
  rectifiePvId: null,
  motifRectification: "",
  remplaceLe: null,
  lignes: [{ projetId: projet.id, titre: projet.titre, referenceCollecte: projet.referenceCollecte, devise: "USD", montant: "640" }],
  signatures: [{ nom: "Trésorier (fictif)", role: "TRESORIER", externe: false, signeLe: "2026-11-20T18:00:00Z" }],
  signeParMoi: false,
  signaturesRequises: 3,
};

const maCommunaute: MaCommunaute = {
  id: EGL.id,
  tradition: EGL.tradition,
  nom: EGL.nom,
  ville: EGL.ville,
  statut: "ACTIVE",
  libelles: libelles(EGL.tradition),
  roles: ["PASTEUR"],
  charteAcceptee: true,
};

const rendezVous = {
  prochainRendezVous: "2026-12-27",
  egliseHote: EGL,
  theme: "Thème d'exemple",
  prochaineLeveeFonds: "2027-01-31",
  trimestre: "2027-T1",
  clotureSoumissions: "2026-12-31",
};

const demande = {
  id: "dem-ex-1",
  statut: "EN_ATTENTE",
  fidele: { userId: "usr-ex-1", nom: "Esther Mbuyi (fictive)", responsabilite: "MEMBRE_SIMPLE", responsabiliteAutre: "", departements: ["Jeunesse"], membreDepuisAnnee: 2019 },
  projet: { id: projet.id, titre: projet.titre },
  echeanceLe: "2026-12-10",
  joursRestants: 7,
  horsDelai: false,
  motifRefus: "",
  decideRole: "",
};

const membres = {
  inscritsDeclares: 12,
  declaresParResponsabilite: { MEMBRE_SIMPLE: 10, AUTRE: 2 },
  declaresParDepartement: { Jeunesse: 7, Femmes: 5 },
  membresValides: [{ userId: "usr-ex-1", nom: "Esther Mbuyi (fictive)", depuis: "2026-09-01", identiteVerifiee: true }],
  aRelancer: [],
};

function churchDashboard() {
  return {
    eglise: EGL,
    libelles: libelles(EGL.tradition),
    mesRoles: ["PASTEUR"],
    codeEglise: "EXEMPLE-0000",
    rendezVous: { ...rendezVous, hoteCeMois: true },
    fidelesInscrits: 12,
    membresValides: 8,
    presencesDerniereSession: 15,
    membresParDepartement: { Jeunesse: 7, Femmes: 5 },
    demandesEnAttente: 1,
    demandesHorsDelai: 0,
    projetsParStatut: { EN_ETUDE: 1 },
    fichesAPresenter: [],
    pvEnAttenteSignature: [pv],
    pvASigner: [pv],
    tranchesDeblocables: [tranche],
    entreprisesCreees: { formaliseesM3: 0, matures: 0, jalonsAttestes: {} },
    transparence: { dernierRapport: null, donsParDevise: { USD: "640" } },
    scoreBonBerger: null,
    designationsBonBerger: null,
    guideDuMois: ressource,
  };
}

function fideleDashboard(nom: string) {
  return {
    fidele: { nom, identiteVerifiee: false },
    libelles: libelles("CHRETIEN_DIMANCHE"),
    communaute: {
      declaration: { tradition: "CHRETIEN_DIMANCHE", egliseNonPartenaire: "" },
      eglise: EGL,
      responsableReligieux: "Pasteur Samuel (fictif)",
      statut: "DECLAREE",
      membreValideDepuis: null,
      ...rendezVous,
    },
    qrCodeSession: "QR-EXEMPLE-0000",
    parcoursGcl: [{ code: "FORMATION", libelle: "Découvrir le programme", lien: "/guichets" }],
    projets: [projet],
    mentor: null,
    sosDirigeant: "Numéro d'écoute d'exemple",
    contributions: [{ id: "don-ex-1", projet: projet.titre, montant: "25", devise: "USD", recuLe: "2026-11-20", canal: "ESPECES" }],
    projetsASoutenir: [{ id: projet.id, titre: projet.titre, statut: "EN_COLLECTE", montantCibleUsd: "4000", referenceCollecte: projet.referenceCollecte }],
    enseignementDuMois: ressource,
    lienPlanAffaires: "/foi-et-prosperite/espace/plan-affaires",
    mentionGratuite: "L'étude de votre projet par GCL est gratuite.",
  };
}

const transparence: Transparence = {
  id: projet.id,
  titre: projet.titre,
  secteur: projet.secteur,
  description: projet.description!,
  eglise: EGL,
  statut: "EN_COLLECTE",
  montantCibleUsd: "4000",
  montantReuniPublie: montants,
  progressionPourcent: 46,
  referenceCollecte: projet.referenceCollecte,
  trimestreCollecte: "2027-T1",
  fondsMobileRef: "Référence d'exemple (aucun paiement)",
  tranches: [{ rang: 1, montantUsd: "1200", statut: "PREVUE", verseeLe: null }],
  jalons: [{ code: "M3", attesteLe: null }],
  donateursAffiches: [],
  mention: "Données fictives de démonstration.",
  regleExcedent: "Règle d'excédent d'exemple.",
};

/** `null` : route inconnue du mode hors ligne (l'appelant répond 404 « introuvable »). */
export function dclMockData(norm: string, query: URLSearchParams, role: string, fullName: string): unknown {
  const path = norm.replace(/^\/dcl/, "");
  const tradition = (TRADITIONS as string[]).includes(query.get("tradition") ?? "") ? (query.get("tradition") as Tradition) : null;
  const byTradition = tradition ? EGLISES.filter((e) => e.tradition === tradition) : EGLISES;

  if (path === "/configuration") {
    return { sousEntrees: TRADITIONS.map((t) => ({ tradition: t, prochaineLeveeFonds: "2027-01-31", clotureSoumissions: "2026-12-31" })) };
  }
  if (path === "/eglises") return byTradition;
  if (path === "/departements") return [{ id: "dep-ex-1", libelle: "Jeunesse" }, { id: "dep-ex-2", libelle: "Femmes" }];
  if (path === "/dimanches") return dimanches(tradition ?? "CHRETIEN_DIMANCHE", Number(query.get("annee")) || 2026);
  if (path === "/communautes") return EGLISES;
  if (path === "/projets-publics") return [{ ...projet, statut: "EN_COLLECTE" }].filter((p) => !tradition || p.eglise?.tradition === tradition);
  if (/^\/projets\/[^/]+\/transparence$/.test(path)) return transparence;
  if (/^\/projets\/[^/]+\/messages$/.test(path)) {
    return [{ id: "msg-ex-1", auteur: "Équipe GCL (exemple)", deGcl: true, corps: "Message de démonstration.", le: "2026-11-10T10:00:00Z" }];
  }
  if (/^\/projets\/[^/]+$/.test(path)) return projet;

  if (path === "/moi/tableau-de-bord") return role === "FIDELE" ? fideleDashboard(fullName) : null;
  if (path === "/moi/communaute") {
    return {
      declaration: { tradition: "CHRETIEN_DIMANCHE", eglise: EGL, egliseNonPartenaire: "", membreDepuisAnnee: 2019, responsabilite: "MEMBRE_SIMPLE", responsabiliteAutre: "", profession: "Commerçante (exemple)", departements: [{ id: "dep-ex-1" }] },
      membreValide: null,
      identiteVerifiee: false,
    };
  }
  if (path === "/moi/designation-bon-berger") {
    return {
      edition: 2027,
      ouverte: true,
      cloture: "2027-03-31T22:00:00Z",
      questions: ["Qu'a fait votre responsable pour les porteurs de projet ? (question d'exemple)"],
      peutDesigner: true,
      motif: null,
      dejaDesigne: false,
      designeeLe: null,
      eglise: EGL,
      responsables: [{ id: "resp-ex-1", nom: "Pasteur Samuel (fictif)" }],
    };
  }

  if (path === "/mes-communautes") return [maCommunaute];
  if (/^\/eglises\/[^/]+\/tableau-de-bord$/.test(path)) return churchDashboard();
  if (/^\/eglises\/[^/]+\/demandes$/.test(path)) return [demande];
  if (/^\/eglises\/[^/]+\/membres$/.test(path)) return membres;
  if (/^\/eglises\/[^/]+\/projets$/.test(path)) return { parStatut: { EN_ETUDE: 1 }, projets: [projet] };
  if (/^\/eglises\/[^/]+\/pv-comptage$/.test(path)) return [pv];
  if (/^\/eglises\/[^/]+\/dons$/.test(path)) {
    return [{ id: "don-ex-1", projet: projet.titre, montant: "25", devise: "USD", canal: "ESPECES", referenceOperateur: "", donateurNom: "Anonyme", recuLe: "2026-11-20", affichageNomAutorise: false }];
  }
  if (/^\/eglises\/[^/]+\/guide-du-mois$/.test(path)) return ressource;
  if (/^\/eglises\/[^/]+\/journal$/.test(path)) {
    return { entrees: [{ id: "jr-ex-1", auteur: "Responsable (fictif)", auteurRole: "PASTEUR", action: "Consultation (exemple)", le: "2026-11-21T09:00:00Z" }], recapHebdomadaireAmbassadeur: [] };
  }
  if (/^\/eglises\/[^/]+\/rapports$/.test(path)) return [{ id: "rap-ex-1", trimestre: "2026-T4", afficheLe: null, indicateurs: { inscrits: 12 } }];
  if (/^\/eglises\/[^/]+$/.test(path)) {
    return {
      ...EGL,
      libelles: libelles(EGL.tradition),
      mesRoles: ["PASTEUR"],
      roles: [{ id: "rl-ex-1", userId: "usr-ex-2", nom: "Trésorier (fictif)", email: "tresorier@exemple.cd", role: "TRESORIER", rang: "", charteAcceptee: true }],
    };
  }
  if (path === "/ressources") return [ressource];
  if (path === "/pv-comptage") return [pv];

  if (path === "/gcl/indicateurs") {
    const ligne = { communautesActives: 1, inscrits: 12, projetsSoumis: 1, projetsValides: 0, projetsFinances: 0 };
    return {
      inscriptions: 36,
      participantsSessions: 45,
      projetsSoumis: 3,
      projetsValides: 1,
      fichesProjetsEnvoyees: 1,
      projetsFinances: 0,
      jalonsM12Attestes: 0,
      projetsMatures: 0,
      partFemmes: 0.5,
      partJeunes: 0.4,
      parTradition: Object.fromEntries(TRADITIONS.map((t) => [t, ligne])),
    };
  }
  if (path === "/gcl/eglises") return EGLISES.map((e) => ({ ...e, codeEglise: "EXEMPLE-0000", membresValides: 8, inscritsDeclares: 12, creeLe: "2026-09-01" }));
  if (/^\/gcl\/eglises\/[^/]+$/.test(path)) {
    return { ...EGL, telephone: "+243 00 000 0000", courriel: "contact@exemple.cd", fondsBanque: "Compte d'exemple", fondsMobileRef: "Référence d'exemple", contactsDeclares: { pasteur: "Contact fictif" }, roles: [{ nom: "Trésorier (fictif)", role: "TRESORIER" }] };
  }
  if (path === "/gcl/projets") return [{ ...projet, alerteJ10: false }];
  if (path === "/gcl/accompagnement") return [{ ...projet, statut: "EN_ACCOMPAGNEMENT", mentor: null, jalon: "M3", echeance: "2027-03-31", retardJours: 0 }];
  if (path === "/gcl/fideles") return [{ userId: "usr-ex-1", nom: "Esther Mbuyi (fictive)", email: "esther.mbuyi@exemple.cd", ville: "Kinshasa", identiteVerifieeLe: null, communaute: EGL, communauteNonPartenaire: "" }];
  if (path === "/gcl/signalements") {
    return [{ id: "sig-ex-1", reference: "SIG-EXEMPLE-001", nature: "AUTRE", statut: "NOUVEAU", description: "Signalement fictif de démonstration.", contact: "", projet: null, eglise: EGL, creeLe: "2026-11-12T10:00:00Z" }];
  }
  if (path === "/gcl/retraits") return [{ id: "ret-ex-1", eglise: EGL, membre: { nom: "Membre fictif" }, motif: "Motif de démonstration.", statut: "EN_ATTENTE", creeLe: "2026-11-14T10:00:00Z" }];
  if (path === "/gcl/ressources") return [ressource];
  if (path === "/gcl/ressources/statistiques") return { parAction: { CONSULTATION: 4, PARTAGE: 1 } };
  if (path === "/cycle-calendrier") {
    return [11, 12].map((mois) => ({ tradition: tradition ?? "CHRETIEN_DIMANCHE", annee: Number(query.get("annee")) || 2026, mois, moisCycle: mois - 10 }));
  }
  if (path === "/parametres") {
    return [{ key: "delai_validation_jours", label: "Délai de validation d'un membre, en jours (exemple)", kind: "int", value: 10, default: 10, isDefault: true, choices: [] }];
  }
  if (path === "/prix-editions") return [{ edition: 2027, critere: "FIDELES_INSCRITS" }];
  if (/^\/prix-bon-berger\/\d+\/classement$/.test(path)) {
    return {
      edition: 2027,
      critere: "FIDELES_INSCRITS",
      dateArret: "2027-06-30",
      seuilSondage: "0.1",
      nomPrix: "Prix du Bon Berger du Contenu Local (données d'exemple)",
      sousEntrees: EGLISES.map((e) => ({ tradition: e.tradition, sousEntree: e.sousEntree, classement: [{ rang: 1, valeur: 8, departage: { projetsValides: 1 }, eglise: e, retiree: false }], retirees: [] })),
    };
  }
  if (/^\/prix-bon-berger\/\d+\/temoignages$/.test(path)) {
    return {
      edition: 2027,
      cloture: "2027-03-31T22:00:00Z",
      ouverte: true,
      questions: ["Question d'exemple"],
      communautes: [{ eglise: EGL, responsable: "Pasteur Samuel (fictif)", nombre: 1, fidelesConfirmes: 1, temoignages: [{ designeeLe: "2026-11-25T10:00:00Z", reponses: [{ question: "Question d'exemple", reponse: "Réponse fictive." }] }] }],
    };
  }
  return null;
}
