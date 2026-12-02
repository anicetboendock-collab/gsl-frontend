"""
Chargement initial du module Documents (note GCL-SITE-2026-11-DOC, chapitre 12) : les 28 fiches du tableau, au statut
« projet » dans l'espace des administrateurs ; les espaces de destination ne s'ouvrent qu'à l'adoption.

À ce jour, le Secrétariat Général n'a remis que deux fichiers : la politique d'archivage (GCL-ARC-2026-01) et la
politique des données (GCL-PDS-2026-01), chargées comme versions 2.0 au statut « projet ». Les 26 autres fiches sont
créées sans version, marquées « fichier attendu du Secrétariat Général » ; le dépôt se fait par le back-office.

Idempotent : une fiche existante n'est jamais modifiée (ses métadonnées appartiennent désormais au Secrétariat Général),
une version déjà déposée n'est jamais redéposée. Commande : `python manage.py charger_documents_gcl`.

Les fonctions propriétaires ne figurent pas dans le tableau du chapitre 12 : « Secrétaire Général » par défaut, à
corriger fiche par fiche dans le back-office.
"""

from dataclasses import dataclass, field
from pathlib import Path

from gestion_documentaire.models import Espace, Famille, Instance, Niveau, Profil, Rubrique

FICHIERS = Path(__file__).resolve().parent / "fichiers_initiaux"
PROPRIETAIRE_PAR_DEFAUT = "Secrétaire Général"

ADM, PUB, PART, INTRA, BEN, RES = (
    Espace.ADMINISTRATEURS,
    Espace.SITE_PUBLIC,
    Espace.PARTENAIRES,
    Espace.INTRANET,
    Espace.BENEFICIAIRES,
    Espace.RESERVE,
)
PERSONNEL = [Profil.AGENT, Profil.DIRECTION, Profil.PIONNIER, Profil.SECRETARIAT, Profil.COMMUNICATION, Profil.F4, Profil.AUDIT]


@dataclass(frozen=True)
class FicheInitiale:
    reference: str
    titre: str
    version: str
    niveau: str
    espaces: tuple[str, ...]
    rubrique: str
    famille: str
    instance: str
    fichier: str = ""
    resume_public: str = ""
    profils_autorises: tuple[str, ...] = ()
    lecture_profils: tuple[str, ...] = field(default=())
    remarque: str = ""


R = Rubrique
F = Famille
I = Instance  # noqa: E741
N = Niveau

