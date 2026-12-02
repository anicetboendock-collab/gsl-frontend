"""
Candidature d'une MPME ou d'une start-up porteuse d'un sujet ouvert (GCL-SPEC-VAL-2026-01 §5.3 ; GCL-SPEC-DASH-2026-01
§4.4 : « porter un sujet moyen ou lourd en y associant au moins un jeune chercheur »).

AUCUN CIRCUIT PARALLELE : la candidature est une `applications.Application` (champ `sujet` renseigne, contrainte unique
partielle `uniq_active_application_per_sujet`), soumise d'emblee (statut SUBMITTED) et evaluee par le circuit existant
(file des evaluateurs du guichet, decision, accuse de reception officiel). Les exigences propres au porteur, qui
remplacent les accords d'encadrement d'un memoire, sont controlees ici :

- sujet OUVERT, en ligne (pas DSEC), moyen ou lourd, porteurs admis comprenant les MPME (`MIXTE`, `ENTREPRISES_PRIORITAIRES`) ;
- au moins un jeune chercheur associe : invitation de binome ACCEPTEE sur ce sujet, etudiant-chercheur, doctorant ou
  post-doctorant (role STUDENT ou RESEARCHER), AGE DE MOINS DE 40 ANS A LA DATE DU DEPOT (controle automatique,
  scenario 9 : 40 ans refuse, 39 ans accepte) ; date de naissance du dossier KYU valide, sinon de la fiche FE-GCL-ETUDIANT ;
- capacite technique et programme de travail obligatoires ; declaration « société à capitaux congolais » (Loi n° 26/017,
  art. 3, pt 24) ; implantation dans la province pour un sujet provincial ;
- participation de l'entreprise et capacite de tresorerie : FACULTATIVES, CHIFFREES, rangees hors de la candidature
  (`CandidatureEntreprise`), jamais montrees au Jury Special ni aux evaluateurs (scenario 10) : seuls l'entreprise et le
  responsable du suivi du sujet les lisent.
"""

from __future__ import annotations

import datetime
from decimal import Decimal, InvalidOperation

from django.db import IntegrityError, transaction
from django.utils import timezone

from core.audit import write_audit_log
from core.crypto import decrypt_text, encrypt_text
from core.enums import ApplicationStatus, GuichetStatus, NotificationChannel
from core.errors import CodedError, ConflictError, NotFoundError, ValidationError
from core.permissions import AuthContext, can_access_guichet
from core.serialization import to_json_value
from sujets import access, capacite
from sujets.models import CandidatureEntreprise, InvitationBinome, InvitationStatut, Sujet, SujetStatut

AGE_MAX = 40
MESSAGE_PARTICIPATION = "Ce champ est facultatif. Il n'est pas pris en compte dans la sélection."
MESSAGE_DEPOT = "Votre candidature pour le sujet {code} a bien été reçue. Elle est transmise au guichet {guichet} pour évaluation."
DUPLICATE = "Votre entreprise a déjà une candidature en cours pour ce sujet."


# --- Age du jeune chercheur ---------------------------------------------------------------------------------------------


def birth_date_of(user_id) -> datetime.date | None:
    """Dossier KYU valide (identite verifiee), sinon date saisie dans la fiche FE-GCL-ETUDIANT."""
    from registration.linked import validated_kyu

    dossier = validated_kyu(user_id)
    if dossier is not None and dossier.birth_date:
        return dossier.birth_date
    raw = capacite._fiche_etudiant(user_id).get("date_naissance")
    try:
        return datetime.date.fromisoformat(str(raw)[:10]) if raw else None
    except ValueError:
        return None


def age_at(birth: datetime.date, day: datetime.date) -> int:
    return day.year - birth.year - ((day.month, day.day) < (birth.month, birth.day))


def jeune_chercheur_eligible(user_id, day: datetime.date) -> tuple[bool, str]:
    """Moins de 40 ans a la date du depot : 40 ans ou plus refuse, 39 ans accepte (doc 2 §5.3 et §6)."""
    birth = birth_date_of(user_id)
    if birth is None:
        return False, "date de naissance inconnue (dossier KYU ou fiche d'inscription à compléter)"
    if age_at(birth, day) >= AGE_MAX:
        return False, f"{AGE_MAX} ans ou plus à la date du dépôt"
    return True, ""


def date_limite_candidature(sujet_id) -> datetime.date | None:
    """Date limite fixee a l'ouverture du sujet (engagement d'apport confirme, Lot 3a) ; None si aucune n'est fixee."""
    from sujets.apport_models import ApportEngagement, EngagementStatut

    return (
        ApportEngagement.objects.filter(sujet_id=sujet_id, statut=EngagementStatut.CONFIRME)
        .values_list("date_limite_candidature", flat=True)
        .first()
    )


