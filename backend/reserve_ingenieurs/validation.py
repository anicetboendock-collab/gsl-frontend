"""
Validation des reponses de la fiche FE-GCL-INGENIEUR-2026 : types et listes a l'enregistrement de chaque etape (400 si une
valeur est invalide, rien n'est enregistre), puis ce qui reste a completer avant la soumission (`issues`), etape par
etape. Un brouillon peut etre incomplet ; un dossier soumis doit rester complet.
"""

import datetime

from rest_framework import serializers

from core.errors import ValidationError
from reserve_ingenieurs import catalog as cat


def _choice(choices: dict, **kw):
    return serializers.ChoiceField(choices=list(choices), required=False, allow_null=True, allow_blank=True, **kw)


def _text(max_length: int = 200):
    return serializers.CharField(max_length=max_length, required=False, allow_null=True, allow_blank=True)


def _bool():
    return serializers.BooleanField(required=False, allow_null=True)


class ExperienceInput(serializers.Serializer):
    employeur = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")
    poste = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")
    duree = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    realisations = serializers.CharField(max_length=1500, required=False, allow_blank=True, default="")


class LanguageInput(serializers.Serializer):
    langue = serializers.ChoiceField(choices=list(cat.AUTRES_LANGUES))
    niveau = serializers.ChoiceField(choices=list(cat.NIVEAUX))
    precision = serializers.CharField(max_length=60, required=False, allow_blank=True, default="")


class AnswersInput(serializers.Serializer):
    # Etape 1 : identite et coordonnees.
    nom = _text(100)
    post_nom = _text(100)
    prenom = _text(100)
    sexe = _choice(cat.SEXES)
    date_naissance = serializers.DateField(required=False, allow_null=True)
    nationalite = _choice(cat.NATIONALITES)
    province = _choice({p: p for p in cat.PROVINCES_RDC})
    ville = _text(100)
    adresse = _text(300)
    telephone = _text(30)
    email = serializers.EmailField(max_length=255, required=False, allow_null=True, allow_blank=True)
    # Etape 2 : formation.
    diplome_niveau = _choice(cat.DIPLOMES)
    diplome_discipline = _text(200)
    diplome_etablissement = _text(200)
    diplome_annee = serializers.IntegerField(required=False, allow_null=True, min_value=1950, max_value=2100)
    autres_diplomes = _text(2000)
    # Etape 3 : experience professionnelle.
    experiences = serializers.ListField(child=ExperienceInput(), required=False, allow_null=True, max_length=cat.MAX_EXPERIENCES)
    # Etape 4 : secteurs, fonctions, langues.
    secteurs = serializers.ListField(
        child=serializers.ChoiceField(choices=list(cat.SECTEURS)), required=False, allow_null=True, max_length=cat.MAX_SECTEURS
    )
    fonctions = serializers.ListField(
        child=serializers.ChoiceField(choices=list(cat.FONCTIONS)), required=False, allow_null=True, max_length=len(cat.FONCTIONS)
    )
    francais_niveau = _choice(cat.NIVEAUX)
    anglais_niveau = _choice(cat.NIVEAUX)
    autres_langues = serializers.ListField(child=LanguageInput(), required=False, allow_null=True, max_length=cat.MAX_AUTRES_LANGUES)
    # Etape 5 : disponibilite et situation.
    passeport = _bool()
    passeport_expiration = serializers.DateField(required=False, allow_null=True)
    disponibilite = _choice(cat.DISPONIBILITES)
    situation = _choice(cat.SITUATIONS)
    situation_entreprise = _text(200)
    situation_pays = _text(100)
    laureat_memoire_projet = _bool()
    laureat_nmvf = _bool()
    # Etape 6 : recommandation de la PME (note, chapitre 3.1).
    pme_raison_sociale = _text(200)
    pme_rccm = _text(60)
    pme_id_nat = _text(60)
    pme_numero_impot = _text(60)
    pme_dirigeant_nom = _text(200)
    pme_dirigeant_fonction = _text(200)
    pme_telephone = _text(30)
    pme_email = serializers.EmailField(max_length=255, required=False, allow_null=True, allow_blank=True)
    pme_lien = _choice(cat.LIENS_PME)
    pme_disposee_accueil = _bool()
    # Etape 8 : engagement et signature, consentement et declarations (cases jamais pre-cochees, horodatees).
    eng_formation = _bool()
    eng_service = _bool()
    eng_techniciens = _bool()
    eng_confidentialite = _bool()
    eng_toefl = _bool()
    engagement_signature = _text(200)
    consentement_donnees = _bool()
    decl_exactitude = _bool()
    decl_integrite_pme = _bool()


