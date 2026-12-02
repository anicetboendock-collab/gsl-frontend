"""
Seed de demonstration des fiches d'enregistrement (« Ma fiche d'enregistrement »).

Chaque compte de demonstration des profils concernes recoit sa fiche :
- comptes vitrines, fiche complete, pieces jointes et soumise, puis examinee par
  l'administration (Cadre réservé à GCL) : le chercheur (recevable), un encadreur (recevable),
  deux laboratoires (recevable, ajourne), un donneur d'ordre (recevable), et en examen une
  etudiante inscrite avant le KYU, l'etudiante au KYU valide et une entreprise ;
- les autres comptes : brouillon commence (identification, parcours, domaine), pour montrer
  la progression et le lien « Compléter ma fiche d'enregistrement » du tableau de bord.

Passe par les vrais services (validation stricte, colonnes du profil, audit, notifications).
Idempotent : un compte qui a deja une fiche de ce type n'est pas modifie.
"""

from accounts.models import StudentProfile, User
from core.demo import arbitrage_data, kyu_seed, legacy_data, research_seed
from core.demo.runtime import make_pdf, upload_scanned
from registration import services
from registration.definitions import CURRENT
from registration.definitions.base import CHECKBOX, CHOICE, MATRIX, MULTI, TABLE
from registration.models import RegistrationFiche
from registration.testing import sample_answers

SLUG = {kind: d.slug for kind, d in CURRENT.items()}
LINKED = ("user.", "company.", "center.", "mentor.")

# --- Textes communs aux fiches etudiant-chercheur vitrines -------------------------------------------

ETU_TEXTS = {
    "nationalite": "Congolaise",
    "contact_urgence": "Marie Kalombo, épouse, +243 997 100 200",
    "mobilite": "SANS_CONTRAINTE",
    "binome_situation": "RECHERCHE",
    "binome_filiere_recherchee": "Ingénierie / Mines",
    "secteur": "MINES",
    "interet_financier": "NON",
    "motivation": "Mes travaux ont déjà été testés sur des lots réels ; un mémoire académique de plus resterait dans un tiroir, "
    "alors qu'une entreprise peut vendre ce service aux exploitants qui doivent prouver l'origine de leurs minerais.",
    "vision": "Un service de traçabilité des lots de cuivre-cobalt vendu par abonnement aux sous-traitants miniers du Lualaba, avec "
    "une équipe de six personnes et un positionnement de fournisseur local attesté par GCL.",
    "chiffre_affaires_durable": "Abonnements annuels des sous-traitants, puis extension aux coopératives artisanales et aux "
    "exportateurs de la sous-région.",
    "client_pressenti": "Nzuri Cuivre & Cobalt SA, dont le verrou porte sur la traçabilité de sa chaîne d'approvisionnement.",
    "offre_existante": "OUI",
    "offre_existante_precision": "Des plateformes importées, facturées en devises et hébergées hors du pays.",
    "avantage_competitif": "Un coût total inférieur (hébergement local, support en français et en swahili) et un délai "
    "d'intervention sur site de 48 heures.",
    "role_pme": "DIRIGEANT_TECHNIQUE",
    "experience_entrepreneuriale": "J'ai géré pendant deux ans un petit cabinet de saisie et d'archivage numérique : j'y ai appris "
    "la facturation et la relance des clients.",
    "ambition_marche": "SOUS_REGIONAL",
    "engagement_incubation": "OUI",
    "disponibilite": "TEMPS_PLEIN",
    "reseau": "Le Centre de Recherche en Hydrométallurgie de l'UNILU met à disposition un poste de travail et ses contacts industriels.",
    "contraintes": "Charges d'enseignement vacataire le samedi, compatibles avec l'incubation.",
    "comprehension_risques": True,
    "suite_envisagee": "Proposer le service à d'autres donneurs d'ordres du Lualaba ou poursuivre en recherche appliquée.",
    "objectifs_12_mois": {"statut_pme": "Créée (SARL)", "chiffre_affaires_usd": 45000, "emplois": 4, "clients": 3},
    "clause_pi": "NON",
    "prof_nom_fonction": "Prof. Albert Mbaya, professeur associé",
    "prof_institution": "Université de Kinshasa",
    "prof_contact": "albert.mbaya@unikin.ac.cd",
    "prof_lien": "A encadré mes travaux de fin de cycle ; relation de cinq ans.",
    "prof_encadreur": "OUI",
    "reco2_nom_fonction": "Pasteur Jean Ilunga, responsable de la coopérative Bondeko",
    "reco2_structure": "Coopérative Bondeko (Kolwezi)",
    "reco2_contact": "+243 811 300 400",
    "reco2_relation": "Bénévole de la coopérative depuis 2019, chargé de la tenue des registres.",
    "versement_mode": "MOBILE_MONEY",
    "versement_numero": "+243 990 000 111",
    "versement_etablissement": "Opérateur de mobile money (démonstration)",
    "consentement_temoignage": "OUI",
}