def candidatures_closes(sujet: Sujet, day: datetime.date) -> str:
    """Motif de fermeture (sujet plus ouvert ou date limite depassee), chaine vide si le depot est encore possible."""
    if sujet.statut != SujetStatut.OUVERT:
        return "Les candidatures s'ouvrent quand le sujet est financé et ouvert."
    limite = date_limite_candidature(sujet.pk)
    if limite is not None and day > limite:
        return f"Les candidatures pour ce sujet sont closes depuis le {capacite.date_fr(limite)}."
    return ""


def controle_soumission(application, day: datetime.date) -> None:
    """
    Soumission d'un brouillon rattache a un sujet (etudiant ou chercheur) : le sujet doit etre encore ouvert, la date
    limite non depassee, et le candidat avoir moins de 40 ans A LA DATE DU DEPOT (pas seulement a la creation du brouillon).
    """
    if application.sujet_id is None:
        return
    sujet = Sujet.objects.get(pk=application.sujet_id)
    motif = candidatures_closes(sujet, day)
    if motif:
        raise ConflictError(motif)
    ok, raison = jeune_chercheur_eligible(application.user_id, day)
    if not ok:
        raise ValidationError(f"Candidature impossible : {raison}. Vous devez avoir moins de 40 ans à la date du dépôt.")


# --- Eligibilite ----------------------------------------------------------------------------------------------------------


def peut_candidater(auth: AuthContext | None, sujet: Sujet) -> tuple[bool, str]:
    if not access.has(auth, access.CAPACITY):
        return False, "Candidature réservée aux MPME et start-up."
    if sujet.hors_ligne:
        return False, "Ce sujet relève du guichet DSEC : candidature selon la procédure hors ligne du guichet."
    motif = candidatures_closes(sujet, timezone.localdate())
    if motif:
        return False, motif
    if not capacite.porteurs_mpme(sujet):
        return False, "Ce sujet n'admet pas de MPME comme porteur (sujet léger : proposez plutôt d'accueillir le projet)."
    if not access.can_carry(auth, sujet):
        return False, "Ce sujet ne peut pas être porté par votre compte."
    guichet = sujet.guichet
    if guichet is None or guichet.status != GuichetStatus.ACTIVE or guichet.is_sensitive:
        return False, "Le guichet de suivi de ce sujet n'est pas ouvert aux candidatures en ligne."
    return True, ""


def est_porteur(user_id, sujet_id) -> bool:
    """Le compte a une candidature non rejetee comme porteur du sujet (conflit d'interets du Lot 1a, scenario 6)."""
    from applications.models import Application

    return Application.objects.filter(user_id=user_id, sujet_id=sujet_id).exclude(status=ApplicationStatus.REJECTED).exists()


def _binomes_retenus(auth: AuthContext, sujet: Sujet, ids: list, day: datetime.date) -> list[InvitationBinome]:
    """Invitations acceptees designees par l'entreprise (toutes si aucune n'est designee) ; au moins un jeune chercheur eligible."""
    qs = InvitationBinome.objects.select_related("chercheur").filter(
        sujet=sujet, entreprise_id=auth.user_id, statut=InvitationStatut.ACCEPTED, chercheur__status="ACTIVE"
    )
    if ids:
        qs = qs.filter(id__in=[capacite._uuid(i) for i in ids if capacite._uuid(i)])
    binomes = list(qs)
    if ids and len(binomes) != len(set(map(str, ids))):
        raise ValidationError("Un jeune chercheur désigné n'a pas accepté votre invitation sur ce sujet.")
    if not binomes:
        raise CodedError(
            409,
            "JEUNE_CHERCHEUR_REQUIS",
            "Associez au moins un jeune chercheur : invitez un étudiant-chercheur qui suit ce sujet ; il doit accepter en ligne.",
        )
    refus = []
    for b in binomes:
        ok, raison = jeune_chercheur_eligible(b.chercheur_id, day)
        if not ok:
            refus.append(f"{b.chercheur.full_name} : {raison}")
    if refus:
        raise CodedError(
            409,
            "JEUNE_CHERCHEUR_INELIGIBLE",
            "Le jeune chercheur associé doit avoir moins de 40 ans à la date du dépôt. " + " ; ".join(refus) + ".",
            {"refus": refus},
        )
    return binomes


def _montant(value) -> str:
    if value in (None, ""):
        return ""
    try:
        amount = Decimal(str(value))
    except InvalidOperation as exc:
        raise ValidationError("Montant de participation invalide.") from exc
    if amount < 0:
        raise ValidationError("Montant de participation invalide.")
    return str(amount.quantize(Decimal("0.01")))