FICHES: tuple[FicheInitiale, ...] = (
    FicheInitiale("GCL-STA-2026-01", "Statuts modifiés", "Projet", N.INTERNE, (ADM, PART, INTRA), R.GOUVERNANCE, F.REFERENCE, I.AG),
    FicheInitiale("GCL-ROI-2026-02", "Règlement intérieur révisé", "2.1", N.INTERNE, (ADM, PART, INTRA), R.GOUVERNANCE, F.REFERENCE, I.AG),
    FicheInitiale("GCL-ORG-2026-01", "Organigramme et fiches de poste", "3.0", N.INTERNE, (ADM, PART, INTRA), R.GOUVERNANCE, F.REFERENCE, I.CA),
    FicheInitiale(
        "GCL-ETH-2026-01",
        "Code d'éthique",
        "1.0",
        N.PUBLIC,
        (ADM, PUB, INTRA),
        R.GOUVERNANCE,
        F.REFERENCE,
        I.CA,
        lecture_profils=tuple(PERSONNEL + [Profil.ADMINISTRATEUR]),
    ),
    FicheInitiale(
        "GCL-CH-PIO-2026-01",
        "Charte du Corps des Pionniers",
        "1.0",
        N.PUBLIC,
        (ADM, PUB, INTRA),
        R.GOUVERNANCE,
        F.CHARTE,
        I.CA,
        lecture_profils=(Profil.PIONNIER,),
    ),
    FicheInitiale(
        "GCL-CH-PMIN-2026-01",
        "Charte de protection des mineurs",
        "1.0",
        N.PUBLIC,
        (ADM, PUB, INTRA),
        R.GOUVERNANCE,
        F.CHARTE,
        I.CA,
        remarque="Accusé de lecture des personnes au contact de mineurs : liste nominative à établir.",
    ),
    FicheInitiale("GCL-RJC-2026-01", "Règlement des jurys et des comités", "2.0", N.PUBLIC, (ADM, PUB, INTRA), R.GOUVERNANCE, F.REFERENCE, I.CA),
    FicheInitiale(
        "GCL-ANT-2026-01",
        "Charte des antennes provinciales",
        "2.0",
        N.INTERNE,
        (ADM, INTRA),
        R.GOUVERNANCE,
        F.CHARTE,
        I.CA,
        lecture_profils=(Profil.AGENT,),
    ),
    FicheInitiale("GCL-GDR-2026-01", "Guide de doctrine et de rédaction", "1.0", N.INTERNE, (INTRA,), R.GOUVERNANCE, F.REFERENCE, I.CG),
    FicheInitiale(
        "GCL-DCA-2026-01",
        "Dossier du Conseil d'Administration",
        "1.0",
        N.STRICT,
        (RES, ADM),
        R.GOUVERNANCE,
        F.REFERENCE,
        I.CA,
        profils_autorises=(Profil.ADMINISTRATEUR,),
        remarque="Espace réservé : administrateurs (profil désigné en bloc ; liste nominative possible).",
    ),
    FicheInitiale("GCL-PTBA-2027-01", "PTBA 2027", "2.0", N.CONFIDENTIEL, (ADM, PART), R.FINANCES, F.PLAN_ANNUEL, I.CA),
    FicheInitiale(
        "GCL-MP-AFC-2026-01",
        "Manuel de procédures",
        "2.0",
        N.INTERNE,
        (ADM, PART, INTRA),
        R.FINANCES,
        F.REFERENCE,
        I.CA,
        lecture_profils=(Profil.AGENT,),
    ),
    FicheInitiale(
        "GCL-DSP-2026-01",
        "Politique d'acceptation des dons",
        "2.0",
        N.INTERNE,
        (ADM, PART, INTRA, PUB),
        R.FINANCES,
        F.REFERENCE,
        I.CA,
        remarque="Résumé public sur le site : texte du résumé attendu du Secrétariat Général.",
    ),
    FicheInitiale("GCL-PROC-FP-2026-01", "Procédure Foi et Prospérité", "2.0", N.INTERNE, (ADM, INTRA, BEN), R.FINANCES, F.PROCEDURE, I.CA),
    FicheInitiale(
        "GCL-PROC-FMN-2026-01", "Règlement du fonds de mise à niveau", "2.0", N.PUBLIC, (ADM, PUB, INTRA), R.FINANCES, F.PROCEDURE, I.CA
    ),
    FicheInitiale("GCL-MRH-2026-01", "Manuel des ressources humaines", "2.0", N.INTERNE, (ADM, INTRA), R.RH, F.REFERENCE, I.CA),
    FicheInitiale(
        "GCL-LAP-2026-01",
        "Livret d'accueil",
        "1.0",
        N.INTERNE,
        (INTRA,),
        R.RH,
        F.REFERENCE,
        I.CG,
        lecture_profils=(Profil.AGENT, Profil.PIONNIER),
    ),
    FicheInitiale(
        "GCL-MAA-2026-01",
        "Manuel des achats",
        "2.0",
        N.INTERNE,
        (ADM, INTRA),
        R.ACHATS,
        F.REFERENCE,
        I.CA,
        remarque="Extrait public sur la page « Appels d'offres » : fiche distincte à créer pour l'extrait.",
    ),
    FicheInitiale(
        "GCL-PROC-ATL-2026-01", "Procédures de l'Attestation et du Label", "2.0", N.PUBLIC, (ADM, PUB, INTRA), R.PROGRAMME, F.PROCEDURE, I.CA
    ),
    FicheInitiale("GCL-PROC-BAR-2026-01", "Procédure du Baromètre", "2.0", N.PUBLIC, (ADM, PUB, INTRA), R.PROGRAMME, F.PROCEDURE, I.CA),
    FicheInitiale("GCL-MSE-2026-01", "Manuel de suivi-évaluation", "2.0", N.INTERNE, (ADM, PART, INTRA), R.SUIVI, F.REFERENCE, I.CA),
    FicheInitiale(
        "GCL-RSK-2026-01",
        "Registre des risques et plan de continuité",
        "2.0",
        N.CONFIDENTIEL,
        (ADM, INTRA),
        R.SUIVI,
        F.REFERENCE,
        I.CA,
        remarque="Destination après adoption : direction (accès par défaut du profil Direction au niveau confidentiel).",
    ),
    FicheInitiale(
        "GCL-COM-CRI-2026-01",
        "Plan de communication de crise",
        "2.0",
        N.CONFIDENTIEL,
        (ADM, RES),
        R.COMMUNICATION,
        F.REFERENCE,
        I.CA,
        remarque="Destination après adoption : cellule de crise (liste nominative à établir).",
    ),
    FicheInitiale("GCL-SES-2026-01", "Manuel des sauvegardes", "2.0", N.INTERNE, (ADM, PART, INTRA), R.SUIVI, F.REFERENCE, I.CA),
    FicheInitiale(
        "GCL-ARC-2026-01",
        "Politique d'archivage et de références documentaires",
        "2.0",
        N.INTERNE,
        (ADM, INTRA),
        R.GOUVERNANCE,
        F.REFERENCE,
        I.CA,
        fichier="Politique_Archivage_References_IGCL_v2-0.pdf",
    ),
    FicheInitiale(
        "GCL-PDS-2026-01",
        "Politique de protection des données et de sécurité informatique",
        "2.0",
        N.INTERNE,
        (ADM, INTRA),
        R.JURIDIQUE,
        F.REFERENCE,
        I.CA,
        fichier="Politique_Donnees_Securite_IGCL_v2-0.pdf",
        lecture_profils=tuple(PERSONNEL),
        remarque="Politique de confidentialité publique : page /confidentialite du site. Engagement PDS-01 : accusé de lecture.",
    ),
    FicheInitiale(
        "GCL-CG-2026-01",
        "Charte graphique et fichiers",
        "2.0",
        N.INTERNE,
        (ADM, INTRA),
        R.COMMUNICATION,
        F.CHARTE,
        I.CG,
        remarque="Destination après adoption : intranet et bibliothèque du pôle communication.",
    ),
    FicheInitiale("GCL-REF-MPE-2026-01", "Référentiel du Mémoire-projet", "", N.PUBLIC, (PUB, INTRA), R.PROGRAMME, F.REFERENTIEL, I.CG),
)


