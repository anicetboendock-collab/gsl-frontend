"""
Validation en ligne d'un sujet (GCL-SPEC-VAL-2026-01 §2, §3, §4.1, §4.2, §7.1, §7.3 ; GCL-VAL-CDC-2026-01 §2.2, §2.3,
§3 et §4 ; GCL-SPEC-DASH-2026-01 §4.5, §4.6, §5 et §7).

Regles appliquees ici, et seulement ici :

1. Conformite au cahier des charges : aucune validation sans affichage prealable du cahier COMPLET de la version
   courante (`ouvrir` enregistre un `AffichageCahier` horodate) ; la validation reference cette version (FK PROTECT,
   empreinte recopiee) et cet affichage ; une version devenue perimee entre l'affichage et l'envoi est refusee (409).
2. Validation immuable (ajout seul) : son etat de verification est la derniere `VerificationValidation` ; les reponses
   facultatives completees plus tard sont des `ValidationComplement` dates.
3. Compte verifie : la validation d'un compte en cours de verification est conservee (`compte_verifie = False`) ; elle
   ne peut etre confirmee qu'apres verification du compte (fiche FE-GCL-DONNEUR-ORDRES-2026 recevable ; institution
   classee par l'Incubateur), donc ne compte pas avant.
4. Conflit d'interets : refus a l'envoi ET de nouveau a la verification (declaration obligatoire ; controles
   automatiques extensibles par `register_conflict_check`, utilises par le Lot 2b pour les candidatures).
5. Regle d'ouverture (decision Q2 du 8 novembre 2026) : une validation d'entreprise pour tous les sujets ; en plus,
   une validation institutionnelle pour les sujets marques `institution_requise`. Seules comptent les validations
   confirmees par l'Incubateur, positives, non remplacees, et rattachees a la version courante (ou dont le valideur a
   accepte la version courante, expressement ou tacitement sous sept jours). `statut_cible` est la seule porte vers
   VALIDE ; `sujets.workflow.synchroniser` l'applique.
6. Confidentialite : les blocs C et D sont chiffres au repos et ne sont rendus qu'au valideur lui-meme, au responsable
   du suivi, au comite technique et au coordonnateur (`can_read_confidential`) ; jamais au Jury Special, aux autres
   entreprises, a l'administrateur ni au public. L'identite d'un valideur qui a demande l'anonymat n'est rendue qu'au
   personnel de l'Incubateur.
"""

from __future__ import annotations

import json
from collections.abc import Callable
from datetime import timedelta

from django.db import connection, transaction
from django.utils import timezone

from core.audit import write_audit_log
from core.crypto import decrypt_text, encrypt_text
from core.errors import CodedError, ForbiddenError, NotFoundError, ValidationError
from core.permissions import AuthContext
from core.serialization import to_json_value
from core.text import normalize_text
from sujets import access, history, presenters, services
from sujets.models import (
    AVIS_POSITIFS,
    AffichageCahier,
    Avis,
    CahierVersion,
    ConfirmationVersion,
    DecisionVerification,
    Evenement,
    OrigineValidation,
    ReponseConfirmation,
    Sujet,
    SujetStatut,
    TypeValidation,
    Validation,
    ValidationBrouillon,
    ValidationComplement,
    VerificationValidation,
    VersionAConfirmer,
    VersionSource,
)

# --- Questionnaire de GCL-VAL-CDC-2026-01 §3 (choix exacts) ---------------------------------------------------------

Q1 = {"OUI_FREQUENT": "Oui, de façon fréquente", "OUI_OCCASIONNEL": "Oui, de façon occasionnelle", "NON": "Non"}
Q3 = {
    "MOINS_50K": "moins de 50 000",
    "DE_50K_A_500K": "50 000 à 500 000",
    "DE_500K_A_5M": "500 000 à 5 millions",
    "PLUS_5M": "plus de 5 millions",
}
Q4 = {"OUI": "Oui", "OUI_AVEC_MODIFICATIONS": "Oui, avec des modifications", "NON": "Non"}
Q12 = {"COMPTANT": "comptant", "J30": "30 jours", "J60": "60 jours", "J90_PLUS": "90 jours ou plus", "AUTRE": "autre"}
Q13 = {
    "QUALITE": "qualité",
    "PRIX": "prix",
    "CAPACITE_REGULARITE": "capacité et régularité",
    "CERTIFICATION": "certification",
    "DELAIS": "délais",
    "CONFIANCE": "confiance",
    "AUTRE": "autre",
}
Q14 = {
    "ESSAIS_SITE": "accueillir des essais sur votre site",
    "DONNEES_ECHANTILLONS": "fournir des données techniques ou des échantillons",
    "TUTEUR": "désigner un tuteur industriel",
    "LETTRE_INTERET": "signer une lettre d'intérêt (sans engagement d'achat)",
    "PARRAINAGE_COFINANCEMENT": "parrainer ou cofinancer le sujet",
    "CO_INCUBATION": "entrer en co-incubation",
    "COMMANDE_ESSAI": "passer une commande d'essai si le prototype est conforme",
}
AVIS_DONNEUR_ORDRE = {
    Avis.VALIDE: "Validé",
    Avis.VALIDE_AVEC_MODIFICATIONS: "Validé avec modifications",
    Avis.NON_CONFIRME: "Non confirmé",
}
AVIS_INSTITUTION = {Avis.ACCORDEE: "J'accorde la validation institutionnelle", Avis.REFUSEE: "Je refuse la validation institutionnelle"}

# Cles des reponses : blocs A, B, E, F (en clair) et blocs C, D (chiffres).
PUBLIC_KEYS = (
    "q1",
    "q2",
    "q3",
    "q4",
    "q5",
    "q6",
    "q14",
    "q15",
    "q15_relations",
    "commentaires",
    "contact_telephone",
    "contact_courriel",
    "fondement",
    "motif",
)
CONFIDENTIAL_KEYS = ("q7", "q8", "q9", "q10", "q11", "q12", "q12_autre", "q13", "q13_autre")

