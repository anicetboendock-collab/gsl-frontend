"""
Documents du Programme fournis avec le dossier des contenus v3.1 (pack developpeur) et mis a
disposition dans la rubrique « A consulter » des tableaux de bord (`LibraryDocument`).

Les fichiers publies sont ranges dans `documents/bibliotheque/` (seul l'arbre `backend/` est
deploye) et charges en base par `python manage.py load_library_documents` (idempotent : un
fichier inchange n'est pas recharge ; une nouvelle version remplace le fichier de la fiche).

- La note methodologique des calculateurs TCO (version 2026.10) est publiee telle quelle.
- Les deux classeurs (grille IVP-MPME version 3, plan de conformite au contenu local) sont publies
  vides : « les exemples de demonstration contenus dans les fichiers de reference (raisons
  sociales et numeros fictifs) ne doivent jamais apparaitre pour un utilisateur reel » (Partie C,
  outils integres). Les formules, baremes, listes de notes admises et parametres sont conserves ;
  seules les cellules de saisie de l'exemple (cadrage de l'entreprise, notes, constats d'audit,
  date) sont videes. Regeneration : `python manage.py prepare_library_files`.
- Dossier v7.5 (1er novembre 2026) : documents valides reserves aux tableaux de bord
  (`docs/contenus/documents-valides/09_Sur_demande_et_tableau_de_bord/`, index p. 3-4). Grille TRL,
  modele et classeur DTI, classeurs ISF et IIAC, grille IVP-MPME version 4, Barometre des
  fournisseurs, Fiche environnement-qualite, lettre de plaidoyer aux institutions, fiche
  d'inscription des particuliers. Jamais sous `public/` : servis par la bibliotheque (fichier
  chiffre, acces limite aux profils dont « Mes documents » ou « Vos outils » cite le code,
  `dashboards.catalog`). Les classeurs sont publies vides : toutes les valeurs saisies de
  l'exemple fictif (cellules saumon, ou jaunes des feuilles de saisie) sont effacees, les
  formules, listes et parametres conserves. Les documents « sur demande » du meme dossier
  (convention tripartite RSE, offre de services conformite, Pack Maturite 2027) et les outils des
  auditeurs (questionnaire des salaries, Indice d'integrite, Barometre citoyen) ne sont pas
  publies dans les tableaux de bord.
"""

import hashlib
from dataclasses import dataclass, field
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
LIBRARY_DIR = BASE_DIR / "bibliotheque"
CONTENUS_DIR = BASE_DIR.parent.parent / "docs" / "contenus"
PACK_DIR = CONTENUS_DIR / "pack-v3.1"
VALIDATED_DIR = "documents-valides/09_Sur_demande_et_tableau_de_bord"
PDF = "application/pdf"

DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"


@dataclass(frozen=True)
class LibraryFile:
    code: str
    title: str
    filename: str
    mime: str
    version: str
    source: str  # chemin relatif dans le pack developpeur
    description: str = ""
    # Classeur : cellules de l'exemple a vider (feuille active) et commentaires a retirer.
    blank_cells: tuple[str, ...] = ()
    blank_ranges: tuple[str, ...] = ()
    audiences: tuple[str, ...] = field(default=())
    # Dossier source relatif a `docs/contenus/` ; vide : pack developpeur v3.1 (`pack_dir`).
    origin: str = ""
    # Classeur a plusieurs feuilles : (feuille, couleurs de fond des cellules de l'exemple a vider).
    blank_fills: tuple[tuple[str, tuple[str, ...]], ...] = ()
    # Fichier publie a l'identique (octet pour octet), sans vider aucune cellule.
    verbatim: bool = False
    # Acces restreint a ces roles (aucun autre profil, quel que soit l'espace) ; vide : regles du catalogue.
    roles: tuple[str, ...] = ()
    # Rubrique dediee d'un tableau de bord (jamais listee dans « A consulter »).
    rubrique: str = ""
    # Note GCL-SITE-2026-11-TRA : document contenant le budget du Programme, reserve aux comptes valides par la
    # Coordination Generale (`documents.partner_access.is_validated_partner`), en plus de `roles`.
    validated: bool = False

    @property
    def path(self) -> Path:
        return LIBRARY_DIR / self.filename

    def source_path(self, pack_dir: Path = PACK_DIR) -> Path:
        return (CONTENUS_DIR / self.origin if self.origin else pack_dir) / self.source


