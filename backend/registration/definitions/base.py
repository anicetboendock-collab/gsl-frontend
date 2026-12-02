"""
Langage de description des fiches d'enregistrement (FE-GCL-*-2026).

Une fiche est decrite UNE fois, ici, par sections et champs : le meme objet sert a
- construire le serializer strict de la version de la fiche (registration.validation) ;
- calculer les rubriques manquantes et la progression ;
- rendre le formulaire dans le front (servi tel quel par l'API, `definition_dict`).

Textes : repris a l'identique des fiches du client (accents compris). Les encadres
« ENCADRE DE VERIFICATION » et les mentions « [a confirmer] » des fiches sont des notes
internes : ils ne sont jamais publies ; les valeurs concernees sont des parametres de
l'administration (registration.params), avec une valeur par defaut signalee comme telle.

Conditions (`When`) : `field` est le nom d'un champ de la fiche (ou `candidate_status`,
colonne de la fiche) ; la condition est vraie si la valeur du champ figure dans `values`
(pour une liste de cases, si l'une des cases cochees y figure). `negate` inverse le test.
"""

from __future__ import annotations

from dataclasses import dataclass

from matching.domains import fiche_choices as _domain_choices

TEXT, TEXTAREA, DATE, EMAIL, PHONE, NUMBER = "text", "textarea", "date", "email", "phone", "number"
CHOICE, MULTI, CHECKBOX, MATRIX, TABLE = "choice", "multi", "checkbox", "matrix", "table"
FIELD_TYPES = (TEXT, TEXTAREA, DATE, EMAIL, PHONE, NUMBER, CHOICE, MULTI, CHECKBOX, MATRIX, TABLE)


@dataclass(frozen=True)
class When:
    field: str
    values: tuple = (True,)
    negate: bool = False

    def as_dict(self) -> dict:
        return {"field": self.field, "values": list(self.values), "negate": self.negate}


@dataclass(frozen=True)
class Option:
    value: str
    label: str
    # Case suivie d'une zone libre (« Autre : ___ », « Oui — préciser : ___ ») : `<champ>_precision`.
    precision: bool = False
    precision_label: str = ""


@dataclass(frozen=True)
class Column:
    """Colonne d'une grille a cocher (`matrix`)."""

    name: str
    label: str
    options: tuple[Option, ...]


@dataclass(frozen=True)
class Row:
    name: str
    label: str
    # Grille a saisir (`table`) : type de la valeur de la ligne (texte ou nombre).
    input: str = TEXT


@dataclass(frozen=True)
class Field:
    name: str
    label: str
    type: str = TEXT
    # True : obligatoire ; When : obligatoire si la condition est vraie ; False : facultatif.
    required: bool | When = True
    options: tuple[Option, ...] = ()
    help: str = ""
    show_if: When | None = None
    max_length: int | None = None
    minimum: int | None = None
    maximum: int | None = None
    rows: tuple[Row, ...] = ()
    columns: tuple[Column, ...] = ()
    row_header: str = ""
    # Valeur portee par une colonne reelle (compte, profil, centre) ou par le KYU : jamais dans `answers`.
    source: str = ""
    # Donnee bancaire : chiffree au repos dans `answers`.
    sensitive: bool = False
    placeholder: str = ""

    def __post_init__(self):
        if self.type not in FIELD_TYPES:
            raise ValueError(f"Type de champ inconnu : {self.type}")


@dataclass(frozen=True)
class Note:
    """Encadre explicatif de la fiche (« POURQUOI CE CHAMP COMPTE »...), affiche tel quel."""

    title: str
    text: str


@dataclass(frozen=True)
class Section:
    id: str
    title: str
    intro: str = ""
    fields: tuple[Field, ...] = ()
    notes: tuple[Note, ...] = ()
    # Sous-section (6.1, 7.2...) : rendue sous la section qui la precede.
    level: int = 1
    # Mention de la fiche (« Obligatoire », « Facultatif à ce stade »...), affichee dans le titre.
    badge: str = ""
    show_if: When | None = None
    # Parametre d'administration affiche en tete de section (texte « a confirmer » arbitre par la direction).
    notice_param: str = ""


@dataclass(frozen=True)
class DocumentSlot:
    code: str
    label: str
    required: bool | When = True
    # Piece deja recueillie par le KYU (etudiant au dossier valide) : rien a deposer.
    kyu_reuse: bool = False


@dataclass(frozen=True)
class Declaration:
    """Case d'engagement de la section « Déclaration et engagement » (jamais pré-cochée)."""

    name: str
    label: str