def deposer(auth: AuthContext, code: str, data: dict) -> dict:
    from applications.models import (
        ApplicantProfile,  # Lot 1
        Application,
    )

    capacite.require_mpme(auth)
    sujet = capacite.get_visible(auth, code)
    capacite.assert_en_ligne(sujet)
    ok, raison = peut_candidater(auth, sujet)
    if not ok:
        raise ConflictError(raison)
    if not data.get("capitaux_congolais"):
        raise ValidationError(
            "Seule une société à capitaux congolais (Loi n° 26/017, art. 3, pt 24) peut porter un sujet : cochez la déclaration."
        )
    if sujet.province and data.get("implantation_province") != sujet.province:
        raise ValidationError(f"Sujet provincial : votre entreprise doit être implantée dans la province {sujet.province}.")
    if est_porteur(auth.user_id, sujet.id):
        raise ConflictError(DUPLICATE)
    today = timezone.localdate()
    binomes = _binomes_retenus(auth, sujet, data.get("invitation_ids") or [], today)
    references = capacite._pieces(auth, data.get("piece_reference_ids"))
    tresorerie = capacite._pieces(auth, data.get("piece_tresorerie_ids"))
    montant = _montant(data.get("participation_montant"))
    entity = capacite.entite_mpme(auth.user_id)
    nom = (entity.name if entity else capacite.entreprise_nom(auth.user_id))[:200]
    # Ce que voient les evaluateurs dans la candidature : rien de confidentiel (ni participation, ni tresorerie).
    form_data = {
        "porteur": "MPME",
        "entreprise": nom,
        "capacite_technique": data["capacite_technique"],
        "programme_travail": data["programme_travail"],
        "laboratoire_essai": data.get("laboratoire_essai", ""),
        "jeunes_chercheurs": [b.chercheur.full_name for b in binomes],
    }
    try:
        with transaction.atomic():
            application = Application.objects.create(
                user_id=auth.user_id,
                guichet=sujet.guichet,
                sujet=sujet,
                # Lot 1 : profil ENTREPRISE (choix ajoute a applications.ApplicantProfile, migration applications/0006).
                applicant_profile=ApplicantProfile.ENTREPRISE,
                motivation=data.get("motivation") or None,
                form_data=form_data,
                status=ApplicationStatus.SUBMITTED,
                submitted_at=timezone.now(),
            )
            candidature = CandidatureEntreprise.objects.create(
                application=application,
                sujet=sujet,
                entreprise_nom=nom,
                rccm=(entity.rccm if entity else "")[:60],
                siege=(entity.territory if entity else "")[:200],
                capitaux_congolais=True,
                implantation_province=data.get("implantation_province", "")[:60],
                capacite_technique=data["capacite_technique"],
                programme_travail=data["programme_travail"],
                laboratoire_essai=data.get("laboratoire_essai", ""),
                participation_montant_chiffre=encrypt_text(montant) if montant else "",
                participation_nature=data.get("participation_nature", "") or "",
                tresorerie_chiffre=encrypt_text(data["tresorerie"]) if data.get("tresorerie") else "",
            )
            candidature.chercheurs.set(binomes)
            candidature.pieces_references.set(references)
            candidature.pieces_tresorerie.set(tresorerie)
            write_audit_log(
                user_id=auth.user_id,
                action="application.submit",
                resource_type="Application",
                resource_id=application.id,
                after={"status": "SUBMITTED", "sujet": sujet.code, "porteur": "MPME", "jeunesChercheurs": len(binomes)},
            )
    except IntegrityError as exc:  # deux depots simultanes : la contrainte unique partielle tranche
        raise ConflictError(DUPLICATE) from exc

    message = MESSAGE_DEPOT.format(code=sujet.code, guichet=sujet.guichet.name)
    capacite._notify(
        auth.user_id,
        type="APPLICATION_SUBMITTED",
        title="Candidature soumise",
        body=message,
        metadata={"kind": "sujet_candidature", "sujet": sujet.code, "applicationId": str(application.id)},
        channel=NotificationChannel.IN_APP,
    )
    for b in binomes:
        capacite._notify(
            b.chercheur_id,
            type="APPLICATION_SUBMITTED",
            title=f"Candidature déposée : {sujet.code}",
            body=f"{nom} a déposé sa candidature pour le sujet {sujet.code} en vous associant comme jeune chercheur.",
            metadata={"kind": "sujet_candidature_binome", "sujet": sujet.code},
            channel=NotificationChannel.IN_APP,
        )
    from documents.official import issue_application_receipt, safely

    application_id = application.id
    transaction.on_commit(lambda: safely(issue_application_receipt, application_id))
    return {"candidature": candidature_dict(candidature_for(application.id), auth), "message": message}