ENGAGEMENT_TEXTE = (
    "Je confirme avoir pris connaissance de l'intégralité du cahier des charges de ce sujet (version {numero}, empreinte "
    "{empreinte_courte}) et que ma réponse porte sur ce cahier des charges précis. Lorsque mon avis est favorable, mon "
    "organisation s'engage à accueillir le sujet et à contribuer à sa réalisation, dans la limite des ressources de "
    "l'exercice. Cette validation ne constitue ni un engagement d'achat ni un engagement financier, sauf mention expresse "
    "dans la convention qui pourrait suivre."
)
CONFLIT_TEXTE = (
    "Je déclare que ni mon organisation, ni une société de son groupe, ni l'un de ses dirigeants n'est candidat comme porteur de ce sujet."
)
ACCUSE_TEXTE = (
    "Merci. Votre validation n° {numero} a bien été reçue. Nous la vérifions sous cinq jours ouvrés ; vous serez "
    "informé de l'ouverture du sujet."
)
PROCEDURE_HORS_LIGNE = (
    "Ce sujet relève du guichet Défense et sécurité (GCL-DSEC), à dispositions particulières : sa validation et les "
    "candidatures suivent la procédure hors ligne du guichet. Aucune réponse n'est reçue en ligne. Pour donner votre "
    "avis, prenez contact avec l'Incubateur, qui vous indiquera les modalités de la procédure."
)
DELAI_CONFIRMATION = timedelta(days=7)

QUESTIONNAIRE = [
    {
        "bloc": "A",
        "titre": "Le besoin",
        "questions": [
            {
                "cle": "q1",
                "numero": 1,
                "libelle": "Ce problème existe-t-il dans votre entreprise ?",
                "type": "choix",
                "choix": Q1,
                "obligatoire": True,
            },
            {
                "cle": "q2",
                "numero": 2,
                "libelle": "Comment y répondez-vous aujourd'hui (produit ou service acheté, fournisseur, pays d'origine) ?",
                "type": "texte",
            },
            {
                "cle": "q3",
                "numero": 3,
                "libelle": "Combien vous coûte ce problème ou ces achats par an (fourchette en USD) ?",
                "type": "choix",
                "choix": Q3,
            },
        ],
    },
    {
        "bloc": "B",
        "titre": "Les spécifications",
        "questions": [
            {
                "cle": "q4",
                "numero": 4,
                "libelle": "Les spécifications du cahier correspondent-elles à vos exigences ?",
                "type": "choix",
                "choix": Q4,
                "obligatoire": True,
            },
            {
                "cle": "q5",
                "numero": 5,
                "libelle": "Quelles spécifications faut-il modifier, ajouter ou retirer (normes, nuances, tolérances, essais) ?",
                "type": "texte",
            },
            {
                "cle": "q6",
                "numero": 6,
                "libelle": "Quelles normes, certifications ou homologations exigez-vous de vos fournisseurs pour ce produit ou ce service ?",
                "type": "texte",
            },
        ],
    },
    {
        "bloc": "C",
        "titre": "Volumes, prix et délais",
        "confidentiel": True,
        "questions": [
            {"cle": "q7", "numero": 7, "libelle": "Quel volume achetez-vous par an (unités, tonnes, contrats) ?", "type": "texte"},
            {"cle": "q8", "numero": 8, "libelle": "Quel est votre prix d'achat actuel, rendu sur votre site (fourchette) ?", "type": "texte"},
            {"cle": "q9", "numero": 9, "libelle": "À quel prix maximal achèteriez-vous un produit local de même qualité ?", "type": "texte"},
            {
                "cle": "q10",
                "numero": 10,
                "libelle": "Quel délai de livraison obtenez-vous aujourd'hui, et lequel attendez-vous d'un fournisseur local ?",
                "type": "texte",
            },
        ],
    },
    {
        "bloc": "D",
        "titre": "Conditions d'achat",
        "confidentiel": True,
        "questions": [
            {
                "cle": "q11",
                "numero": 11,
                "libelle": "Comment un nouveau fournisseur est-il agréé chez vous (documents, audits, durée) ?",
                "type": "texte",
            },
            {
                "cle": "q12",
                "numero": 12,
                "libelle": "Quelles sont vos conditions de paiement habituelles ?",
                "type": "choix",
                "choix": Q12,
                "autre": "q12_autre",
            },
            {
                "cle": "q13",
                "numero": 13,
                "libelle": "Quel est, selon vous, le principal frein à l'achat d'un produit local de ce type ?",
                "type": "choix_multiple",
                "choix": Q13,
                "autre": "q13_autre",
            },
        ],
    },
    {
        "bloc": "E",
        "titre": "Votre engagement possible",
        "questions": [
            {
                "cle": "q14",
                "numero": 14,
                "libelle": "Seriez-vous prêt à (plusieurs réponses possibles) :",
                "type": "choix_multiple",
                "choix": Q14,
            },
            {
                "cle": "q15",
                "numero": 15,
                "libelle": (
                    "Connaissez-vous des MPME ou des start-up congolaises capables de répondre à ce cahier des charges "
                    "(nom, province, contact) ? Votre entreprise travaille-t-elle déjà avec certaines d'entre elles ?"
                ),
                "type": "liste_mpme",
                "complement": "q15_relations",
            },
        ],
    },
    {
        "bloc": "F",
        "titre": "Votre avis global",
        "questions": [
            {"cle": "avis", "libelle": "Votre avis global", "type": "choix", "choix": AVIS_DONNEUR_ORDRE, "obligatoire": True},
            {"cle": "commentaires", "libelle": "Commentaires", "type": "texte"},
        ],
    },
]


def questionnaire() -> dict:
    return {
        "blocs": QUESTIONNAIRE,
        "avis_institution": AVIS_INSTITUTION,
        "conflit_texte": CONFLIT_TEXTE,
        "procedure_hors_ligne": PROCEDURE_HORS_LIGNE,
        "anonymat": {
            "autorise": "J'accepte que le nom de mon entreprise figure dans le cahier des charges.",
            "anonyme": "Je préfère rester anonyme.",
        },
    }


# Cles de reponse hors questions numerotees (complements, contact, validation institutionnelle).
LIBELLES_COMPLEMENTAIRES = {
    "q12_autre": "12. Autres conditions de paiement",
    "q13_autre": "13. Autre frein",
    "q15_relations": "15. Relations existantes avec ces MPME ou start-up",
    "societes_groupe": "Sociétés du groupe",
    "contact_telephone": "Téléphone de contact",
    "contact_courriel": "Courriel de contact",
    "motif": "Motif",
    "fondement": "Fondement",
}


def libelles_questionnaire() -> list[dict]:
    """
    Libelles des reponses, pour afficher une validation sans cles brutes (q2, q7...) : une entree par cle, avec le
    libelle de la question et, pour les questions a choix, les libelles des choix (listes, jamais de dictionnaire a
    cles libres : le rendu convertit les cles en camelCase).
    """
    out = []
    for bloc in QUESTIONNAIRE:
        for q in bloc["questions"]:
            numero = q.get("numero")
            out.append(
                {
                    "cle": q["cle"],
                    "bloc": bloc["bloc"],
                    "libelle": f"{numero}. {q['libelle']}" if numero else q["libelle"],
                    "choix": [{"value": k, "label": v} for k, v in (q.get("choix") or {}).items()],
                }
            )
    out += [{"cle": k, "bloc": "", "libelle": v, "choix": []} for k, v in LIBELLES_COMPLEMENTAIRES.items()]
    return out