SAUMON = ("FCE4D6",)  # cellules de l'exemple fictif (legende « valeurs saumon » des classeurs du dispositif de mesure)
JAUNE = ("FFF2CC",)  # cellules « a remplir » des feuilles de saisie


def _validated(code, title, filename, mime, version, description, **extra) -> "LibraryFile":
    return LibraryFile(
        code=code,
        title=title,
        filename=filename,
        mime=mime,
        version=version,
        source=filename,
        description=description,
        origin=VALIDATED_DIR,
        **extra,
    )


LIBRARY_FILES: tuple[LibraryFile, ...] = (
    LibraryFile(
        code="note-methodologique-tco",
        title="Note méthodologique des calculateurs TCO (version 2026.10)",
        filename="Note_Methodologique_Calculateurs_TCO_GCL_v2026.10.docx",
        mime=DOCX,
        version="2026.10",
        source="Calculateurs_TCO/Note_Methodologique_Calculateurs_TCO_GCL_v2026.10.docx",
        description="Formules, hypothèses, limites et protocole de validation des calculateurs TCO, à titre indicatif.",
    ),
    LibraryFile(
        code="classeur-ivp-pme",
        title="Classeur IVP-MPME : Grille de l'Indice de Valeur Partagée (version 3)",
        filename="Grille_IVP_PME_GENERATION_CONTENU_LOCAL_v3.xlsx",
        mime=XLSX,
        version="3",
        source="Classeurs/Grille_IVP_PME_GENERATION_CONTENU_LOCAL_v3.xlsx",
        description="Classeur Excel vierge, formules et barème identiques à la grille en ligne.",
        # Cadrage (raison sociale, ARSP, secteur, territoire, effectif, masse salariale), constats
        # d'audit social de l'exemple et date de validation.
        blank_cells=("C5", "F5", "C6", "F6", "C7", "F7", "D37", "D39", "C44"),
        blank_ranges=("E12:E32",),
    ),
    LibraryFile(
        code="classeur-pcl",
        title="Classeur IVP : Plan de conformité au contenu local",
        filename="IVP_Plan_Conformite_Contenu_Local.xlsx",
        mime=XLSX,
        version="pack v3.1",
        source="Classeurs/IVP_Plan_Conformite_Contenu_Local.xlsx",
        description="Classeur Excel vierge du plan de conformité, formules et barème identiques à la grille en ligne.",
        # Cadrage du donneur d'ordre de l'exemple (raison sociale, statut du plan, secteur, periode,
        # budget d'achats) et statut affiche en dur sous le score. La cible minimale (E7) est conservee.
        blank_cells=("B5", "E5", "B6", "E6", "B7", "F34"),
        blank_ranges=("E12:E32",),
    ),
    # --- Dossier v7.5 : documents valides des tableaux de bord -------------------------------------------
    _validated(
        "grille-trl",
        "Grille d'évaluation et de certification TRL (GCL-TRL-2026-01)",
        "Grille_Evaluation_Certification_TRL_GCL-TRL-2026-01.xlsx",
        XLSX,
        "GCL-TRL-2026-01",
        "Classeur Excel vierge : critères des 9 niveaux (produit ou service), registre des preuves, certification.",
        blank_fills=(("Resultat", SAUMON), ("Produit", SAUMON), ("Service", SAUMON), ("Preuves", SAUMON), ("Certification", SAUMON)),
    ),
    _validated(
        "modele-dti",
        "Modèle de dossier technique d'industrialisation (GCL-DTI-2026-01)",
        "Modele_Dossier_Technique_Industrialisation_GCL-DTI-2026-01.docx",
        DOCX,
        "GCL-DTI-2026-01",
        "Modèle Word du DTI, à compléter avec son classeur.",
    ),
    _validated(
        "classeur-dti",
        "Classeur DTI : nomenclature, AMDEC, plan de contrôle, gamme (GCL-DTI-2026-01)",
        "Classeur_DTI_Nomenclature_AMDEC_Controle_GCL-DTI-2026-01.xlsx",
        XLSX,
        "GCL-DTI-2026-01",
        "Classeur Excel vierge du dossier technique d'industrialisation.",
        blank_fills=tuple((sheet, SAUMON) for sheet in ("Completude", "Synthese", "Nomenclature", "AMDEC", "Plan_controle", "Gamme")),
    ),
    _validated(
        "classeur-isf",
        "Classeur ISF : Indice de Solidité et de Fiabilité des sous-traitants (GCL-ISF-2026-01)",
        "Classeur_ISF_GCL-ISF-2026-01.xlsx",
        XLSX,
        "GCL-ISF-2026-01",
        "Classeur Excel vierge, outil privé et indicatif ; paramètres et référentiel conservés.",
        blank_fills=(("Grille", JAUNE),),
    ),
    _validated(
        "classeur-iiac",
        "Classeur IIAC : Matrice d'Intégration industrielle, d'Absorption et de Capacité (GCL-IIAC-2026-01)",
        "Classeur_IIAC_GCL-IIAC-2026-01.xlsx",
        XLSX,
        "GCL-IIAC-2026-01",
        "Classeur Excel vierge, outil privé et indicatif ; paramètres et échelles conservés.",
        blank_fills=(("Cartographie", JAUNE),),
    ),
    _validated(
        "classeur-ivp-mpme-v4",
        "Grille IVP-MPME (version 4)",
        "Grille_IVP_PME_v4.xlsx",
        XLSX,
        "4",
        "Classeur Excel vierge de la grille de diagnostic (5 piliers sur 100 points) ; paramètres conservés.",
        blank_fills=(("Grille", JAUNE), ("Fiche environnementale", JAUNE)),
    ),
    _validated(
        "barometre-fournisseurs",
        "Baromètre des fournisseurs (GCL-BDF-2026-01)",
        "Barometre_Fournisseurs_GCL-BDF-2026-01.xlsx",
        XLSX,
        "GCL-BDF-2026-01",
        "Questionnaire et classeur vierges du Baromètre des fournisseurs (réponses anonymes).",
        blank_fills=(("Saisie", SAUMON), ("Resultats", SAUMON)),
    ),
    _validated(
        "fiche-environnement-qualite",
        "Fiche annuelle environnement et qualité (GCL-FEQ-2026-01)",
        "Fiche_Environnement_Qualite_PME_GCL-FEQ-2026-01.xlsx",
        XLSX,
        "GCL-FEQ-2026-01",
        "Classeur Excel vierge de la fiche annuelle environnement et qualité de la MPME.",
        blank_fills=(("Identification", SAUMON + JAUNE), ("Environnement", SAUMON), ("Qualite", SAUMON + JAUNE)),
    ),
    _validated(
        "lettre-plaidoyer-institutions",
        "Lettre de plaidoyer aux institutions",
        "Lettre_Plaidoyer_Institutions_Contenu_Local.pdf",
        PDF,
        "2026",
        "",
    ),
    _validated(
        "fiche-inscription-particulier",
        "Fiche d'inscription Particuliers (FE-GCL-PARTICULIER-2026)",
        "Fiche_Inscription_Particuliers_FE-GCL-PARTICULIER-2026.pdf",
        PDF,
        "FE-GCL-PARTICULIER-2026",
        "",
    ),
)