SHOWCASE = {
    # Chercheur independant : fiche recevable, binome a constituer.
    research_seed.RESEARCHER["email"]: {
        "kind": "ETUDIANT",
        "answers": {
            **ETU_TEXTS,
            "date_naissance": "1988-03-02",
            "majorite": "MAJEUR",
            "genre": "HOMME",
            "numero_piece": "CNI 1-01-88-12345",
            "telephone": "+243 997 100 100",
            "adresse": "Lubumbashi, Kampemba",
            "universite": "UNILU",
            "faculte": "Faculté Polytechnique",
            "statut_academique": "DIPLOME",
            "statut_academique_precision": "Doctorat en sciences de l'ingénieur, 2017",
            "filiere": "Traçabilité numérique des chaînes d'approvisionnement minières",
            "domaine": "INFORMATIQUE",
            "domaines_secondaires": ["TECHNOLOGIE", "INGENIERIE_MINES"],  # matching (plan d'integration, demonstration)
            "these_doctorale": "Modélisation de la traçabilité des lots de cuivre-cobalt, de la mine à l'export.",
            "publications": "Traçabilité des minerais du Haut-Katanga, Revue congolaise des sciences de l'ingénieur, 2021.",
            "publications_etat": [],
            "sujet": "Traçabilité numérique de la chaîne d'approvisionnement en minerais",
            "tuteur_sans_objet": True,
        },
        "signatory": "Pascal Kalombo",
        "decision": {
            "decision": "RECEVABLE",
            "review_answers": {
                "filiere_confirmee": "Informatique",
                "binome": "A_CONSTITUER",
                "encadreur_assigne": "Prof. Albert Mbaya",
                "verrou_rattache": "Traçabilité numérique de la chaîne d'approvisionnement en minerais",
                "jalon": "J1",
            },
            "follow_up": "Orientation vers un binôme Ingénierie / Mines ; invitation au prochain bootcamp.",
            "applicant_message": "Votre fiche est recevable : GCL vous propose un binôme Ingénierie / Mines.",
        },
    },
    # Etudiante inscrite avant le KYU : son parcours est saisi dans la fiche ; en examen.
    "grace.kalala@etu.unikin.ac.cd": {
        "kind": "ETUDIANT",
        "answers": {
            **ETU_TEXTS,
            "date_naissance": "2000-07-21",
            "majorite": "MAJEUR",
            "genre": "FEMME",
            "numero_piece": "UNIKIN/POLY/2019/0458",
            "telephone": "+243 815 000 458",
            "adresse": "Kinshasa, Lemba",
            "universite": "UNIKIN",
            "faculte": "Faculté Polytechnique",
            "statut_academique": "MASTER",
            "filiere": "Génie des Mines",
            "domaine": "INGENIERIE_MINES",
            "domaines_secondaires": ["ENVIRONNEMENT", "CHIMIE_ENVIRONNEMENT"],  # matching (demonstration)
            "binome_filiere_recherchee": "Informatique",
            "memoire_master": "Valorisation locale des rejets de flottation du cuivre (en cours).",
            "publications_etat": ["AUCUNE"],
            "sujet": "Valorisation des rejets miniers en matériaux de construction",
            "contact_urgence": "Jeanne Kalala, mère, +243 998 200 300",
            "role_pme": "DIRIGEANT_GENERAL",
            "tuteur_sans_objet": True,
        },
        "signatory": "Grace Kalala",
    },
    # Etudiante au dossier KYU valide : identite et parcours repris du KYU, jamais ressaisis.
    "ruth.ngalula@kyu.demo.cd": {
        "kind": "ETUDIANT",
        "kyu": True,
        "answers": {
            **ETU_TEXTS,
            "majorite": "MAJEUR",
            "filiere": "Génie informatique",
            "domaine": "INFORMATIQUE",
            "domaines_secondaires": ["TECHNOLOGIE", "AGRICULTURE"],  # matching (demonstration)
            "binome_filiere_recherchee": "Agronomie",
            "sujet": "Suivi numérique de la chaîne du froid des coopératives laitières",
            "secteur": "NUMERIQUE",
            "tuteur_sans_objet": True,
        },
        "signatory": "Ruth Ngalula",
    },
    "albert.mbaya@unikin.ac.cd": {
        "kind": "ENCADREUR",
        "answers": {
            "nationalite": "Congolaise",
            "telephone": "+243 812 400 500",
            "universite": "UNIKIN",
            "poste": "Professeur associé, Faculté Polytechnique, depuis 2015",
            "statut": "TITULAIRE",
            "domaine": "INGENIERIE_MINES",
            "domaines_secondaires": ["CHIMIE_ENVIRONNEMENT", "ENVIRONNEMENT", "ENERGIE"],  # matching (demonstration)
            "sous_specialite": "Hydrométallurgie du cuivre et du cobalt",
            "projet_entrepreneurial": "OUI",
            "projet_entrepreneurial_precision": "Jury du concours de plans d'affaires de la Faculté Polytechnique (2023, 2024).",
            "formation": "OUI",
            "encadrements_realises": {"licence": 34, "master": 12, "doctorat": 3},
            "publications": "Lixiviation sélective du cobalt, Hydrometallurgy, 2020 ; Rejets de flottation, Minerals, 2023.",
            "charge_enseignement": "4 cours, 10 heures par semaine",
            "encadrements_en_cours": 6,
            "capacite_binomes": 10,
            "temps_hebdomadaire": "4 heures par binôme",
            "disponibilite_jalons": "OUI",
            "deja_encadre_gcl": "NON",
            "mentionne_par_etudiant": "OUI",
            "etudiants_concernes": "Grace Kalala ; Dr. Pascal Kalombo",
            "accord_principe": "OUI",
            "versement_mode": "BANQUE",
            "versement_numero": "00011-01234567890-12",
            "versement_etablissement": "Banque de démonstration",
        },
        "signatory": "Albert Mbaya",
        "decision": {
            "decision": "RECEVABLE",
            "review_answers": {
                "domaine_confirme": "Ingénierie / Mines",
                "formation_gcl": "PROGRAMMEE",
                "statut_encadreur": "EN_FORMATION",
                "historique_verifie": "SANS_OBJET",
                "binomes_affectes": 0,
                "capacite_residuelle": "2 binômes",
                "conflit_bloquant": "NON",
                "vigilance_mineurs": "AUCUNE_RESERVE",
            },
            "follow_up": "Inscription à la prochaine session de la formation des encadreurs GCL.",
        },
    },
    research_seed.CENTERS[0]["responsible"][0]: {
        "kind": "LABORATOIRE",
        "answers": {
            "rattachement": "UNILU",
            "faculte": "Faculté Polytechnique",
            "adresse": "Campus de la Kasapa, Lubumbashi, Haut-Katanga",
            "annee_creation": 2004,
            "directeur": "Dr. Josué Mwilambwe, directeur du centre",
            "telephone": "+243 997 500 600",
            "email": "crh@unilu.ac.cd",
            "domaine": "CHIMIE_ENVIRONNEMENT",
            "axes": "Procédés hydrométallurgiques du cuivre et du cobalt ; traitement des eaux de procédé.",
            "projet_incubation": "NON",
            "capacite_binomes": 3,
            "projets_en_cours": 8,
            "amplitude_horaire": "ACCES_ELARGI",
            "deja_accueilli": "NON",
            "equipements": "Spectromètre d'absorption atomique, réacteurs de lixiviation, banc de flottation de laboratoire.",
            "etat_equipements": "BON",
            "internet": "STABLE",
            "electricite": "COUPURES_SECOURS",
            "produits_risque": "OUI",
            "protocoles": "FORMALISES",
            "epi": "SUFFISANT",
            "assurance_rc": "OUI",
            "accord_entreprise": "NON",
            "compensation": "NON",
        },
        "signatory": "Josué Mwilambwe",
        "decision": {
            "decision": "RECEVABLE",
            "review_answers": {
                "domaine_confirme": "Chimie / Environnement",
                "visite_site": "FAVORABLE",
                "historique_verifie": "SANS_OBJET",
                "capacite_confirmee": 3,
                "conformite_securite": "SATISFAISANTE",
                "conflit_bloquant": "NON",
            },
        },
    },
    research_seed.CENTERS[1]["responsible"][0]: {
        "kind": "LABORATOIRE",
        "answers": {
            "rattachement": "UNIKIN",
            "faculte": "Faculté des Sciences",
            "adresse": "Campus de Kinshasa, Mont-Amba, Lemba",
            "annee_creation": 2012,
            "directeur": "Dr. Clarisse Mbuyi, responsable du laboratoire",
            "telephone": "+243 997 700 800",
            "email": "ler@unikin.ac.cd",
            "domaine": "AUTRE",
            "domaine_precision": "Énergies renouvelables",
            "axes": "Mini-réseaux solaires, stockage et efficacité énergétique.",
            "projet_incubation": "NON",
            "capacite_binomes": 2,
            "projets_en_cours": 5,
            "amplitude_horaire": "HEURES_OUVREES",
            "deja_accueilli": "NON",
            "equipements": "Banc d'essai photovoltaïque, analyseur de réseau.",
            "etat_equipements": "MISE_A_NIVEAU",
            "internet": "INSTABLE",
            "electricite": "COUPURES_SANS_SECOURS",
            "produits_risque": "NON",
            "epi": "PARTIEL",
            "assurance_rc": "A_VERIFIER",
            "accord_entreprise": "NON",
            "compensation": "OUI",
            "versement_mode": "BANQUE_INSTITUTIONNEL",
            "versement_numero": "00022-09876543210-34",
            "versement_etablissement": "Banque de démonstration",
        },
        "signatory": "Clarisse Mbuyi",
        "decision": {
            "decision": "AJOURNEE",
            "review_answers": {"visite_site": "REQUISE", "conformite_securite": "A_AMELIORER", "conflit_bloquant": "NON"},
            "follow_up": "Visite de site à programmer ; attestation d'assurance attendue.",
            "applicant_message": "Votre fiche est ajournée : joignez l'attestation d'assurance responsabilité civile et l'inventaire "
            "détaillé des équipements, puis soumettez-la à nouveau.",
        },
    },
    arbitrage_data.PRINCIPALS[0]["email"]: {
        "kind": "DONNEUR_ORDRES",
        "answers": {
            "raison_sociale": arbitrage_data.PRINCIPALS[0]["entity"]["name"],
            "forme_juridique": "Société anonyme",
            "rccm": arbitrage_data.PRINCIPALS[0]["entity"]["rccm"],
            "numero_impot": arbitrage_data.PRINCIPALS[0]["entity"]["nif"],
            "statut": "PRIVEE",
            "siege": "Boulevard Laurent-Désiré Kabila, Kolwezi, Lualaba",
            "representant_legal": "Jean-Baptiste Kalenga Mukendi, administrateur délégué",
            "mandat": "PLEIN_DROIT",
            "point_contact": "Aimée Tshibanda, responsable contenu local",
            "telephone": "+243 997 900 100",
            "email": "contenu-local@nzuri-cuivre.demo.cd",
            "secteur": "MINES",
            "effectif": "1 850 salariés",
            "chiffre_affaires": "Environ 400 millions USD",
            "soumise_loi_018": "OUI",
            "statut_conformite": "EN_COURS",
            "part_fournisseurs_locaux": "Environ 32 %",
            "verrous_deposes": "NON",
            "commande_ferme": "NON",
            "volume_achats": "Environ 120 millions USD par an",
            "budget_pme_gcl": "2 à 3 millions USD par an",
            "horizon_commande": "6_12_MOIS",
            "marches_publics": "ACHAT_DIRECT",
            "referent_technique": "Ir. Patrick Mutombo, chef du service maintenance",
            "accueil_site": "ACCES_LIMITE",
            "accueil_site_precision": "Usine hydrométallurgique accessible avec accompagnement HSE.",
            "frequence_echange": "MENSUELLE",
            "type_acces": "Visite de site, données techniques anonymisées, entretiens avec le personnel de maintenance.",
            "duree_engagement": "J6",
            "site_risque": "OUI",
            "epi_visiteurs": "SYSTEMATIQUEMENT",
            "assurance_visiteurs": "ENTREPRISE",
            "visite_mineurs": "SITE_NON_ADAPTE",
            "conflit_interets": "NON",
        },
        "signatory": "Jean-Baptiste Kalenga Mukendi",
        "function": "Administrateur délégué",
        "decision": {
            "decision": "RECEVABLE",
            "review_answers": {
                "secteur_confirme": "Mines",
                "conformite_018_verifiee": "OUI",
                "historique_verifie": "SANS_OBJET",
                "habilitation_verifiee": "OUI",
                "marches_publics_anticipes": "OUI",
                "securite_site": "SATISFAISANTE",
                "vigilance_mineurs": "SITE_NON_ADAPTE",
                "seg_initial": 72,
                "conflit_bloquant": "NON",
            },
        },
    },
    legacy_data.COMPANIES[0]["email"]: {
        "kind": "DONNEUR_ORDRES",
        "answers": {
            "forme_juridique": "Société à responsabilité limitée",
            "statut": "PRIVEE",
            "representant_legal": "Gérant de Kivu Mining Services SARL",
            "mandat": "PLEIN_DROIT",
            "telephone": "+243 997 300 200",
            "email": legacy_data.COMPANIES[0]["email"],
            "secteur": "MINES",
            "effectif": "140 salariés",
            "soumise_loi_018": "A_VERIFIER",
            "statut_conformite": "NON_EVALUE",
            "part_fournisseurs_locaux": "Environ 60 %",
            "verrous_deposes": "OUI",
            "historique_verrous": "Un verrou en cours d'instruction (maintenance prédictive des broyeurs).",
            "commande_ferme": "NON",
            "volume_achats": "Environ 6 millions USD par an",
            "budget_pme_gcl": "300 000 USD par an",
            "horizon_commande": "MOINS_6_MOIS",
            "marches_publics": "ACHAT_DIRECT",
            "referent_technique": "Chef d'atelier maintenance",
            "accueil_site": "SANS_RESERVE",
            "frequence_echange": "JALONS",
            "type_acces": "Visite d'atelier et historique des pannes.",
            "duree_engagement": "J4",
            "site_risque": "NON",
            "assurance_visiteurs": "A_CLARIFIER",
            "visite_mineurs": "SANS_OBJET",
            "conflit_interets": "NON",
        },
        "signatory": "Gérant",
        "function": "Gérant",
    },
}