# --- Acces -----------------------------------------------------------------------------------------------------------

COMPANY_ROLES = {"PRINCIPAL", "COMPANY"}
CONFIDENTIAL_ROLES = {"FOLLOWUP_OFFICER", "TECH_COMMITTEE", "COORDINATOR"}


def can_read_confidential(auth: AuthContext | None) -> bool:
    """Blocs C et D, pieces de tresorerie : responsable du suivi, comite technique, coordonnateur (doc 2 §10)."""
    return bool(auth) and bool(CONFIDENTIAL_ROLES & set(auth.roles))


def can_verify(auth: AuthContext | None) -> bool:
    return access.has(auth, access.MANAGE) or access.has(auth, access.OFFICER)


def compte_verifie(user_id) -> bool:
    """Compte verifie (doc 2 §2) : fiche FE-GCL-DONNEUR-ORDRES-2026 recevable ; institution classee par l'Incubateur."""
    from accounts.models import UserRoleAssignment
    from registration.models import FicheKind, FicheStatus, RegistrationFiche
    from research.models import InstitutionClassification

    if RegistrationFiche.objects.filter(user_id=user_id, kind=FicheKind.DONNEUR_ORDRES, status=FicheStatus.RECEVABLE).exists():
        return True
    is_institution = UserRoleAssignment.objects.filter(user_id=user_id, role="INSTITUTION").exists()
    return is_institution and InstitutionClassification.objects.filter(user_id=user_id, validated_at__isnull=False).exists()


# Controles automatiques de conflit d'interets : f(sujet, user_id, societes_groupe) -> message ou None.
_CONFLICT_CHECKS: list[Callable[[Sujet, object, list[str]], str | None]] = []


def register_conflict_check(check: Callable[[Sujet, object, list[str]], str | None]) -> None:
    """Le Lot 2b y ajoute le controle des candidatures d'entreprise (organisation, groupe, dirigeants)."""
    if check not in _CONFLICT_CHECKS:
        _CONFLICT_CHECKS.append(check)


def _candidature_etudiant(sujet: Sujet, user_id, groupe: list[str]) -> str | None:
    from applications.models import Application

    if Application.objects.filter(sujet=sujet, user_id=user_id).exists():
        return "Vous êtes vous-même candidat sur ce sujet."
    return None


register_conflict_check(_candidature_etudiant)


def _porteur_entreprise(sujet: Sujet, user_id, groupe: list[str]) -> str | None:
    """Candidature de porteur du valideur (Lot 2b : `sujets.candidatures.est_porteur`)."""
    try:
        from sujets.candidatures import est_porteur
    except ImportError:  # Lot 2b absent
        return None
    if est_porteur(user_id, sujet.id):
        return "Votre organisation est candidate comme porteur de ce sujet."
    return None


register_conflict_check(_porteur_entreprise)


def conflit_interets(sujet: Sujet, user_id, absence_declaree: bool, groupe: list[str] | None = None) -> str | None:
    if not absence_declaree:
        return "Votre organisation, une société de son groupe ou l'un de ses dirigeants est candidat comme porteur de ce sujet."
    for check in _CONFLICT_CHECKS:
        message = check(sujet, user_id, groupe or [])
        if message:
            return message
    return None


def _conflict_error(message: str) -> CodedError:
    return CodedError(409, "CONFLIT_INTERETS", f"Validation refusée (conflit d'intérêts) : {message}")


# --- Lecture des validations -----------------------------------------------------------------------------------------


def _decrypt(blob: str) -> dict:
    return json.loads(decrypt_text(blob)) if blob else {}


def _encrypt(data: dict) -> str:
    data = {k: v for k, v in data.items() if v not in (None, "", [])}
    return encrypt_text(json.dumps(data, ensure_ascii=False)) if data else ""


def split(data: dict) -> tuple[dict, dict]:
    public = {k: data[k] for k in PUBLIC_KEYS if k in data and data[k] not in (None, "", [])}
    confidential = {k: data[k] for k in CONFIDENTIAL_KEYS if k in data and data[k] not in (None, "", [])}
    return public, confidential


def reponses(validation: Validation) -> dict:
    """Reponses en clair, completees dans l'ordre (la plus recente l'emporte)."""
    merged = dict(validation.reponses)
    for complement in validation.complements.all():
        merged.update(complement.reponses)
    return merged


def reponses_confidentielles(validation: Validation) -> dict:
    merged = _decrypt(validation.confidentiel_chiffre)
    for complement in validation.complements.all():
        merged.update(_decrypt(complement.confidentiel_chiffre))
    return merged


def derniere_decision(validation: Validation) -> VerificationValidation | None:
    rows = list(validation.verifications.all())
    return rows[-1] if rows else None


def statut_verification(validation: Validation) -> str:
    """EN_ATTENTE (aucune decision), CONFIRMEE, PRECISION_DEMANDEE, REJETEE, ou REMPLACEE."""
    if Validation.objects.filter(remplace=validation).exists():
        return "REMPLACEE"
    last = derniere_decision(validation)
    return last.decision if last else "EN_ATTENTE"


def _confirmations_couvrant(validation: Validation) -> set:
    return set(
        ConfirmationVersion.objects.filter(
            invitation__validation=validation, reponse__in=[ReponseConfirmation.ACCEPTEE, ReponseConfirmation.TACITE]
        ).values_list("invitation__version_id", flat=True)
    )


def couvre_version(validation: Validation, version_id) -> bool:
    return validation.version_id == version_id or version_id in _confirmations_couvrant(validation)


def _is_company(validation: Validation) -> bool:
    return bool(COMPANY_ROLES & set(validation.roles))


def _compte_comme(validation: Validation, sujet: Sujet) -> str:
    """ENTREPRISE ou INSTITUTION : role de la validation dans la regle d'ouverture."""
    if validation.type == TypeValidation.INSTITUTIONNELLE:
        return "INSTITUTION"
    if validation.type == TypeValidation.AUTEUR and sujet.institution_requise and not _is_company(validation):
        return "INSTITUTION"
    return "ENTREPRISE"


