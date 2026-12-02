"""
Validation des reponses du formulaire Elle Fournit (huit etapes, note GCL-SITE-2026-11-EF, chapitre 2).

1. `clean_answers` : a chaque enregistrement (brouillon ou modification apres soumission), controle STRICT des types et
   des listes de choix (un champ inconnu, une valeur hors liste ou un texte trop long sont refuses, 400) ; aucun champ
   n'est obligatoire a ce stade. Les reponses de l'ancien formulaire (`catalog.LEGACY_KEYS`) sont ignorees.
2. `issues` : a la soumission, et apres chaque modification d'un dossier soumis, champs obligatoires, obligations par
   categorie, documents (depot ou engagement clinique) et conditions d'eligibilite :
   - sexe feminin, nationalite congolaise, 18 ans au moins ;
   - categorie B : de 18 a 35 ans au 8 mars 2027 (date fixe de la campagne), activite de moins de deux ans si une
     entreprise existe deja ;
   - categorie A : entreprise constituee, au moins un an d'activite, 51 % au moins du capital et des droits de vote
     detenus par des femmes, declaration de controle et d'independance ;
   - participation a tout le Bootcamp choisi ; cinq engagements coches.
   Calcule aussi sur le brouillon pour afficher a la candidate ce qui reste a completer, etape par etape.
"""

import datetime
import re

from rest_framework import serializers

from core.errors import ValidationError
from elle_fournit import catalog as cat

SHORT, MEDIUM, LONG, ANSWER = 200, 500, 3000, 1500

INELIGIBLE_51 = (
    "Inéligible en catégorie A : une ou plusieurs femmes doivent détenir au moins 51 % du capital et des droits de vote. "
    "Si vous avez entre 18 et 35 ans au 8 mars 2027, vous pouvez candidater en catégorie B."
)


def _choice(choices: dict, **kw):
    return serializers.ChoiceField(choices=list(choices), required=False, allow_null=True, allow_blank=True, **kw)


def _text(max_length: int):
    return serializers.CharField(max_length=max_length, required=False, allow_null=True, allow_blank=True)


def _date():
    return serializers.DateField(required=False, allow_null=True)


def _bool():
    return serializers.BooleanField(required=False, allow_null=True)


def _phone():
    return serializers.RegexField(r"^\+?[0-9 ().-]{8,20}$", required=False, allow_null=True, allow_blank=True)


class NormesSerializer(serializers.Serializer):
    def get_fields(self):
        return {key: _choice(cat.NORME_STATUTS) for key in cat.NORMES}


class EngagementsSerializer(serializers.Serializer):
    def get_fields(self):
        return {code: _bool() for code in cat.ENGAGEABLE_SLOTS}

    def to_internal_value(self, data):
        if isinstance(data, dict) and set(data) - set(cat.ENGAGEABLE_SLOTS):
            raise serializers.ValidationError("Engagement possible seulement pour les documents de conformité et la déclaration.")
        return super().to_internal_value(data)


class ReferenceSerializer(serializers.Serializer):
    client = _text(SHORT)
    produit = _text(MEDIUM)
    annee = serializers.IntegerField(required=False, allow_null=True, min_value=1960, max_value=2100)
    contact = _text(SHORT)


class DirigeanteSerializer(serializers.Serializer):
    nom = _text(SHORT)
    fonction = _text(SHORT)