@dataclass(frozen=True)
class FicheDefinition:
    kind: str
    slug: str
    form_code: str
    version: str
    reference_prefix: str
    title: str
    subtitle: str
    confidentiality: str
    sections: tuple[Section, ...]
    documents: tuple[DocumentSlot, ...]
    documents_title: str
    declarations: tuple[Declaration, ...]
    declarations_title: str
    signature_label: str
    source_options: tuple[Option, ...] = ()
    has_application_type: bool = False
    signature_function_label: str = ""
    # Cadre reserve a GCL : champs de la decision propres a la fiche (hors recevabilite et suite donnee).
    review_fields: tuple[Field, ...] = ()
    # Regles transverses (champ, message) evaluees en plus des champs obligatoires.
    checks: tuple = ()
    # Champs de `answers` resumes dans les colonnes de la fiche (liste de l'administration).
    display_name_field: str = ""
    domain_field: str = ""
    roles: tuple[str, ...] = ()
    # Champs rendus avec les declarations (consentement facultatif au temoignage...).
    declaration_fields: tuple[Field, ...] = ()
    # Champs du cadre reserve visibles du candidat, en lecture seule (« Statut dans le parcours »).
    public_review_fields: tuple[str, ...] = ()

    # --- Acces ---

    def all_fields(self) -> list[Field]:
        return [f for s in self.sections for f in s.fields] + list(self.declaration_fields)

    def get_field(self, name: str) -> Field | None:
        return next((f for f in self.all_fields() if f.name == name), None)

    def section_of(self, name: str) -> Section | None:
        return next((s for s in self.sections if any(f.name == name for f in s.fields)), None)


# --- Options partagees ---------------------------------------------------------------------------

YES, NO = Option("OUI", "Oui"), Option("NON", "Non")
YES_SPECIFY = Option("OUI", "Oui, préciser", precision=True)
OTHER = Option("AUTRE", "Autre", precision=True)

UNIVERSITIES = (Option("UNIKIN", "UNIKIN"), Option("UPC", "UPC"), Option("UNILU", "UNILU"), Option("UNIGA", "UNIGA"))

# Referentiel unique des domaines de competence (matching.domains), partage par les fiches, les problematiques et
# les guichets : les codes historiques des fiches y sont conserves, les domaines nommes par le client (energie,
# environnement, agriculture, technologie) et ceux des 12 guichets s'y ajoutent (plan d'integration, §2.2).
DOMAINS = (*(Option(code, label) for code, label in _domain_choices()), OTHER)
# Domaines complementaires (cases a cocher, sans « Autre ») : alimentent aussi le matching.
SECONDARY_DOMAINS = tuple(Option(code, label) for code, label in _domain_choices())

KNOWLEDGE_F = (Option("MAITRISEE", "Maîtrisée"), Option("PARTIELLE", "Partielle"), Option("INCONNUE", "Inconnue à ce jour"))

DECISIONS = (Option("RECEVABLE", "Recevable"), Option("AJOURNEE", "Ajournée"), Option("REJETEE", "Rejetée"))

DEVISE = "« Incubateur des prospérités et valeurs partagées »"


# Champs de compte communs (colonnes `users`).
def full_name_field(label: str = "Nom et prénom") -> Field:
    return Field("nom_prenom", label, source="user.full_name", max_length=200)


def phone_field(source: str = "user.phone") -> Field:
    return Field("telephone", "Téléphone", PHONE, source=source, placeholder="+243 8xx xxx xxx")


def email_field(source: str = "user.email") -> Field:
    return Field("email", "E-mail", EMAIL, source=source)


def payment_fields(
    *,
    holder: bool = True,
    mode_options: tuple[Option, ...] | None = None,
    show_if: When | None = None,
    number_label: str = "Numéro de compte ou de mobile money",
    bank_label: str = "Nom de la banque ou de l'opérateur",
    mode_label: str = "Mode de versement souhaité",
) -> tuple[Field, ...]:
    """Section « Coordonnées de versement » : sans mention « Obligatoire » dans les fiches, donc facultative."""
    options = mode_options or (Option("BANQUE", "Compte bancaire"), Option("MOBILE_MONEY", "Mobile money"), OTHER)
    fields = [
        Field("versement_mode", mode_label, CHOICE, required=False, options=options, show_if=show_if),
        Field("versement_numero", number_label, required=False, sensitive=True, max_length=60, show_if=show_if),
        Field("versement_etablissement", bank_label, required=False, max_length=150, show_if=show_if),
    ]
    if holder:
        fields.append(Field("versement_titulaire", "Titulaire du compte (si différent du candidat)", required=False, max_length=200))
    return tuple(fields)