def validations_actives(sujet: Sujet) -> list[Validation]:
    """Validations non remplacees et non rejetees (decision la plus recente)."""
    rows = list(sujet.validations.prefetch_related("verifications").order_by("cree_le"))
    remplacees = {v.remplace_id for v in rows if v.remplace_id}
    actives = []
    for v in rows:
        last = derniere_decision(v)
        if v.id in remplacees or (last and last.decision == DecisionVerification.REJETEE):
            continue
        actives.append(v)
    return actives


def validations_requises_obtenues(sujet: Sujet) -> bool:
    return statut_cible(sujet)[0] == SujetStatut.VALIDE


def statut_cible(sujet: Sujet) -> tuple[str, str]:
    """Statut du circuit de validation impose par les validations (statut, raison lisible)."""
    current = sujet.version_courante_id
    actives = validations_actives(sujet)
    positives = [v for v in actives if v.avis in AVIS_POSITIFS]
    comptees = [
        v for v in positives if (d := derniere_decision(v)) and d.decision == DecisionVerification.CONFIRMEE and couvre_version(v, current)
    ]
    entreprise = any(_compte_comme(v, sujet) == "ENTREPRISE" for v in comptees)
    institution = (not sujet.institution_requise) or any(_compte_comme(v, sujet) == "INSTITUTION" for v in comptees)
    modifications = any(
        v.avis == Avis.VALIDE_AVEC_MODIFICATIONS
        and v.version_id == current
        and (d := derniere_decision(v))
        and d.decision == DecisionVerification.CONFIRMEE
        for v in positives
    )
    a_confirmer = (
        VersionAConfirmer.objects.filter(validation__in=positives, version_id=current)
        .exclude(reponse__reponse__in=[ReponseConfirmation.ACCEPTEE, ReponseConfirmation.TACITE])
        .exists()
    )
    if entreprise and institution and not modifications:
        if sujet.institution_requise:
            return SujetStatut.VALIDE, "Validation d'entreprise et validation institutionnelle obtenues."
        return SujetStatut.VALIDE, "Validation vérifiée obtenue."
    if modifications or a_confirmer:
        return SujetStatut.A_MODIFIER, "Validé avec modifications : nouvelle version du cahier à établir ou à confirmer."
    if positives:
        if entreprise and not institution:
            return SujetStatut.VALIDATION_RECUE, "Validation d'entreprise obtenue ; validation institutionnelle attendue."
        return SujetStatut.VALIDATION_RECUE, "Validation reçue, en vérification."
    return SujetStatut.A_VALIDER, "Aucune validation en cours."


# --- Formulaire : affichage du cahier, brouillon ---------------------------------------------------------------------


def _sujet_for_action(auth: AuthContext, code: str) -> Sujet:
    sujet = access.visible_queryset(auth).select_related("version_courante", "guichet").filter(code=code).first()
    if sujet is None:
        raise NotFoundError("Sujet introuvable.")
    return sujet


def _assert_can_submit(auth: AuthContext, sujet: Sujet, type_: str) -> None:
    if sujet.hors_ligne:
        raise CodedError(409, "SUJET_HORS_LIGNE", PROCEDURE_HORS_LIGNE)
    if type_ == TypeValidation.INSTITUTIONNELLE:
        if not access.has(auth, access.INSTITUTION_VALIDATE):
            raise ForbiddenError("La validation institutionnelle est réservée aux comptes des institutions.")
        if not sujet.institution_requise:
            raise CodedError(409, "VALIDATION_INSTITUTIONNELLE_NON_REQUISE", "Ce sujet ne requiert pas de validation institutionnelle.")
        if not access.can_institution_validate(auth, sujet):
            raise CodedError(409, "SUJET_NON_VALIDABLE", "Ce sujet n'est pas ouvert à la validation.")
        return
    if not access.has(auth, access.VALIDATE):
        raise ForbiddenError("La validation est réservée aux donneurs d'ordre et aux institutions.")
    if not access.can_validate(auth, sujet):
        raise CodedError(409, "SUJET_NON_VALIDABLE", "Ce sujet n'est pas ouvert à la validation.")
    if sujet.institution_requise and not (COMPANY_ROLES & set(auth.roles)):
        raise CodedError(
            409,
            "VALIDATION_INSTITUTIONNELLE_REQUISE",
            "Ce sujet requiert une validation d'entreprise et une validation institutionnelle : utilisez la rubrique "
            "« Validations institutionnelles ».",
        )


def engagement_texte(version: CahierVersion) -> str:
    return ENGAGEMENT_TEXTE.format(numero=version.numero, empreinte_courte=version.empreinte[:12])


@transaction.atomic
def ouvrir(auth: AuthContext, code: str, type_: str = TypeValidation.DONNEUR_ORDRE) -> dict:
    """Presente le cahier complet de la version courante et enregistre l'heure de cet affichage (condition d'envoi)."""
    sujet = _sujet_for_action(auth, code)
    _assert_can_submit(auth, sujet, type_)
    version = sujet.version_courante
    affichage = AffichageCahier.objects.create(sujet=sujet, version=version, user_id=auth.user_id, contexte=type_[:16])
    brouillon = ValidationBrouillon.objects.filter(sujet=sujet, user_id=auth.user_id, type=type_).first()
    mine = list(sujet.validations.filter(user_id=auth.user_id).prefetch_related("verifications", "complements").order_by("cree_le"))
    return {
        "sujet": presenters.summary(sujet),
        "cahier": presenters.version_dict(version),
        "affichage": {"id": str(affichage.id), "version_id": str(version.id), "affiche_le": to_json_value(affichage.affiche_le)},
        "type": type_,
        "brouillon": _brouillon_dict(brouillon),
        "engagement_texte": engagement_texte(version),
        "questionnaire": questionnaire(),
        "compte_verifie": compte_verifie(auth.user_id),
        "mes_validations": [validation_dict(v, auth) for v in mine],
    }


def _brouillon_dict(brouillon: ValidationBrouillon | None) -> dict | None:
    if brouillon is None:
        return None
    return {"reponses": {**brouillon.reponses, **_decrypt(brouillon.confidentiel_chiffre)}, "modifie_le": to_json_value(brouillon.modifie_le)}


def enregistrer_brouillon(auth: AuthContext, code: str, type_: str, data: dict) -> dict:
    sujet = _sujet_for_action(auth, code)
    _assert_can_submit(auth, sujet, type_)
    extra = {k: data[k] for k in ("avis", "nom_autorise", "signataire_nom", "signataire_fonction") if k in data}
    public, confidential = split(data)
    brouillon, _ = ValidationBrouillon.objects.update_or_create(
        sujet=sujet,
        user_id=auth.user_id,
        type=type_,
        defaults={"reponses": {**public, **extra}, "confidentiel_chiffre": _encrypt(confidential)},
    )
    return _brouillon_dict(brouillon)