def _json(value):
    if isinstance(value, datetime.date):
        return value.isoformat()
    if isinstance(value, list):
        return [_json(v) for v in value]
    if isinstance(value, dict):
        return {k: _json(v) for k, v in value.items()}
    if isinstance(value, str):
        return value.strip()
    return value


def clean_answers(raw) -> dict:
    """Reponses envoyees, validees ; null ou "" efface une reponse. Cles inconnues : 400."""
    if raw is None:
        return {}
    if not isinstance(raw, dict):
        raise ValidationError("Réponses invalides.")
    unknown = sorted(set(raw) - set(AnswersInput().fields))
    if unknown:
        raise ValidationError("Champ inconnu : " + ", ".join(unknown[:5]) + ".")
    serializer = AnswersInput(data=raw)
    if not serializer.is_valid():
        labels = [cat.FIELD_LABELS.get(key, key) for key in serializer.errors]
        raise ValidationError("Réponse invalide : " + " ; ".join(labels) + ".", serializer.errors)
    cleaned = {key: _json(value) for key, value in serializer.validated_data.items()}
    for key, value in raw.items():
        if value is None or value == "":
            cleaned[key] = None
    if isinstance(cleaned.get("experiences"), list):
        cleaned["experiences"] = [e for e in cleaned["experiences"] if any(v for v in e.values())]
    for key in ("secteurs", "fonctions"):
        if isinstance(cleaned.get(key), list):
            cleaned[key] = list(dict.fromkeys(cleaned[key]))
    if isinstance(cleaned.get("autres_langues"), list):
        seen: dict[str, dict] = {}
        for entry in cleaned["autres_langues"]:
            seen.setdefault(entry["langue"] + entry.get("precision", "").lower(), entry)
        cleaned["autres_langues"] = list(seen.values())
    return cleaned


def _blank(value) -> bool:
    return value is None or value == "" or value == [] or value == {}


def full_name(answers: dict) -> str:
    return " ".join(p for p in (answers.get("nom"), answers.get("post_nom"), answers.get("prenom")) if p)


def _age_on(birth: datetime.date, day: datetime.date) -> int:
    return day.year - birth.year - ((day.month, day.day) < (birth.month, birth.day))