def _clean(definition, answers: dict, provided: dict) -> dict:
    """Garde les reponses structurees de l'echantillon, jamais les textes generiques : seuls les textes fournis restent."""
    structured = (CHOICE, MULTI, CHECKBOX, MATRIX, TABLE)
    out = {}
    for f in definition.all_fields():
        if f.name in provided:
            out[f.name] = provided[f.name]
        elif f.name in answers and f.type in structured:
            out[f.name] = answers[f.name]
    for key, value in provided.items():
        out.setdefault(key, value)
    for d in definition.declarations:
        out[d.name] = True
    return out


def _attach_documents(user: User, definition, slug: str) -> None:
    state = services.my_fiche(user.id, slug)["fiche"]
    reused = {r["slot"] for r in state["reused_documents"]}
    required = {m["field"].split(":", 1)[1] for m in state["missing"] if m["field"].startswith("document:")}
    for slot in definition.documents:
        if slot.code in reused or slot.code not in required:
            continue
        document = upload_scanned(
            make_pdf(slot.label[:70], [f"{definition.form_code} · {user.full_name}", "Pièce de démonstration."]),
            f"{slot.code}.pdf",
            user.id,
            "CONFIDENTIAL",
        )
        services.attach_document(user.id, slug, document.id, slot.code)