# --- Envoi ------------------------------------------------------------------------------------------------------------


def _numero() -> str:
    with connection.cursor() as cursor:
        cursor.execute("SELECT nextval('sujets_validation_numero_seq')")
        n = cursor.fetchone()[0]
    return f"VAL-{timezone.localdate().year}-{n:06d}"


def _organisation(user_id) -> tuple[str, str]:
    from accounts.models import CompanyProfile, User

    profile = CompanyProfile.objects.filter(user_id=user_id).first()
    if profile:
        return profile.name, profile.sector or ""
    user = User.objects.filter(id=user_id).first()
    return (user.full_name if user else ""), ""


def _existante(sujet: Sujet, user_id, type_: str, version_id) -> Validation | None:
    """Validation en cours du meme compte (meme type) : refus d'un doublon, ou validation remplacee."""
    last = sujet.validations.filter(user_id=user_id, type=type_).prefetch_related("verifications").order_by("-cree_le").first()
    if last is None:
        return None
    statut = statut_verification(last)
    if last.version_id == version_id and statut in ("EN_ATTENTE", DecisionVerification.CONFIRMEE):
        raise CodedError(409, "VALIDATION_EXISTANTE", f"Vous avez déjà envoyé la validation n° {last.numero} pour cette version du cahier.")
    return last


def _version_et_affichage(auth: AuthContext, sujet: Sujet, data: dict) -> tuple[CahierVersion, AffichageCahier]:
    version = CahierVersion.objects.filter(id=data["version_id"], sujet=sujet).first()
    if version is None:
        raise ValidationError("Version du cahier des charges inconnue pour ce sujet.")
    if version.id != sujet.version_courante_id:
        raise CodedError(
            409,
            "VERSION_PERIMEE",
            f"Le cahier des charges a été mis à jour (version {sujet.version_courante.numero}) : relisez la nouvelle version avant de valider.",
        )
    affichage = AffichageCahier.objects.filter(id=data["affichage_id"], user_id=auth.user_id, version=version).first()
    if affichage is None:
        raise CodedError(
            409,
            "CAHIER_NON_AFFICHE",
            "Le cahier des charges complet doit être affiché avant la validation : ouvrez le formulaire du sujet.",
        )
    return version, affichage


def soumettre(
    auth: AuthContext, code: str, data: dict, *, type_: str = TypeValidation.DONNEUR_ORDRE, origine=OrigineValidation.FORMULAIRE
) -> dict:
    """Envoi d'une validation. Le refus pour conflit d'interets est journalise hors de la transaction d'envoi."""
    sujet = _sujet_for_action(auth, code)
    _assert_can_submit(auth, sujet, type_)
    groupe = [g.strip() for g in data.get("societes_groupe") or [] if g and g.strip()]
    conflit = conflit_interets(sujet, auth.user_id, bool(data.get("absence_conflit")), groupe)
    if conflit:
        write_audit_log(
            action="sujet.validation.refused_conflict",
            resource_type="sujet",
            resource_id=sujet.id,
            user_id=auth.user_id,
            after={"code": sujet.code, "type": type_, "motif": conflit, "societesGroupe": groupe},
        )
        raise _conflict_error(conflit)
    return _enregistrer(auth, sujet, data, type_=type_, origine=origine, groupe=groupe)


@transaction.atomic
def _enregistrer(auth: AuthContext, sujet: Sujet, data: dict, *, type_: str, origine: str, groupe: list[str]) -> dict:
    from sujets import notify, workflow

    sujet = workflow.lock(sujet)
    version, affichage = _version_et_affichage(auth, sujet, data)
    avis = data["avis"]
    allowed = AVIS_INSTITUTION if type_ == TypeValidation.INSTITUTIONNELLE else AVIS_DONNEUR_ORDRE
    if avis not in allowed:
        raise ValidationError("Avis non permis pour ce formulaire.")
    if avis in AVIS_POSITIFS and not data.get("engagement_accepte"):
        raise ValidationError("L'engagement doit être accepté pour un avis favorable.")
    precedente = _existante(sujet, auth.user_id, type_, version.id)
    public, confidential = split(data)
    organisation, secteur = _organisation(auth.user_id)
    validation = Validation.objects.create(
        numero=_numero(),
        sujet=sujet,
        version=version,
        empreinte=version.empreinte,
        affichage=affichage,
        affiche_le=affichage.affiche_le,
        type=type_,
        avis=avis,
        origine=origine,
        user_id=auth.user_id,
        roles=sorted(auth.roles),
        organisation=organisation,
        secteur=secteur,
        compte_verifie=compte_verifie(auth.user_id),
        reponses={**public, "societes_groupe": groupe} if groupe else public,
        confidentiel_chiffre=_encrypt(confidential),
        nom_autorise=bool(data.get("nom_autorise")),
        signataire_nom=data["signataire_nom"],
        signataire_fonction=data["signataire_fonction"],
        absence_conflit_declaree=True,
        engagement_texte=engagement_texte(version) if avis in AVIS_POSITIFS else "",
        remplace=precedente,
    )
    ValidationBrouillon.objects.filter(sujet=sujet, user_id=auth.user_id, type=type_).delete()
    history.record(
        sujet,
        evenement=Evenement.VALIDATION,
        acteur_id=auth.user_id,
        motif=f"Validation n° {validation.numero} reçue ({Avis(avis).label}).",
        de_statut=sujet.statut,
        de_phase=sujet.phase,
        version=version,
        details={"validation": validation.numero, "type": type_, "avis": avis, "compte_verifie": validation.compte_verifie},
    )
    write_audit_log(
        action="sujet.validation.submit",
        resource_type="sujet_validation",
        resource_id=validation.id,
        user_id=auth.user_id,
        after={
            "numero": validation.numero,
            "sujet": sujet.code,
            "type": type_,
            "avis": avis,
            "version": version.numero,
            "empreinte": version.empreinte,
            "afficheLe": to_json_value(affichage.affiche_le),
            "compteVerifie": validation.compte_verifie,
            "remplace": precedente.numero if precedente else None,
        },
    )
    message = ACCUSE_TEXTE.format(numero=validation.numero)
    notify.validation_recue(validation, message)
    workflow.synchroniser(sujet, acteur_id=auth.user_id)
    return {"numero": validation.numero, "message": message, "validation": validation_dict(validation, auth)}