class AnswersSerializer(serializers.Serializer):
    # Etape 2 : la candidate
    nom = _text(SHORT)
    prenom = _text(SHORT)
    date_naissance = _date()
    sexe = _choice(cat.SEXES)
    nationalite = _choice(cat.NATIONALITES)
    fonction = _text(SHORT)
    telephone = _phone()
    whatsapp = _phone()
    email = serializers.EmailField(max_length=255, required=False, allow_null=True, allow_blank=True)
    province_residence = _choice({p: p for p in cat.PROVINCES_RDC})
    ville_residence = _text(SHORT)
    # Etape 3 : l'entreprise ou le projet
    nom_entreprise = _text(SHORT)
    forme_juridique = _choice(cat.FORMES_JURIDIQUES)
    forme_juridique_precision = _text(SHORT)
    date_creation = _date()
    secteur = _choice(cat.SECTEURS)
    produits_services = _text(LONG)
    employes_total = serializers.IntegerField(required=False, allow_null=True, min_value=0, max_value=1_000_000)
    employes_femmes = serializers.IntegerField(required=False, allow_null=True, min_value=0, max_value=1_000_000)
    chiffre_affaires = _choice(cat.CHIFFRES_AFFAIRES)
    adresse = _text(MEDIUM)
    provinces_livraison = serializers.ListField(
        child=serializers.ChoiceField(choices=cat.PROVINCES_RDC), required=False, allow_null=True, max_length=len(cat.PROVINCES_RDC)
    )
    # Etape 3, complements facultatifs (modele du 13 novembre)
    capacite = _text(LONG)
    equipements = _text(LONG)
    fabrique_rdc = _text(LONG)
    prix = _text(LONG)
    normes = NormesSerializer(required=False, allow_null=True)
    norme_produit_precision = _text(SHORT)
    autre_precision = _text(SHORT)
    normes_obtenues_details = _text(LONG)
    normes_exigees_clients = _text(LONG)
    normes_formation = _text(LONG)
    references = ReferenceSerializer(many=True, required=False, allow_null=True, max_length=3)
    types_acheteurs = serializers.ListField(
        child=serializers.ChoiceField(choices=list(cat.TYPES_ACHETEURS)), required=False, allow_null=True, max_length=len(cat.TYPES_ACHETEURS)
    )
    types_acheteurs_autres = _text(SHORT)
    deja_fourni = _text(LONG)
    pavillons = _choice(cat.OUI_NON)
    # Etape 4 : propriete et direction
    part_capital_femmes = serializers.DecimalField(max_digits=5, decimal_places=2, min_value=0, max_value=100, required=False, allow_null=True)
    part_votes_femmes = serializers.DecimalField(max_digits=5, decimal_places=2, min_value=0, max_value=100, required=False, allow_null=True)
    dirigeantes = DirigeanteSerializer(many=True, required=False, allow_null=True, max_length=cat.MAX_DIRIGEANTES)
    associes = _text(LONG)
    decisions_quotidiennes = _text(MEDIUM)
    signataire_contrats = _text(MEDIUM)
    dependance = _choice(cat.OUI_NON)
    dependance_explication = _text(LONG)
    decl_controle = _bool()
    # Etape 5 : numeros des documents et engagements clinique
    rccm = _text(80)
    id_nat = _text(80)
    numero_impot = _text(80)
    quitus_numero = _text(80)
    quitus_date = _date()
    arsp_numero = _text(80)
    arsp_date = _date()
    cnss_numero = _text(80)
    engagements_clinique = EngagementsSerializer(required=False, allow_null=True)
    # Etape 6 : profil d'inclusion (handicap et autochtone : chiffres hors de `answers`, voir services)
    riveraine = _bool()
    riveraine_site = _text(SHORT)
    cooperative_miniere = _bool()
    zone_rurale = _bool()
    handicap = _bool()
    consentement_autochtone = _bool()
    autochtone = _bool()
    # Etape 7 : Bootcamp
    participation_complete = _choice(cat.OUI_NON)
    prise_en_charge = _choice(cat.OUI_NON_SANS_OBJET)
    amenagement = _text(MEDIUM)
    connu_par = _text(SHORT)
    motivation = _text(ANSWER)
    obstacle = _text(ANSWER)
    vision = _text(ANSWER)
    # Etape 8 : engagements et consentement
    decl_travail_enfants = _bool()
    decl_exactitude = _bool()
    decl_donnees = _bool()
    decl_verification = _bool()
    decl_gratuite = _bool()
    fait_a = _text(SHORT)
    signature = _text(SHORT)


ANSWER_KEYS = frozenset(AnswersSerializer().fields)


