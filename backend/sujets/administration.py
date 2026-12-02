"""
Corrections de l'administrateur (permission `sujet:manage`) : guichet de rattachement et validation institutionnelle
d'un sujet, table filiere -> guichet (sujets TRANSVERSAL), regles de validation institutionnelle, responsables de
suivi et validation par guichet. Chaque correction est journalisee (audit chaine + historique du sujet) ; les cles
derivees des autres sujets sont recalculees par `services.recompute`.
"""

from __future__ import annotations

from django.db import transaction

from core.audit import write_audit_log
from core.errors import NotFoundError, ValidationError
from matching import domains as dom
from sujets import derive, history, services
from sujets import referentiels as ref
from sujets.models import Evenement, FiliereGuichet, PorteeRegle, RegleInstitutionnelle, ResponsableGuichet, SourceDerivee, Sujet


def _guichet(code: str):
    from guichets.models import Guichet

    full = derive.full_guichet_code(code)
    guichet = Guichet.objects.filter(code=full).first() if full else None
    if guichet is None:
        raise ValidationError(f"Guichet inconnu : {code}.")
    return guichet


def get_sujet(code: str) -> Sujet:
    sujet = Sujet.objects.select_related("guichet", "version_courante").filter(code=code).first()
    if sujet is None:
        raise NotFoundError("Sujet introuvable.")
    return sujet


@transaction.atomic
def corriger_sujet(code: str, data: dict, acteur_id) -> Sujet:
    """
    `guichet_code` : code d'un des 12 guichets (correction) ou null (retour au rattachement automatique) ;
    `institution_requise` : booleen (correction) ou null (retour aux regles) ; `institution_label` facultatif.
    """
    sujet = Sujet.objects.select_for_update(of=("self",)).select_related("version_courante").filter(code=code).first()
    if sujet is None:
        raise NotFoundError("Sujet introuvable.")
    before = {n: getattr(sujet, n) for n in derive.DERIVED_FIELDS}
    if "guichet_code" in data:
        if data["guichet_code"]:
            sujet.guichet = _guichet(data["guichet_code"])
            sujet.guichet_source = SourceDerivee.ADMIN
        else:
            sujet.guichet_source = SourceDerivee.DONNEES
    if "institution_requise" in data:
        if data["institution_requise"] is None:
            sujet.institution_source = SourceDerivee.TABLE
        else:
            sujet.institution_requise = data["institution_requise"]
            sujet.institution_label = data.get("institution_label", sujet.institution_label) or ""
            sujet.institution_source = SourceDerivee.ADMIN
    elif "institution_label" in data and sujet.institution_source == SourceDerivee.ADMIN:
        sujet.institution_label = data["institution_label"] or ""
    derive.apply(sujet, derive.load_tables())
    changed = {n for n in derive.DERIVED_FIELDS if getattr(sujet, n) != before[n]}
    if changed:
        sujet.save(update_fields=sorted({"guichet" if n == "guichet_id" else n for n in changed} | {"updated_at"}))
        details = {n: {"avant": services._json(before[n]), "apres": services._json(getattr(sujet, n))} for n in sorted(changed)}
        history.record(
            sujet,
            evenement=Evenement.CORRECTION,
            acteur_id=acteur_id,
            motif=data["motif"],
            de_statut=sujet.statut,
            de_phase=sujet.phase,
            details=details,
        )
        write_audit_log(
            action="sujet.routing.correct",
            resource_type="sujet",
            resource_id=sujet.id,
            user_id=acteur_id,
            before=None,
            after={"code": sujet.code, **details},
        )
    return sujet


def list_filiere_guichets() -> list[dict]:
    rows = {row.filiere: row for row in FiliereGuichet.objects.select_related("guichet")}
    keys = [*dom.FILIERES, ref.TRANSVERSAL]
    counts = {}
    for filiere in Sujet.objects.filter(guichet_code=ref.TRANSVERSAL).values_list("filiere_rattachement", flat=True):
        counts[filiere] = counts.get(filiere, 0) + 1
    return [
        {
            "filiere": key,
            "filiereLabel": dom.filiere_label(key) if key != ref.TRANSVERSAL else "Sujets transversaux sans filière reconnue",
            "guichetCode": rows[key].guichet.code if key in rows else None,
            "guichetName": rows[key].guichet.name if key in rows else None,
            "sujetsTransversaux": counts.get(key, 0),
        }
        for key in keys
    ]