# --- Lecture --------------------------------------------------------------------------------------------------------------


def candidature_for(application_id) -> CandidatureEntreprise | None:
    return (
        CandidatureEntreprise.objects.select_related("application__guichet", "sujet__version_courante", "sujet__guichet")
        .prefetch_related("chercheurs__chercheur", "pieces_references", "pieces_tresorerie")
        .filter(application_id=application_id)
        .first()
    )


def voit_confidentiel(auth: AuthContext, candidature: CandidatureEntreprise) -> bool:
    """Participation et tresorerie : l'entreprise elle-meme et le responsable du suivi du sujet, personne d'autre."""
    from sujets.routing import responsable_for

    if str(candidature.application.user_id) == str(auth.user_id):
        return True
    responsable = responsable_for(candidature.sujet)
    return responsable is not None and str(responsable.id) == str(auth.user_id) and access.has(auth, access.OFFICER)


def _open(cipher: str) -> str:
    try:
        return decrypt_text(cipher) if cipher else ""
    except Exception:  # pragma: no cover - cle tournee ou donnee alteree : jamais d'erreur 500 a la lecture
        return ""


def candidature_dict(c: CandidatureEntreprise, auth: AuthContext) -> dict:
    a = c.application
    data = {
        "id": str(a.id),
        "sujet": {"code": c.sujet.code, "titre": capacite.titre(c.sujet)},
        "guichet": {"code": a.guichet.code, "name": a.guichet.name},
        "status": a.status,
        "submitted_at": to_json_value(a.submitted_at) if a.submitted_at else None,
        "decision_comment": a.decision_comment,
        "entreprise_nom": c.entreprise_nom,
        "rccm": c.rccm,
        "siege": c.siege,
        "capitaux_congolais": c.capitaux_congolais,
        "implantation_province": c.implantation_province or None,
        "capacite_technique": c.capacite_technique,
        "programme_travail": c.programme_travail,
        "laboratoire_essai": c.laboratoire_essai,
        "jeunes_chercheurs": [{"id": str(b.chercheur_id), "full_name": b.chercheur.full_name} for b in c.chercheurs.all()],
        "pieces_references": [{"id": str(d.id), "name": d.original_name} for d in c.pieces_references.all()],
        "confidentiel_visible": False,
        "participation": None,
    }
    if voit_confidentiel(auth, c):
        data["confidentiel_visible"] = True
        data["participation"] = {
            "montant": _open(c.participation_montant_chiffre) or None,
            "nature": c.participation_nature or None,
            "tresorerie": _open(c.tresorerie_chiffre) or None,
            "pieces_tresorerie": [{"id": str(d.id), "name": d.original_name} for d in c.pieces_tresorerie.all()],
            "mention": MESSAGE_PARTICIPATION,
        }
    return data


def ma_candidature(auth: AuthContext, code: str) -> dict | None:
    from applications.models import Application

    capacite.require_mpme(auth)
    sujet = capacite.get_visible(auth, code)
    application = Application.objects.filter(user_id=auth.user_id, sujet=sujet).order_by("-created_at").first()
    if application is None:
        return None
    candidature = candidature_for(application.id)
    return candidature_dict(candidature, auth) if candidature else None


def detail(auth: AuthContext, application_id) -> dict:
    """
    Entreprise, evaluateurs habilites sur le guichet (`application:review-*`) et responsable du suivi du sujet. Les autres
    comptes, dont le Jury Special, n'y ont pas acces (404) ; la participation ne sort que vers l'entreprise et le
    responsable du suivi, et chaque lecture d'un tiers est journalisee.
    """
    from sujets.routing import responsable_for

    pk = capacite._uuid(application_id)
    candidature = candidature_for(pk) if pk else None
    if candidature is None:
        raise NotFoundError("Candidature introuvable.")
    owner = str(candidature.application.user_id) == str(auth.user_id)
    reviewer = can_access_guichet(auth, str(candidature.application.guichet_id), "application:review-all", "application:review-scoped")
    responsable = responsable_for(candidature.sujet)
    officer = responsable is not None and str(responsable.id) == str(auth.user_id)
    if not (owner or reviewer or officer):
        raise NotFoundError("Candidature introuvable.")
    if not owner:
        write_audit_log(
            user_id=auth.user_id,
            action="sujet.candidature_entreprise_read",
            resource_type="Application",
            resource_id=candidature.application_id,
            after={"confidentiel": voit_confidentiel(auth, candidature)},
        )
    return candidature_dict(candidature, auth)