def _showcase(user: User, spec: dict, admin: User) -> None:
    definition = CURRENT[spec["kind"]]
    slug = SLUG[spec["kind"]]
    skip = LINKED + (("kyu.",) if spec.get("kyu") else ())
    base = sample_answers(definition, skip_sources=skip)
    answers = _clean(definition, base, spec["answers"])
    if spec.get("kyu"):
        answers = {
            k: v for k, v in answers.items() if (definition.get_field(k) is None or not definition.get_field(k).source.startswith("kyu."))
        }
    header = {"answers": answers, "signatory_name": spec["signatory"], "signatory_function": spec.get("function", "")}
    services.save_draft(user.id, slug, header)
    _attach_documents(user, definition, slug)
    services.submit(user.id, slug)
    decision = spec.get("decision")
    if decision:
        fiche = services.latest_fiche(user.id, definition.kind)
        services.admin_decide(fiche.id, decision, admin.id)


def _student_draft(user: User) -> dict:
    profile = StudentProfile.objects.select_related("university").filter(user=user).first()
    university = (profile.university.acronym or "").upper() if profile and profile.university else ""
    answers = {"nationalite": "Congolaise", "majorite": "MAJEUR", "eligibilite": True}
    if university in ("UNIKIN", "UPC", "UNILU", "UNIGA"):
        answers["universite"] = university
    elif profile and profile.university:
        answers.update({"universite": "AUTRE", "universite_precision": profile.university.name})
    if profile and profile.faculty:
        answers["faculte"] = profile.faculty[:200]
    if profile and profile.program:
        answers["filiere"] = profile.program[:200]
    if profile and profile.level in ("LICENCE", "MASTER", "DOCTORAT"):
        answers["statut_academique"] = profile.level
    return answers