def soumettre_groupee(auth: AuthContext, data: dict) -> dict:
    """Avis global sur plusieurs sujets dans un seul tableau ; chaque ligne est une validation distincte."""
    resultats = []
    commun = {
        k: data[k]
        for k in ("signataire_nom", "signataire_fonction", "absence_conflit", "nom_autorise", "engagement_accepte", "societes_groupe")
        if k in data
    }
    for item in data["items"]:
        try:
            with transaction.atomic():
                result = soumettre(auth, item["code"], {**commun, **item}, origine=OrigineValidation.GROUPEE)
            resultats.append({"code": item["code"], "ok": True, "numero": result["numero"], "message": result["message"], "erreur": None})
        except (CodedError, ValidationError, NotFoundError, ForbiddenError) as exc:
            resultats.append({"code": item["code"], "ok": False, "numero": None, "message": None, "erreur": exc.message})
    return {"resultats": resultats, "envoyees": sum(1 for r in resultats if r["ok"])}


@transaction.atomic
def completer(auth: AuthContext, validation_id, data: dict) -> dict:
    validation = _own_validation(auth, validation_id)
    public, confidential = split(data)
    if not public and not confidential:
        raise ValidationError("Aucune réponse à ajouter.")
    ValidationComplement.objects.create(validation=validation, reponses=public, confidentiel_chiffre=_encrypt(confidential))
    write_audit_log(
        action="sujet.validation.complement",
        resource_type="sujet_validation",
        resource_id=validation.id,
        user_id=auth.user_id,
        after={"numero": validation.numero, "champs": sorted([*public, *confidential])},
    )
    return validation_dict(Validation.objects.get(id=validation.id), auth)


def _own_validation(auth: AuthContext, validation_id) -> Validation:
    validation = (
        Validation.objects.select_related("sujet", "version", "sujet__version_courante")
        .prefetch_related("verifications", "complements")
        .filter(id=validation_id, user_id=auth.user_id)
        .first()
    )
    if validation is None:
        raise NotFoundError("Validation introuvable.")
    return validation


def get_own(auth: AuthContext, validation_id) -> dict:
    return validation_dict(_own_validation(auth, validation_id), auth)


# --- Verification par l'Incubateur (doc 2 §7.3) ----------------------------------------------------------------------


@transaction.atomic
def verifier(auth: AuthContext, validation_id, decision: str, motif: str) -> dict:
    from sujets import notify, workflow

    if not can_verify(auth):
        raise ForbiddenError("Vérification réservée à l'Incubateur.")
    validation = Validation.objects.select_related("sujet").filter(id=validation_id).first()
    if validation is None:
        raise NotFoundError("Validation introuvable.")
    sujet = workflow.lock(validation.sujet)
    statut = statut_verification(validation)
    if statut in ("REMPLACEE", DecisionVerification.CONFIRMEE, DecisionVerification.REJETEE):
        raise CodedError(409, "VALIDATION_DEJA_TRAITEE", "Cette validation a déjà été traitée.")
    if decision != DecisionVerification.CONFIRMEE and len((motif or "").strip()) < 3:
        raise ValidationError("Le motif est obligatoire.")
    if decision == DecisionVerification.CONFIRMEE:
        if not compte_verifie(validation.user_id):
            raise CodedError(
                409,
                "COMPTE_NON_VERIFIE",
                "Le compte du valideur n'est pas encore vérifié : la validation est conservée et comptera après vérification du compte.",
            )
        conflit = conflit_interets(sujet, validation.user_id, validation.absence_conflit_declaree, validation.reponses.get("societes_groupe"))
        if conflit:
            raise _conflict_error(conflit)
    row = VerificationValidation.objects.create(validation=validation, decision=decision, motif=motif or "", acteur_id=auth.user_id)
    history.record(
        sujet,
        evenement=Evenement.VERIFICATION,
        acteur_id=auth.user_id,
        motif=f"Validation n° {validation.numero} : {DecisionVerification(decision).label.lower()}." + (f" {motif}" if motif else ""),
        de_statut=sujet.statut,
        de_phase=sujet.phase,
        version=validation.version,
        details={"validation": validation.numero, "decision": decision},
    )
    write_audit_log(
        action="sujet.validation.verify",
        resource_type="sujet_validation",
        resource_id=validation.id,
        user_id=auth.user_id,
        before={"numero": validation.numero, "statut": statut},
        after={"numero": validation.numero, "statut": decision, "motif": motif or ""},
    )
    notify.validation_verifiee(validation, row)
    workflow.synchroniser(sujet, acteur_id=auth.user_id)
    return validation_dict(Validation.objects.get(id=validation.id), auth)


def file_verification(auth: AuthContext, statut: str | None = None, code: str | None = None) -> list[dict]:
    if not can_verify(auth) and not access.is_staff(auth):
        raise ForbiddenError("File réservée à l'Incubateur.")
    qs = Validation.objects.select_related("sujet", "version", "user", "sujet__version_courante", "sujet__guichet").prefetch_related(
        "verifications", "complements"
    )
    if code:
        qs = qs.filter(sujet__code=code)
    rows = [v for v in qs.order_by("cree_le") if not statut or statut_verification(v) == statut]
    return [validation_dict(v, auth) for v in rows]


def get_for_staff(auth: AuthContext, validation_id) -> dict:
    if not access.is_staff(auth):
        raise ForbiddenError("Réservé à l'Incubateur.")
    validation = (
        Validation.objects.select_related("sujet", "version", "user", "sujet__version_courante")
        .prefetch_related("verifications", "complements")
        .filter(id=validation_id)
        .first()
    )
    if validation is None:
        raise NotFoundError("Validation introuvable.")
    if can_read_confidential(auth):
        write_audit_log(
            action="sujet.validation.read_confidential",
            resource_type="sujet_validation",
            resource_id=validation.id,
            user_id=auth.user_id,
            after={"numero": validation.numero},
        )
    return validation_dict(validation, auth)


# --- Versions : mise a jour du cahier, invitation a confirmer, acceptation tacite ------------------------------------


@transaction.atomic
def nouvelle_version(auth: AuthContext, code: str, content: dict, changements: str) -> dict:
    from sujets import workflow

    if not can_verify(auth):
        raise ForbiddenError("Mise à jour du cahier réservée à l'Incubateur.")
    sujet = workflow.lock(code)
    current = sujet.version_courante
    merged = {name: (content.get(name) if content.get(name) is not None else getattr(current, name)) for name in services.ref.CAHIER_FIELDS}
    if services.empreinte(merged) == current.empreinte:
        raise ValidationError("Le contenu est identique à la version courante.")
    version = services.create_version(sujet, merged, source=VersionSource.INCUBATEUR, acteur_id=auth.user_id, changements=changements)
    _set_version(sujet, version, acteur_id=auth.user_id, motif=f"Nouvelle version {version.numero} du cahier des charges : {changements}")
    invitees = inviter_confirmation(sujet, version, motif=changements)
    workflow.synchroniser(sujet, acteur_id=auth.user_id)
    return {"version": presenters.version_dict(version), "invitations": invitees}