def _json(value):
    if isinstance(value, datetime.date):
        return value.isoformat()
    if isinstance(value, dict):
        return {k: _json(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_json(v) for v in value]
    if hasattr(value, "as_tuple"):  # Decimal
        return float(value)
    if isinstance(value, str):
        return value.strip()
    return value


def clean_answers(raw) -> dict:
    """Reponses envoyees (partielles) -> valeurs JSON validees ; `None` ou "" signifie « effacer »."""
    if raw is None:
        return {}
    if not isinstance(raw, dict):
        raise ValidationError("Les réponses doivent être un objet.")
    raw = {k: v for k, v in raw.items() if k not in cat.LEGACY_KEYS and k != "horodatage"}
    unknown = sorted(set(raw) - ANSWER_KEYS)
    if unknown:
        raise ValidationError(f"Champ inconnu : {', '.join(unknown)}.")
    serializer = AnswersSerializer(data={k: (None if v == "" else v) for k, v in raw.items()}, partial=True)
    if not serializer.is_valid():
        labels = [cat.FIELD_LABELS.get(key, key) for key in serializer.errors]
        raise ValidationError("Réponse invalide : " + " ; ".join(labels) + ".", serializer.errors)
    cleaned = {key: _json(value) for key, value in serializer.validated_data.items()}
    for key in raw:
        if raw[key] is None or raw[key] == "":
            cleaned[key] = None
    if isinstance(cleaned.get("references"), list):
        cleaned["references"] = [r for r in cleaned["references"] if any(v not in (None, "") for v in r.values())]
    if isinstance(cleaned.get("dirigeantes"), list):
        cleaned["dirigeantes"] = [d for d in cleaned["dirigeantes"] if any(v not in (None, "") for v in d.values())]
    if isinstance(cleaned.get("engagements_clinique"), dict):
        cleaned["engagements_clinique"] = {k: True for k, v in cleaned["engagements_clinique"].items() if v is True}
    return cleaned


def normalize_number(value) -> str:
    """Numero RCCM, d'identification nationale ou d'impot comparable (espaces, tirets, casse ignores)."""
    return re.sub(r"[^0-9A-Z]", "", str(value or "").upper())


def normalize_phone(value) -> str:
    """Telephone comparable : chiffres seuls, sans indicatif 243 ni 0 initial (0812 345 678 = +243 812 345 678)."""
    digits = re.sub(r"\D", "", str(value or ""))
    if digits.startswith("00"):
        digits = digits[2:]
    if digits.startswith("243") and len(digits) > 9:
        digits = digits[3:]
    return digits.lstrip("0")


def normalize_email(value) -> str:
    return str(value or "").strip().lower()


def _blank(value) -> bool:
    return value is None or value == "" or value == [] or value == {}


def age_on(birth: datetime.date, day: datetime.date) -> int:
    return day.year - birth.year - ((day.month, day.day) < (birth.month, birth.day))


def years_before(day: datetime.date, years: int) -> datetime.date:
    try:
        return day.replace(year=day.year - years)
    except ValueError:  # 29 fevrier
        return day.replace(year=day.year - years, day=28)


def _date_value(value) -> datetime.date | None:
    try:
        return datetime.date.fromisoformat(value) if value else None
    except (TypeError, ValueError):
        return None


def required_slots(application) -> list[str]:
    """Rubriques a deposer (ou, pour les documents de conformite, a couvrir par un engagement)."""
    a = application.answers or {}
    slots = list(cat.SLOTS_ALWAYS)
    if application.category == "A":
        slots += list(cat.SLOTS_CATEGORY_A)
        if (a.get("employes_total") or 0) > 0:
            slots.append(cat.SLOT_CNSS_IF_STAFF)
    return slots


def issues(application, today: datetime.date, slot_counts: dict[str, int], age_reference: datetime.date | None = None) -> list[dict]:
    """Ce qui empeche la soumission : [{field, step, message}] (vide : le dossier peut etre soumis)."""
    a = application.answers or {}
    category = application.category
    found: list[dict] = []

    def add(field: str, step: int, message: str):
        found.append({"field": field, "step": step, "message": message})

    def need(field: str, step: int, message: str | None = None):
        add(field, step, message or f"{cat.FIELD_LABELS.get(field, field)} : champ obligatoire.")

    # Etape 1
    if not category:
        need("categorie", 1, "Choisissez votre catégorie : A (entreprise de femmes) ou B (jeune entrepreneure de 18 à 35 ans).")

    # Etapes 2 et 3 : champs communs
    steps_of = {
        **dict.fromkeys(("nom", "prenom", "date_naissance", "sexe", "nationalite", "fonction", "telephone", "email"), 2),
        **dict.fromkeys(("province_residence", "ville_residence"), 2),
        **dict.fromkeys(("nom_entreprise", "forme_juridique", "date_creation", "secteur", "produits_services"), 3),
        **dict.fromkeys(("employes_total", "employes_femmes", "chiffre_affaires"), 3),
        **dict.fromkeys(("part_capital_femmes", "part_votes_femmes", "dirigeantes", "dependance"), 4),
        **dict.fromkeys(("participation_complete",), 7),
        **dict.fromkeys(("fait_a", "signature"), 8),
    }
    for field in cat.REQUIRED_ALWAYS:
        if _blank(a.get(field)):
            need(field, steps_of[field])
    if category == "A":
        for field in cat.REQUIRED_CATEGORY_A:
            if _blank(a.get(field)):
                need(field, steps_of[field], f"{cat.FIELD_LABELS[field]} : obligatoire en catégorie A.")
    if a.get("forme_juridique") == "AUTRE" and _blank(a.get("forme_juridique_precision")):
        need("forme_juridique_precision", 3)
    if a.get("dependance") == "OUI" and _blank(a.get("dependance_explication")):
        need(
            "dependance_explication", 4, "Expliquez la dépendance de l’entreprise (prêt, contrat de gestion, franchise, actionnaire qui décide)."
        )
    if "AUTRES" in (a.get("types_acheteurs") or []) and _blank(a.get("types_acheteurs_autres")):
        need("types_acheteurs_autres", 3)
    if a.get("riveraine") is True and _blank(a.get("riveraine_site")):
        need("riveraine_site", 6, "Communauté riveraine : précisez le site ou l’entreprise voisine.")
    total, women = a.get("employes_total"), a.get("employes_femmes")
    if isinstance(total, int) and isinstance(women, int) and women > total:
        add("employes_femmes", 3, "Le nombre de femmes ne peut pas dépasser l’effectif total.")
    secteur = a.get("secteur")
    if secteur and secteur not in cat.SECTEURS:
        add("secteur", 3, "Choisissez votre secteur parmi les onze catégories d’achats.")

    # Etape 4 : propriete et direction (categorie A)
    if category == "A":
        for field in ("part_capital_femmes", "part_votes_femmes"):
            value = a.get(field)
            if isinstance(value, int | float) and value < 51:
                add(field, 4, INELIGIBLE_51)
        if a.get("decl_controle") is not True:
            add("decl_controle", 4, "Cochez la déclaration de contrôle et d’indépendance (obligatoire en catégorie A).")

    # Etape 5 : documents (depot, ou engagement clinique pour les documents de conformite)
    engagements = a.get("engagements_clinique") or {}
    for code in required_slots(application):
        if slot_counts.get(code):
            continue
        if code in cat.ENGAGEABLE_SLOTS and engagements.get(code) is True:
            continue
        label = cat.SLOTS[code].label
        if code == "IDENTITE":
            message = f"Document manquant : {label} (obligatoire)."
        elif code == "DECLARATION_PROPRIETE":
            message = (
                f"Document manquant : {label}. Téléchargez le modèle à l’étape 4, déposez-le signé, ou cochez l’engagement de le "
                "déposer avant la clôture."
            )
        else:
            message = f"Document manquant : {label}. Déposez-le, ou cochez « je m’engage à l’obtenir avec la clinique de conformité »."
        add(f"piece:{code}", 5, message)
    if slot_counts.get("IDNAT_IMPOT") and _blank(a.get("numero_impot")):
        need("numero_impot", 5, "Numéro d’impôt : indiquez le numéro du document déposé.")
    if slot_counts.get("RCCM") and _blank(a.get("rccm")):
        need("rccm", 5, "Numéro RCCM : indiquez le numéro du registre déposé.")

    # Etape 8 : engagements
    for key in cat.DECLARATIONS:
        if a.get(key) is not True:
            add(key, 8, "Cochez chacun des engagements de l’étape 8 (cases obligatoires).")

    # Conditions d'eligibilite
    if a.get("sexe") == "MASCULIN":
        add("sexe", 2, "Elle Fournit est réservé aux femmes entrepreneures.")
    if a.get("nationalite") == "AUTRE":
        add("nationalite", 2, "Elle Fournit est ouvert aux candidates de nationalité congolaise.")
    birth = _date_value(a.get("date_naissance"))
    reference_day = age_reference or today
    if birth:
        if category != "B" and age_on(birth, today) < 18:
            add("date_naissance", 2, "La candidate doit être âgée d’au moins 18 ans.")
        elif category == "B" and not 18 <= age_on(birth, reference_day) <= 35:
            add(
                "date_naissance",
                2,
                f"Inéligible en catégorie B : il faut avoir de 18 à 35 ans au {_label_day(reference_day)} "
                f"(vous aurez {age_on(birth, reference_day)} ans). Une entreprise de femmes peut candidater en catégorie A.",
            )
    created = _date_value(a.get("date_creation"))
    if created:
        if created > today:
            add("date_creation", 3, "La date de création ou de début d’activité ne peut pas être dans le futur.")
        elif category == "B" and created <= years_before(today, 2):
            add("date_creation", 3, "La catégorie B concerne une activité ou une entreprise de moins de deux ans, ou un projet.")
        elif category == "A" and created > years_before(today, 1):
            add("date_creation", 3, "La catégorie A concerne une entreprise en activité depuis au moins un an.")
    if category == "A" and a.get("forme_juridique") in cat.FORMES_NON_CONSTITUEES:
        add("forme_juridique", 3, "La catégorie A concerne une entreprise congolaise légalement constituée (y compris une coopérative).")
    if a.get("participation_complete") == "NON":
        add(
            "participation_complete",
            7,
            "La candidate doit pouvoir participer à tout le Bootcamp choisi : les cinq jours à Kolwezi ou les trois jours à Kinshasa.",
        )
    if not application.edition:
        add("edition", 7, "Choisissez votre Bootcamp : Kolwezi, Kinshasa ou les deux.")
    return found


_MONTHS = ("janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre")


def _label_day(day: datetime.date) -> str:
    return f"{day.day} {_MONTHS[day.month - 1]} {day.year}"