# --- Integration du 6 novembre 2026 : modele economique (annexe chiffree de la Note technique GCL-NT-2026-01) ---
# Deux classeurs publies a l'identique, jamais sous `public/` : la version « bailleurs » dans la rubrique « Documents
# du Programme » des partenaires et investisseurs (bailleurs), la version INTERNE pour l'administration et
# l'Economiste en chef du projet seulement (double authentification obligatoire pour ce dernier).
INTEGRATION_DIR = "integration-2026-11-06"
RUBRIQUE_PROGRAMME = "documents-programme"
RUBRIQUE_ECONOMISTE = "economiste"
LIBRARY_FILES += (
    LibraryFile(
        code="modele-economique-bailleurs",
        title="Modèle de simulation économique (annexe chiffrée de la Note technique GCL-NT-2026-01)",
        filename="GCL_Modele_economique_simulation_annexe_bailleurs_v2.xlsx",
        mime=XLSX,
        version="v2 (novembre 2026)",
        source="GCL_Modele_economique_simulation_annexe_bailleurs_v2.xlsx",
        description="Classeur Excel des simulations (scénarios prudent, central et optimiste), chaque formule vérifiable.",
        origin=INTEGRATION_DIR,
        verbatim=True,
        roles=("PARTNER", "INVESTOR", "ADMIN"),
        rubrique=RUBRIQUE_PROGRAMME,
        # Note GCL-SITE-2026-11-TRA : document chiffre, reserve aux partenaires valides par la Coordination Generale.
        validated=True,
    ),
    LibraryFile(
        code="modele-economique-interne",
        title="Modèle de simulation économique (version interne)",
        filename="GCL_Modele_economique_simulation_interne_v2.xlsx",
        mime=XLSX,
        version="v2 (novembre 2026)",
        source="GCL_Modele_economique_simulation_interne_v2.xlsx",
        description="Version interne du classeur de simulation : réservée à l'administration et à l'Économiste en chef du projet.",
        origin=INTEGRATION_DIR,
        verbatim=True,
        roles=("ADMIN", "CHIEF_ECONOMIST"),
        rubrique=RUBRIQUE_ECONOMISTE,
    ),
)