def issues(answers: dict, slot_counts: dict[str, int], today: datetime.date) -> list[dict]:
    """Ce qui reste a completer ou empeche la soumission, dans l'ordre des etapes (vide : dossier pret)."""
    a = answers or {}
    found: list[dict] = []

    def add(step: int, field: str, message: str) -> None:
        found.append({"step": step, "field": field, "message": message})

    def require(step: int, *fields: str) -> None:
        for f in fields:
            if _blank(a.get(f)):
                add(step, f, f"{cat.FIELD_LABELS[f]} : à renseigner.")

    # 1. Identite et coordonnees.
    require(1, "nom", "prenom", "sexe", "date_naissance", "nationalite")
    if a.get("date_naissance"):
        age = _age_on(datetime.date.fromisoformat(a["date_naissance"]), today)
        if age < 18 or age > 80:
            add(1, "date_naissance", "Date de naissance invraisemblable : vérifiez l'année.")
    if a.get("nationalite") == "AUTRE":
        add(1, "nationalite", "La Réserve est ouverte aux personnes de nationalité congolaise, au pays ou dans la diaspora.")
    if a.get("situation") != "DIASPORA":
        # Diaspora : la province de residence n'a pas de sens (le pays est demande a l'etape 5).
        require(1, "province")
    require(1, "ville", "adresse", "telephone", "email")
    if a.get("telephone") and not cat.PHONE_RE.match(a["telephone"]):
        add(1, "telephone", "Téléphone : numéro invalide (exemple : +243 812 345 678).")
    # 2. Formation.
    require(2, "diplome_niveau", "diplome_discipline", "diplome_etablissement", "diplome_annee")
    if a.get("diplome_annee") and a["diplome_annee"] > today.year:
        add(2, "diplome_annee", "Année d'obtention du diplôme : elle ne peut pas être dans le futur.")
    # 3. Experience : facultative (jeunes diplomes, sans emploi) ; chaque ligne commencee doit etre complete.
    for i, exp in enumerate(a.get("experiences") or [], start=1):
        if _blank(exp.get("employeur")) or _blank(exp.get("poste")) or _blank(exp.get("duree")):
            add(3, "experiences", f"Expérience n° {i} : indiquez l'employeur, le poste et la durée.")
    # 4. Secteurs, fonctions, langues (niveau d'anglais declaratif, aucun TOEFL a l'inscription).
    require(4, "secteurs", "fonctions", "francais_niveau", "anglais_niveau")
    # 5. Disponibilite et situation.
    if a.get("passeport") is None:
        add(5, "passeport", "Passeport : indiquez si vous en avez un.")
    elif a.get("passeport") is True:
        require(5, "passeport_expiration")
    require(5, "disponibilite", "situation")
    if a.get("situation") == "EMPLOYE":
        require(5, "situation_entreprise")
    if a.get("situation") == "DIASPORA":
        require(5, "situation_pays")
    for key in ("laureat_memoire_projet", "laureat_nmvf"):
        if a.get(key) is None:
            add(5, key, f"{cat.FIELD_LABELS[key]} : répondez par oui ou non.")
    # 6. Recommandation de la PME : champs obligatoires, formats controles.
    require(
        6,
        "pme_raison_sociale",
        "pme_rccm",
        "pme_id_nat",
        "pme_numero_impot",
        "pme_dirigeant_nom",
        "pme_dirigeant_fonction",
        "pme_telephone",
        "pme_email",
        "pme_lien",
    )
    if a.get("pme_rccm") and not cat.rccm_is_valid(a["pme_rccm"]):
        add(6, "pme_rccm", f"Numéro RCCM de la PME : format attendu {cat.RCCM_EXAMPLE}.")
    for key in ("pme_id_nat", "pme_numero_impot"):
        if a.get(key) and not cat.loose_number_is_valid(a[key]):
            add(6, key, f"{cat.FIELD_LABELS[key]} : numéro invalide (lettres, chiffres, points, tirets ou barres obliques).")
    if a.get("pme_telephone") and not cat.PHONE_RE.match(a["pme_telephone"]):
        add(6, "pme_telephone", "Téléphone de la PME : numéro invalide.")
    if a.get("pme_disposee_accueil") is None:
        add(6, "pme_disposee_accueil", f"{cat.FIELD_LABELS['pme_disposee_accueil']} : répondez par oui ou non.")
    # 7. Pieces (PDF) : la lettre de la PME est obligatoire ; references d'employeurs si une experience est declaree.
    for code in cat.SLOTS_REQUIRED:
        if not slot_counts.get(code):
            add(7, code, f"Pièce manquante : {cat.SLOTS[code].label}.")
    if a.get("experiences") and not slot_counts.get("REFERENCES"):
        add(7, "REFERENCES", "Pièce manquante : références d'employeurs (vous avez déclaré une expérience professionnelle).")
    # 8. Engagement, consentement, declarations.
    for key in cat.ENGAGEMENTS:
        if a.get(key) is not True:
            add(8, key, "Déclaration d'engagement : cochez chacun des engagements.")
            break
    require(8, "engagement_signature")
    for key in cat.DECLARATIONS:
        if a.get(key) is not True:
            add(8, key, f"{cat.FIELD_LABELS[key]} : case à cocher.")
    return found