def _set_version(sujet: Sujet, version: CahierVersion, *, acteur_id, motif: str) -> None:
    sujet.version_courante = version
    sujet.save(update_fields=["version_courante", "updated_at"])
    history.record(
        sujet,
        evenement=Evenement.NOUVELLE_VERSION,
        acteur_id=acteur_id,
        motif=motif,
        de_statut=sujet.statut,
        de_phase=sujet.phase,
        version=version,
    )
    write_audit_log(
        action="sujet.version.create",
        resource_type="sujet",
        resource_id=sujet.id,
        user_id=acteur_id,
        after={"code": sujet.code, "version": version.numero, "empreinte": version.empreinte, "source": version.source},
    )


def inviter_confirmation(sujet: Sujet, version: CahierVersion, *, motif: str = "") -> int:
    """Invite chaque valideur dont la validation favorable est en cours ou confirmee a confirmer `version`."""
    from sujets import notify

    echeance = timezone.now() + DELAI_CONFIRMATION
    count = 0
    for validation in validations_actives(sujet):
        if validation.avis not in AVIS_POSITIFS or validation.version_id == version.id:
            continue
        invitation, created = VersionAConfirmer.objects.get_or_create(
            validation=validation, version=version, defaults={"echeance": echeance, "motif": motif[:300]}
        )
        if created:
            notify.version_a_confirmer(invitation)
            count += 1
    if count:
        history.record(
            sujet,
            evenement=Evenement.NOUVELLE_VERSION,
            motif=f"{count} valideur(s) invité(s) à confirmer la version {version.numero} (acceptation tacite sous sept jours).",
            de_statut=sujet.statut,
            de_phase=sujet.phase,
            version=version,
            details={"a_confirmer": True, "invitations": count},
        )
    return count


def on_reimport_version(sujet: Sujet, version: CahierVersion, acteur_id=None) -> int:
    """Crochet du re-import (`services.load_catalogue`) : un sujet deja valide n'est jamais remplace en silence."""
    if not sujet.validations.exists():
        return 0
    count = inviter_confirmation(sujet, version, motif="Nouvelle version issue du ré-import du catalogue.")
    if count:
        write_audit_log(
            action="sujet.version.reimport_flag",
            resource_type="sujet",
            resource_id=sujet.id,
            user_id=acteur_id,
            after={"code": sujet.code, "version": version.numero, "invitations": count},
        )
    return count


def _invitation_for(auth: AuthContext, invitation_id) -> VersionAConfirmer:
    invitation = (
        VersionAConfirmer.objects.select_related("validation", "validation__sujet", "version")
        .filter(id=invitation_id, validation__user_id=auth.user_id)
        .first()
    )
    if invitation is None:
        raise NotFoundError("Invitation introuvable.")
    return invitation


@transaction.atomic
def ouvrir_confirmation(auth: AuthContext, invitation_id) -> dict:
    invitation = _invitation_for(auth, invitation_id)
    affichage = AffichageCahier.objects.create(
        sujet=invitation.validation.sujet, version=invitation.version, user_id=auth.user_id, contexte="CONFIRMATION"
    )
    return {
        "invitation": invitation_dict(invitation),
        "cahier": presenters.version_dict(invitation.version),
        "precedente": presenters.version_dict(invitation.validation.version),
        "affichage": {"id": str(affichage.id), "version_id": str(invitation.version_id), "affiche_le": to_json_value(affichage.affiche_le)},
    }


@transaction.atomic
def repondre_confirmation(auth: AuthContext, invitation_id, reponse: str, commentaire: str, affichage_id) -> dict:
    from sujets import notify, workflow

    invitation = _invitation_for(auth, invitation_id)
    if ConfirmationVersion.objects.filter(invitation=invitation).exists():
        raise CodedError(409, "DEJA_REPONDU", "Vous avez déjà répondu à cette invitation.")
    affichage = AffichageCahier.objects.filter(id=affichage_id, user_id=auth.user_id, version=invitation.version).first()
    if affichage is None:
        raise CodedError(409, "CAHIER_NON_AFFICHE", "La nouvelle version du cahier doit être affichée avant votre réponse.")
    if reponse == ReponseConfirmation.REFUSEE and len((commentaire or "").strip()) < 3:
        raise ValidationError("Indiquez ce qui ne vous convient pas dans la nouvelle version.")
    sujet = workflow.lock(invitation.validation.sujet)
    row = ConfirmationVersion.objects.create(
        invitation=invitation, reponse=reponse, commentaire=commentaire or "", affichage=affichage, acteur_id=auth.user_id
    )
    _trace_confirmation(sujet, invitation, row, acteur_id=auth.user_id)
    notify.confirmation_recue(invitation, row)
    workflow.synchroniser(sujet, acteur_id=auth.user_id)
    return invitation_dict(VersionAConfirmer.objects.get(id=invitation.id))


def _trace_confirmation(sujet: Sujet, invitation: VersionAConfirmer, row: ConfirmationVersion, *, acteur_id) -> None:
    label = ReponseConfirmation(row.reponse).label
    history.record(
        sujet,
        evenement=Evenement.CONFIRMATION,
        acteur_id=acteur_id,
        motif=f"Version {invitation.version.numero}, validation n° {invitation.validation.numero} : {label.lower()}.",
        de_statut=sujet.statut,
        de_phase=sujet.phase,
        version=invitation.version,
        details={"validation": invitation.validation.numero, "reponse": row.reponse},
    )
    write_audit_log(
        action="sujet.version.confirm",
        resource_type="sujet_validation",
        resource_id=invitation.validation_id,
        user_id=acteur_id,
        after={"numero": invitation.validation.numero, "version": invitation.version.numero, "reponse": row.reponse},
    )