# --- Note GCL-SITE-2026-11-TRA (12 novembre 2026) : documents contenant des montants du budget du Programme ---------
# Retires de `public/telechargements` et de /ressources ; telechargeables uniquement dans l'espace partenaire (rubrique
# « Documents du Programme ») et, pour les autorites (INSTITUTION, comptes ouverts sur invitation), dans « A consulter »,
# apres connexion, par les comptes valides par la Coordination Generale. Publies a l'identique (octet pour octet).
TRANSPARENCE_DIR = "documents-valides/08_Transparence_et_Programme"
BUDGET_ROLES = ("PARTNER", "INVESTOR", "INSTITUTION", "ADMIN")
LIBRARY_FILES += (
    LibraryFile(
        code="protocole-transparence",
        title="Protocole de transparence financière (PTF-GCL-2026)",
        filename="Protocole_Transparence_Financiere_GCL_PTF-2026.pdf",
        mime=PDF,
        version="PTF-GCL-2026",
        source="Protocole_Transparence_Financiere_GCL_PTF-2026.pdf",
        description="Règles de gestion, de suivi et de contrôle des fonds confiés, et informations auxquelles chaque partenaire a accès.",
        origin=TRANSPARENCE_DIR,
        verbatim=True,
        roles=BUDGET_ROLES,
        rubrique=RUBRIQUE_PROGRAMME,
        validated=True,
    ),
    LibraryFile(
        code="note-technique-modele-economique",
        title="Note technique : notre modèle économique et l'Indice de Valeur Partagée (GCL-NT-2026-01)",
        filename="GCL_Note_technique_modele_economique_v2_nov2026.pdf",
        mime=PDF,
        version="v2 (novembre 2026)",
        source="NOTRE APPROCHE ECONOMIQUE ET L'IVP.pdf",
        description="Cadre analytique, modèle d'évaluation financière et économique et simulations en trois scénarios.",
        origin=INTEGRATION_DIR,
        verbatim=True,
        roles=BUDGET_ROLES,
        rubrique=RUBRIQUE_PROGRAMME,
        validated=True,
    ),
    LibraryFile(
        code="synthese-plan-strategique",
        title="Synthèse du Plan stratégique 2027-2031 (GCL-PS-2026-01-S)",
        filename="Synthese_Plan_Strategique_GCL_2027-2031_GCL-PS-2026-01-S.pdf",
        mime=PDF,
        version="GCL-PS-2026-01-S",
        source="Synthese_Plan_Strategique_GCL_2027-2031_GCL-PS-2026-01-S.pdf",
        description="Synthèse du plan adopté par le Conseil d'Administration le 16 septembre 2026, avec le budget des activités 2027-2028.",
        origin=TRANSPARENCE_DIR,
        verbatim=True,
        roles=BUDGET_ROLES,
        rubrique=RUBRIQUE_PROGRAMME,
        validated=True,
    ),
)

# --- Note GCL-SITE-2026-11-EF (19 novembre 2026, chapitre 8.2) : rubrique Elle Fournit des donneurs d'ordre ------------
# Calculateur TCO Elle Fournit (GCL-EF-CL-2026-03) publie a l'identique : ses colonnes « Exemple » sont annoncees comme
# telles dans le classeur (achat generique, aucune raison sociale ni aucun montant du Programme). Jamais sous `public/`.
ELLE_FOURNIT_DIR = "mises-a-jour-2026-11-19/src"
RUBRIQUE_ELLE_FOURNIT_DONNEURS = "elle-fournit-donneurs"
LIBRARY_FILES += (
    LibraryFile(
        code="calculateur-tco-elle-fournit",
        title="Calculateur TCO Elle Fournit (GCL-EF-CL-2026-03)",
        filename="Calculateur_TCO_Elle_Fournit_GCL-EF-CL-2026-03.xlsx",
        mime=XLSX,
        version="1.0 (novembre 2026)",
        source="Calculateur_TCO_Elle_Fournit_GCL-EF-CL-2026-03.xlsx",
        description=(
            "Classeur Excel : comparez le coût total d'un fournisseur actuel et d'une fournisseuse Elle Fournit, et estimez "
            "les points gagnés à l'Indice Genre du Contenu Local."
        ),
        origin=ELLE_FOURNIT_DIR,
        verbatim=True,
        roles=("PRINCIPAL", "ADMIN"),
        rubrique=RUBRIQUE_ELLE_FOURNIT_DONNEURS,
    ),
)