def _draft(user: User, kind: str) -> None:
    """Brouillon commence : premieres rubriques seulement (le tableau de bord invite a le completer)."""
    if kind == "ETUDIANT":
        answers = _student_draft(user)
    elif kind == "ENCADREUR":
        answers = {"nationalite": "Congolaise", "statut": "TITULAIRE"}
    elif kind == "LABORATOIRE":
        answers = {"directeur": f"{user.full_name}, responsable"}
    else:
        answers = {"statut": "PRIVEE", "representant_legal": user.full_name}
    services.save_draft(user.id, SLUG[kind], {"answers": answers})


def _accounts() -> list[tuple[str, str]]:
    """(e-mail, type de fiche) des comptes de demonstration concernes."""
    out = [(s["email"], "ETUDIANT") for s in legacy_data.STUDENTS]
    out += [(a[0], "ETUDIANT") for a in kyu_seed.APPLICANTS if a[3] == "VALIDATED"]
    out.append((research_seed.RESEARCHER["email"], "ETUDIANT"))
    out += [(m["email"], "ENCADREUR") for m in legacy_data.MENTORS if m["role"] == "PROFESSOR"]
    out += [(c["responsible"][0], "LABORATOIRE") for c in research_seed.CENTERS]
    out += [(c["email"], "DONNEUR_ORDRES") for c in legacy_data.COMPANIES]
    out += [(p["email"], "DONNEUR_ORDRES") for p in arbitrage_data.PRINCIPALS]
    return out


def seed_registration(admin: User, log) -> None:
    log("Seed: fiches d'enregistrement des profils (FE-GCL-*-2026)...")
    created = 0
    for email, kind in _accounts():
        user = User.objects.filter(email=email, status="ACTIVE").first()
        if user is None or RegistrationFiche.objects.filter(user=user, kind=kind).exists():
            continue
        spec = SHOWCASE.get(email)
        if spec and spec["kind"] == kind:
            _showcase(user, spec, admin)
        else:
            _draft(user, kind)
        created += 1
    log(f"  -> {created} fiche(s) d'enregistrement creee(s)")


def reset_registration(users) -> int:
    """`--reset-demo` : fiches des comptes de demonstration (pieces jointes et decisions en cascade)."""
    return RegistrationFiche.objects.filter(user__in=users).delete()[0]