@transaction.atomic
def set_filiere_guichet(filiere: str, guichet_code: str, acteur_id) -> list[str]:
    if filiere not in dom.FILIERES and filiere != ref.TRANSVERSAL:
        raise ValidationError(f"Filière inconnue : {filiere}.")
    guichet = _guichet(guichet_code)
    previous = FiliereGuichet.objects.filter(filiere=filiere).select_related("guichet").first()
    FiliereGuichet.objects.update_or_create(filiere=filiere, defaults={"guichet": guichet, "modifie_par_id": acteur_id})
    write_audit_log(
        action="sujet.rattachement.update",
        resource_type="sujet_filiere_guichet",
        resource_id=filiere,
        user_id=acteur_id,
        before={"guichet": previous.guichet.code} if previous else None,
        after={"guichet": guichet.code},
    )
    return services.recompute(
        Sujet.objects.filter(guichet_source=SourceDerivee.TABLE),
        acteur_id=acteur_id,
        motif=f"Rattachement de la filière {filiere} au guichet {guichet.code}.",
    )


def list_regles() -> list[dict]:
    return [
        {
            "id": str(r.id),
            "portee": r.portee,
            "valeur": r.valeur,
            "valeurLabel": dom.filiere_label(r.valeur) if r.portee == PorteeRegle.FILIERE else r.valeur,
            "institutionLabel": r.institution_label,
            "active": r.active,
        }
        for r in RegleInstitutionnelle.objects.all()
    ]


@transaction.atomic
def set_regle(data: dict, acteur_id) -> list[str]:
    portee, valeur = data["portee"], data["valeur"]
    if portee == PorteeRegle.FILIERE and valeur not in dom.FILIERES:
        raise ValidationError(f"Filière inconnue : {valeur}.")
    if portee == PorteeRegle.GUICHET:
        valeur = _guichet(valeur).code
    regle, created = RegleInstitutionnelle.objects.update_or_create(
        portee=portee,
        valeur=valeur,
        defaults={"active": data.get("active", True), "institution_label": data.get("institution_label", ""), "modifie_par_id": acteur_id},
    )
    write_audit_log(
        action="sujet.regle-institutionnelle.update",
        resource_type="sujet_regle_institutionnelle",
        resource_id=regle.id,
        user_id=acteur_id,
        after={"portee": portee, "valeur": valeur, "active": regle.active, "institutionLabel": regle.institution_label, "created": created},
    )
    return services.recompute(
        Sujet.objects.exclude(institution_source=SourceDerivee.ADMIN),
        acteur_id=acteur_id,
        motif=f"Règle de validation institutionnelle {portee} {valeur} mise à jour.",
    )


def list_responsables() -> list[dict]:
    from guichets.models import Guichet

    rows = {r.guichet_id: r for r in ResponsableGuichet.objects.select_related("user")}
    return [
        {
            "guichetCode": g.code,
            "guichetName": g.name,
            "userId": str(rows[g.id].user_id) if g.id in rows else None,
            "userName": rows[g.id].user.full_name if g.id in rows else None,
            "sujets": g.sujets.count(),
        }
        for g in Guichet.objects.filter(code__in=[derive.full_guichet_code(c) for c in ref.GUICHETS_FICHIER if c != ref.TRANSVERSAL]).order_by(
            "order"
        )
    ]


@transaction.atomic
def set_responsable(guichet_code: str, user_id, acteur_id) -> None:
    """Affecte un compte FOLLOWUP_OFFICER actif ; `user_id` vide : retire l'affectation."""
    from accounts.models import User

    guichet = _guichet(guichet_code)
    previous = ResponsableGuichet.objects.filter(guichet=guichet).first()
    if not user_id:
        if previous:
            previous.delete()
    else:
        user = User.objects.filter(id=user_id, status="ACTIVE", roles__role="FOLLOWUP_OFFICER").first()
        if user is None:
            raise ValidationError("Le responsable doit être un compte actif « Responsable du suivi du Mémoire-projet » (FOLLOWUP_OFFICER).")
        ResponsableGuichet.objects.update_or_create(guichet=guichet, defaults={"user": user, "assigne_par_id": acteur_id})
    write_audit_log(
        action="sujet.responsable.assign",
        resource_type="sujet_responsable_guichet",
        resource_id=guichet.code,
        user_id=acteur_id,
        before={"user": str(previous.user_id)} if previous else None,
        after={"user": str(user_id)} if user_id else None,
    )