# --- Guichet Brevets Cle en Main (envoi du 23 novembre 2026) : lettres d'accompagnement du Pack Bienvenue -------------
# Modeles GCL-GBC-2026-03 (projet v1.0) : lettre au donneur d'ordre et message type a ses fournisseurs etrangers, lettres
# aux institutions (Affaires etrangeres, ambassades, Industrie, ANAPI...). Demande du 23 novembre 2026 : dans les tableaux
# de bord des donneurs d'ordre et des institutions, qui les signent ou les relaient. Publie a l'identique, jamais sous
# `public/`.
GUICHET_BREVETS_DIR = "mises-a-jour-2026-11-23/src"
RUBRIQUE_GUICHET_BREVETS = "guichet-brevets-lettres"
LIBRARY_FILES += (
    LibraryFile(
        code="lettres-accompagnement-pack-bienvenue",
        title="Lettres d'accompagnement du Pack Bienvenue (GCL-GBC-2026-03)",
        filename="Lettres_Accompagnement_Pack_Bienvenue_GCL.pdf",
        mime=PDF,
        version="Projet v1.0 (novembre 2026)",
        source="Lettres_Accompagnement_Pack_Bienvenue_GCL.pdf",
        description=(
            "Neuf modèles de lettres, en français et en anglais, pour diffuser le Pack Bienvenue du Guichet Brevets Clé en "
            "Main : donneur d'ordre et message à ses fournisseurs étrangers, Affaires étrangères, ambassades, chambres de "
            "commerce, détenteurs de technologies, Industrie, ANAPI et universités."
        ),
        origin=GUICHET_BREVETS_DIR,
        verbatim=True,
        roles=("PRINCIPAL", "INSTITUTION", "PUBLIC_BUYER", "ADMIN"),
        rubrique=RUBRIQUE_GUICHET_BREVETS,
    ),
)

BY_CODE = {f.code: f for f in LIBRARY_FILES}
# Fiches a acces restreint : {code: roles admis}. Verifie avant toute autre regle (dashboards.documents).
RESTRICTED_CODES = {f.code: f.roles for f in LIBRARY_FILES if f.roles}
# Fiches reservees, en plus, aux comptes valides par la Coordination Generale (budget du Programme).
VALIDATED_CODES = frozenset(f.code for f in LIBRARY_FILES if f.validated)


def rubrique_codes(rubrique: str) -> list[str]:
    return [f.code for f in LIBRARY_FILES if f.rubrique == rubrique]


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def blank_workbook(spec: LibraryFile, source: Path, target: Path) -> None:
    """Copie vierge d'un classeur : cellules de saisie de l'exemple videes, formules conservees."""
    import datetime

    import openpyxl
    from openpyxl.cell.cell import MergedCell

    workbook = openpyxl.load_workbook(source)
    sheet = workbook.active
    cells = list(spec.blank_cells)
    for ref in spec.blank_ranges:
        for row in sheet[ref]:
            cells.extend(c.coordinate for c in row)
    for ref in cells:
        cell = sheet[ref]
        if isinstance(cell, MergedCell):
            continue  # cellule couverte par une fusion : seule la cellule d'ancrage porte une valeur
        if isinstance(cell.value, str) and cell.value.startswith("="):
            continue  # une formule n'est jamais videe
        cell.value = None
        cell.comment = None
    fixed = datetime.datetime(2026, 10, 23)
    workbook.properties.creator = "Incubateur Génération Contenu Local"
    workbook.properties.lastModifiedBy = "Plateforme GCL"
    workbook.properties.created = fixed
    workbook.properties.modified = fixed
    target.parent.mkdir(parents=True, exist_ok=True)
    workbook.save(target)