def charger(*, secretariat=None, log=print) -> dict[str, str]:
    """
    Crée les fiches manquantes et dépose les fichiers fournis (statut « projet »). `secretariat` : compte du Secrétariat
    Général qui dépose les fichiers ; sans compte, les fiches sont créées et le dépôt est reporté au prochain passage.
    Renvoie {référence: "creee" | "existante", référence+" v2.0": "deposee" | "deja-deposee" | "reportee"}.
    """
    from django.db import transaction

    from gestion_documentaire import services
    from gestion_documentaire.access import ROLE_SECRETARIAT, Lecteur
    from gestion_documentaire.models import FicheDocument, Statut

    resultat: dict[str, str] = {}
    for spec in FICHES:
        fiche = FicheDocument.objects.filter(reference=spec.reference).first()
        if fiche is None:
            with transaction.atomic():
                fiche = FicheDocument.objects.create(
                    reference=spec.reference,
                    titre=spec.titre,
                    famille=spec.famille,
                    rubrique=spec.rubrique,
                    niveau=spec.niveau,
                    espaces=list(spec.espaces),
                    profils_autorises=list(spec.profils_autorises),
                    proprietaire=PROPRIETAIRE_PAR_DEFAUT,
                    instance_adoption=spec.instance,
                    resume_public="",
                    mots_cles=[],
                    lecture_obligatoire=bool(spec.lecture_profils),
                    lecture_profils=list(spec.lecture_profils),
                    version_prevue=spec.version,
                    fichier_attendu=not spec.fichier,
                    cree_par=secretariat,
                )
                services.journal(
                    "fiche.creation",
                    user_id=secretariat.id if secretariat else None,
                    fiche=fiche,
                    niveau=fiche.niveau,
                    espaces=fiche.espaces,
                    chargement_initial=True,
                    remarque=spec.remarque or None,
                )
            resultat[spec.reference] = "creee"
        else:
            resultat[spec.reference] = "existante"
        if not spec.fichier:
            continue
        cle = f"{spec.reference} v{spec.version}"
        if fiche.versions.filter(numero=spec.version).exists():
            resultat[cle] = "deja-deposee"
            continue
        if secretariat is None:
            resultat[cle] = "reportee"
            log(f"  {cle} : dépôt reporté (aucun compte actif du Secrétariat Général).")
            continue
        chemin = FICHIERS / spec.fichier
        services.deposer_version(
            Lecteur(user_id=str(secretariat.id), roles=[ROLE_SECRETARIAT], mfa=True, nom=secretariat.full_name),
            fiche,
            numero=spec.version,
            pdf_bytes=chemin.read_bytes(),
            pdf_nom=spec.fichier,
            notes="Chargement initial (note GCL-SITE-2026-11-DOC, chapitre 12) : projet soumis au Conseil d'Administration.",
            statut=Statut.PROJET,
        )
        resultat[cle] = "deposee"
    return resultat