def accepter_tacitement(now=None) -> int:
    """Invitations echues sans reponse : version reputee acceptee (motif trace « acceptation tacite »). Idempotente."""
    from sujets import workflow

    now = now or timezone.now()
    count = 0
    for invitation in VersionAConfirmer.objects.filter(echeance__lte=now, reponse__isnull=True).select_related(
        "validation", "validation__sujet", "version"
    ):
        with transaction.atomic():
            sujet = workflow.lock(invitation.validation.sujet)
            if ConfirmationVersion.objects.filter(invitation=invitation).exists():
                continue
            row = ConfirmationVersion.objects.create(
                invitation=invitation, reponse=ReponseConfirmation.TACITE, commentaire="Acceptation tacite : aucune réponse sous sept jours."
            )
            _trace_confirmation(sujet, invitation, row, acteur_id=None)
            workflow.synchroniser(sujet, motif="Acceptation tacite de la nouvelle version (sans réponse sous sept jours).")
            count += 1
    return count


# --- Presentation (niveaux de confidentialite) ------------------------------------------------------------------------


def invitation_dict(invitation: VersionAConfirmer) -> dict:
    try:
        reponse = invitation.reponse
    except ConfirmationVersion.DoesNotExist:
        reponse = None
    return {
        "id": str(invitation.id),
        "sujet_code": invitation.validation.sujet.code,
        "validation_numero": invitation.validation.numero,
        "version": invitation.version.numero,
        "version_precedente": invitation.validation.version.numero,
        "changements": invitation.version.changements,
        "echeance": to_json_value(invitation.echeance),
        "reponse": reponse.reponse if reponse else None,
        "repondu_le": to_json_value(reponse.cree_le) if reponse else None,
    }


def validation_dict(validation: Validation, auth: AuthContext | None) -> dict:
    """
    Niveaux : proprietaire (toutes ses reponses), personnel de l'Incubateur (identite, blocs A, B, E, F), lecteurs
    habilites (blocs C et D en plus). Aucun autre appelant ne recoit de validation : seulement les compteurs publics.
    """
    owner = bool(auth) and str(validation.user_id) == auth.user_id
    staff = access.is_staff(auth)
    if not owner and not staff:
        raise ForbiddenError("Validation réservée à son auteur et à l'Incubateur.")
    confidential_ok = owner or can_read_confidential(auth)
    verifications = list(validation.verifications.all())
    from sujets.models import LettreInteret

    lettre = LettreInteret.objects.filter(validation=validation).first()
    data = {
        "id": str(validation.id),
        "numero": validation.numero,
        "sujet": {
            "code": validation.sujet.code,
            "titre": validation.sujet.version_courante.titre if validation.sujet.version_courante_id else "",
        },
        "version": validation.version.numero,
        "version_courante": validation.sujet.version_courante.numero if validation.sujet.version_courante_id else None,
        "empreinte": validation.empreinte,
        "affiche_le": to_json_value(validation.affiche_le) if validation.affiche_le else None,
        "type": validation.type,
        "avis": validation.avis,
        "avis_label": Avis(validation.avis).label,
        "origine": validation.origine,
        "cree_le": to_json_value(validation.cree_le),
        "statut_verification": statut_verification(validation),
        "verifications": [
            {
                "decision": v.decision,
                "decision_label": DecisionVerification(v.decision).label,
                "motif": v.motif,
                "cree_le": to_json_value(v.cree_le),
            }
            for v in verifications
        ],
        "nom_autorise": validation.nom_autorise,
        "signataire_nom": validation.signataire_nom,
        "signataire_fonction": validation.signataire_fonction,
        "absence_conflit_declaree": validation.absence_conflit_declaree,
        "engagement_texte": validation.engagement_texte,
        "reponses": reponses(validation),
        "confidentiel": reponses_confidentielles(validation) if confidential_ok else None,
        "confidentiel_masque": not confidential_ok,
        "lettre": {"numero": lettre.numero, "signe_le": to_json_value(lettre.signe_le)} if lettre else None,
        "lettre_possible": "LETTRE_INTERET" in (reponses(validation).get("q14") or []) and validation.avis in AVIS_POSITIFS,
        "invitations": [
            invitation_dict(i) for i in validation.versions_a_confirmer.select_related("version", "validation__sujet", "validation__version")
        ],
        "valideur": None,
    }
    if staff:
        user = validation.user
        data["valideur"] = {
            "id": str(user.id),
            "full_name": user.full_name,
            "email": user.email,
            "organisation": validation.organisation,
            "secteur": validation.secteur,
            "roles": validation.roles,
            "compte_verifie_a_l_envoi": validation.compte_verifie,
            "compte_verifie": compte_verifie(validation.user_id),
        }
    return data


def indicateurs_publics(sujet: Sujet) -> dict:
    """Compteurs de la fiche (doc 2 §4.1) : validations confirmees, sans nom sauf accord ; jamais de donnee confidentielle."""
    comptees = [
        v
        for v in validations_actives(sujet)
        if v.avis in AVIS_POSITIFS and (d := derniere_decision(v)) and d.decision == DecisionVerification.CONFIRMEE
    ]
    mentions = []
    for v in comptees:
        if v.nom_autorise and v.organisation:
            mentions.append(f"Validé par {v.organisation}")
        else:
            qualite = "une institution" if _compte_comme(v, sujet) == "INSTITUTION" else "une entreprise"
            secteur = f" du secteur {v.secteur.lower()}" if v.secteur else " du secteur"
            mentions.append(f"Validé par {qualite}{secteur}")
    return {
        "validations": len(comptees),
        "entreprises": sum(1 for v in comptees if _compte_comme(v, sujet) == "ENTREPRISE"),
        "institutions": sum(1 for v in comptees if _compte_comme(v, sujet) == "INSTITUTION"),
        "mentions": mentions,
        "en_verification": sum(1 for v in validations_actives(sujet) if v.avis in AVIS_POSITIFS and statut_verification(v) == "EN_ATTENTE"),
        "mpme_capables": _count_lot2("ManifestationCapacite", sujet),
        "etudiants_interesses": _count_lot2("SuiviSujet", sujet),
        "proposition": _mention_proposition(sujet),
        "procedure_hors_ligne": PROCEDURE_HORS_LIGNE if sujet.hors_ligne else None,
    }


def _count_lot2(model_name: str, sujet: Sujet) -> int | None:
    """Compteurs des MPME capables et des etudiants interesses (modeles du Lot 2b), s'ils existent."""
    from django.apps import apps

    try:
        model = apps.get_model("sujets", model_name)
        return model.objects.filter(sujet=sujet).count()
    except Exception:  # noqa: BLE001 (modele absent ou champ different : compteur non affiche)
        return None


def _mention_proposition(sujet: Sujet) -> str | None:
    from sujets.models import Recueil

    if sujet.recueil != Recueil.PROPOSITION:
        return None
    label = normalize_text(sujet.recueil_libelle)
    return "Sujet proposé par une institution" if "INSTITUTION" in label else "Sujet proposé par une entreprise"