def blank_filled_cells(spec: LibraryFile, source: Path, target: Path) -> None:
    """Copie vierge d'un classeur a plusieurs feuilles : valeurs de l'exemple (cellules colorees) effacees, formules conservees."""
    import datetime

    import openpyxl
    from openpyxl.cell.cell import MergedCell

    workbook = openpyxl.load_workbook(source)
    for sheet_name, colors in spec.blank_fills:
        sheet = workbook[sheet_name]
        for row in sheet.iter_rows():
            for cell in row:
                if isinstance(cell, MergedCell) or cell.value is None:
                    continue
                if isinstance(cell.value, str) and cell.value.startswith("="):
                    continue
                fill = cell.fill
                rgb = fill.fgColor.rgb if fill is not None and fill.fill_type else None
                if isinstance(rgb, str) and rgb[-6:].upper() in colors:
                    cell.value = None
                    cell.comment = None
    fixed = datetime.datetime(2026, 11, 1)
    workbook.properties.creator = "Incubateur Génération Contenu Local"
    workbook.properties.lastModifiedBy = "Plateforme GCL"
    workbook.properties.created = fixed
    workbook.properties.modified = fixed
    target.parent.mkdir(parents=True, exist_ok=True)
    workbook.save(target)


def prepare(pack_dir: Path = PACK_DIR, output_dir: Path = LIBRARY_DIR) -> list[Path]:
    """Copie les fichiers sources dans `documents/bibliotheque/` (classeurs vides de leur exemple)."""
    written = []
    for spec in LIBRARY_FILES:
        source = spec.source_path(pack_dir)
        target = output_dir / spec.filename
        if spec.verbatim:
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(source.read_bytes())
        elif spec.blank_fills:
            blank_filled_cells(spec, source, target)
        elif spec.mime == XLSX:
            blank_workbook(spec, source, target)
        else:
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(source.read_bytes())
        written.append(target)
    return written


def load(owner_id, *, stdout=None) -> dict[str, str]:
    """
    Cree ou met a jour la fiche de bibliotheque de chaque fichier (publiee). Idempotent : un
    fichier dont l'empreinte est celle du document deja rattache n'est pas recharge. Une fiche
    creee a la main par l'administration (`created_by` renseigne) n'est jamais remplacee.
    Renvoie {code: "created" | "updated" | "unchanged" | "skipped"}.
    """
    from django.db import transaction
    from django.utils import timezone

    from core.audit import write_audit_log
    from core.enums import DocumentConfidentiality, ScanStatus
    from core.storage import put_encrypted_object
    from documents import tasks
    from documents.models import Document, LibraryDocument
    from documents.services import antivirus_enabled

    result = {}
    for spec in LIBRARY_FILES:
        if not spec.path.exists():
            result[spec.code] = "skipped"
            continue
        data = spec.path.read_bytes()
        checksum = hashlib.sha256(data).hexdigest()
        entries = list(LibraryDocument.objects.select_related("document").filter(code=spec.code).order_by("created_at"))
        manual = [e for e in entries if e.created_by_id is not None]
        if manual:
            result[spec.code] = "skipped"  # l'administration a sa propre fiche : elle prevaut
            continue
        entry = entries[0] if entries else None
        if entry and entry.document and entry.document.checksum_sha256 == checksum and entry.is_published:
            result[spec.code] = "unchanged"
            continue
        meta = put_encrypted_object(data, f"bibliotheque/{owner_id}", spec.filename)
        with transaction.atomic():
            document = Document.objects.create(
                owner_id=owner_id,
                original_name=spec.filename,
                mime_type=spec.mime,
                size_bytes=meta["size_bytes"],
                storage_key=meta["storage_key"],
                checksum_sha256=meta["checksum_sha256"],
                encryption_iv_base64=meta["encryption_iv_base64"],
                confidentiality=DocumentConfidentiality.INTERNAL,
                **({"scan_status": ScanStatus.NOT_SCANNED, "scanned_at": timezone.now()} if not antivirus_enabled() else {}),
            )
            state = "updated" if entry else "created"
            if entry is None:
                entry = LibraryDocument(code=spec.code)
            entry.title = spec.title
            entry.description = spec.description
            entry.audiences = list(spec.audiences)
            entry.version = spec.version
            entry.document = document
            entry.is_published = True
            entry.save()
            write_audit_log(
                user_id=owner_id,
                action="library.load",
                resource_type="LibraryDocument",
                resource_id=entry.id,
                after={"code": spec.code, "version": spec.version, "checksum": checksum},
            )
            if antivirus_enabled():
                document_id = str(document.id)
                transaction.on_commit(lambda document_id=document_id: tasks.scan_document.delay(document_id))
        result[spec.code] = state
    return result
