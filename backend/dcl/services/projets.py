"""
Parcours d'un projet (specification §3) : brouillon, depot avec le code de l'Eglise et validation de la qualite
de membre (§2 bis), etude, structuration et avis de GCL, envoi de la fiche-projet, levee de fonds, decaissement
par tranches apres attestation des jalons, accompagnement de 24 mois et maturite.

L'acces au depot ne depend jamais des dons du fidele. L'etude du projet est gratuite.
"""

import datetime

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Count

from core.audit import write_audit_log
from core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationError
from dcl import calendar, notify, params
from dcl.enums import (
    JALON_MOIS,
    CodeJalon,
    DecisionAvis,
    RoleEglise,
    StatutDemande,
    StatutEglise,
    StatutProjet,
    StatutTranche,
    Tradition,
)
from dcl.models import (
    DeclarationCommunaute,
    DemandeAdhesion,
    Eglise,
    FideleEglise,
    FideleProfil,
    Jalon,
    Projet,
    ProjetAvisGcl,
    ProjetMaturite,
    ProjetMessage,
    ProjetPiece,
    ProjetPosteBudget,
    Tranche,
)
from dcl.services import fideles
from dcl.services.common import D, amount, change_status, eglise_resume, j, journal, now, unprocessable
from dcl.services.communautes import ascii_upper

EDITABLE = (StatutProjet.BROUILLON, StatutProjet.A_RETRAVAILLER)
# Transitions manuelles autorisees a GCL (POST /statut). L'avis (VALIDE / A_RETRAVAILLER), l'envoi a l'Eglise,
# le financement et l'entree en accompagnement ont leurs propres routes et regles.
TRANSITIONS = {
    StatutProjet.SOUMIS: {StatutProjet.EN_ETUDE, StatutProjet.ABANDONNE},
    StatutProjet.EN_ETUDE: {StatutProjet.EN_STRUCTURATION, StatutProjet.ABANDONNE},
    StatutProjet.EN_STRUCTURATION: {StatutProjet.EN_ETUDE, StatutProjet.ABANDONNE},
    StatutProjet.VALIDE: {StatutProjet.ABANDONNE},
    StatutProjet.ENVOYE_EGLISE: {StatutProjet.EN_COLLECTE, StatutProjet.ABANDONNE},
    StatutProjet.EN_COLLECTE: {StatutProjet.FINANCE, StatutProjet.PARTIELLEMENT_FINANCE, StatutProjet.ABANDONNE},
    StatutProjet.PARTIELLEMENT_FINANCE: {StatutProjet.ENVOYE_EGLISE, StatutProjet.FINANCE, StatutProjet.ABANDONNE},
    StatutProjet.FINANCE: {StatutProjet.ABANDONNE},
    StatutProjet.EN_ACCOMPAGNEMENT: {StatutProjet.MATURE, StatutProjet.ABANDONNE},
}
FICHE_STATUTS = {
    StatutProjet.VALIDE,
    StatutProjet.ENVOYE_EGLISE,
    StatutProjet.EN_COLLECTE,
    StatutProjet.FINANCE,
    StatutProjet.PARTIELLEMENT_FINANCE,
    StatutProjet.EN_ACCOMPAGNEMENT,
    StatutProjet.MATURE,
}
CHURCH_VISIBLE = FICHE_STATUTS - {StatutProjet.VALIDE}
PIECES_PAR_JALON = {
    CodeJalon.M3: ["Statuts", "RCCM", "Attestation bancaire"],
    CodeJalon.M6: ["Factures", "Registre des ventes"],
    CodeJalon.M12: ["Attestation GCL (QR code)"],
    CodeJalon.M18: ["Bon de commande ou contrat"],
    CodeJalon.M24: ["Rapport de maturité"],
}


def add_months(day: datetime.date, months: int) -> datetime.date:
    import calendar as _cal

    month0 = day.month - 1 + months
    year, month = day.year + month0 // 12, month0 % 12 + 1
    return datetime.date(year, month, min(day.day, _cal.monthrange(year, month)[1]))


def plan_affaires_path() -> str:
    """Route du tableau de bord du fidele ou l'« Assistant plan d'affaires » (`dcl_assistant`) est monte."""
    return "/foi-et-prosperite/espace/plan-affaires"


# --- Lecture ----------------------------------------------------------------------------------------------


def get_projet(projet_id, *, lock: bool = False) -> Projet:
    from applications.services import parse_uuid

    pk = parse_uuid(projet_id)
    qs = Projet.objects.select_related("eglise", "porteur")
    if lock:
        qs = qs.select_for_update(of=("self",))
    projet = qs.filter(id=pk).first() if pk else None
    if projet is None:
        raise NotFoundError("Projet introuvable.")
    return projet


def viewer_scope(auth, projet: Projet) -> str:
    """porteur | gcl | eglise ; 404 pour tout autre appelant (anti-BOLA)."""
    from dcl.access import effective_roles, is_gcl

    if str(projet.porteur_id) == str(auth.user_id):
        return "porteur"
    if is_gcl(auth):
        return "gcl"
    if projet.eglise_id and projet.statut not in (StatutProjet.BROUILLON,) and effective_roles(auth.user_id, projet.eglise_id):
        return "eglise"
    raise NotFoundError("Projet introuvable.")


def _next_jalon(projet: Projet) -> dict | None:
    jalon = projet.jalons.filter(atteste_le__isnull=True).order_by("echeance", "code").first()
    if jalon is None:
        return None
    return {"code": jalon.code, "echeance": j(jalon.echeance), "pieces": PIECES_PAR_JALON[CodeJalon(jalon.code)]}


def summary(projet: Projet) -> dict:
    from dcl.services.collecte import amounts

    return {
        "id": j(projet.id),
        "titre": projet.titre,
        "secteur": projet.secteur,
        "statut": projet.statut,
        "eglise": eglise_resume(projet.eglise),
        "porteur": projet.porteur.full_name,
        "porteur_femme": projet.porteur_femme,
        "porteur_jeune": projet.porteur_jeune,
        "besoin_estime_usd": amount(projet.besoin_estime_usd),
        "montant_cible_usd": amount(projet.montant_cible_usd),
        "montant_reuni_publie": amounts(projet, published_only=True) if projet.statut in CHURCH_VISIBLE else None,
        "reference_collecte": projet.reference_collecte,
        "trimestre_collecte": projet.trimestre_collecte,
        "soumis_le": j(projet.soumis_le),
        "cree_le": j(projet.cree_le),
        "prochain_jalon": _next_jalon(projet),
    }


def detail(projet: Projet, scope: str) -> dict:
    from dcl.services.collecte import amounts

    data = summary(projet)
    if scope == "eglise" and projet.statut not in CHURCH_VISIBLE:
        # Avant l'envoi de la fiche, la communaute ne voit que le titre et le statut.
        return {k: data[k] for k in ("id", "titre", "statut", "eglise", "porteur", "soumis_le")}
    demande = projet.demandes.order_by("-soumise_le").first()
    data.update(
        {
            "marche_vise": projet.marche_vise,
            "description": projet.description,
            "besoin_detail": projet.besoin_detail,
            "motif_retour": projet.motif_retour,
            "business_plan_id": j(projet.business_plan_id),
            "lien_plan_affaires": plan_affaires_path(),
            "mentor": projet.mentor.full_name if projet.mentor_id else None,
            "valide_le": j(projet.valide_le),
            "envoye_eglise_le": j(projet.envoye_eglise_le),
            "finance_le": j(projet.finance_le),
            "mature_le": j(projet.mature_le),
            "demande_validation": {
                "statut": demande.statut,
                "eglise": eglise_resume(demande.eglise),
                "echeance_le": j(demande.echeance_le),
                "motif_refus": demande.motif_refus,
            }
            if demande
            else None,
            "pieces": [
                {"id": j(p.id), "document_id": j(p.document_id), "libelle": p.libelle, "ajoute_le": j(p.ajoute_le)} for p in projet.pieces.all()
            ],
            "historique": [
                {"de": h.de, "vers": h.vers, "motif": h.motif, "le": j(h.le), "par": h.par.full_name if h.par_id else "Système"}
                for h in projet.historique.select_related("par")
            ],
            "avis": [
                {
                    "decision": a.decision,
                    "viabilite": a.viabilite,
                    "marche": a.marche,
                    "conformite_loi": a.conformite_loi,
                    "absence_prete_nom": a.absence_prete_nom,
                    "commentaire": a.commentaire,
                    "le": j(a.le),
                }
                for a in projet.avis.all()
            ],
            "postes_budget": [{"libelle": p.libelle, "montant_usd": j(p.montant_usd)} for p in projet.postes_budget.all()],
            "tranches": [tranche_dict(t) for t in projet.tranches.select_related("jalon_requis")],
            "jalons": [
                {
                    "id": j(jl.id),
                    "code": jl.code,
                    "libelle": CodeJalon(jl.code).label,
                    "echeance": j(jl.echeance),
                    "atteste_le": j(jl.atteste_le),
                    "pieces_attendues": PIECES_PAR_JALON[CodeJalon(jl.code)],
                    "commentaire": jl.commentaire,
                }
                for jl in projet.jalons.all()
            ],
            "maturite": maturity_state(projet),
        }
    )
    if projet.statut in CHURCH_VISIBLE:
        data["montant_reuni_total"] = amounts(projet, published_only=False) if scope != "porteur" else None
    if scope == "gcl" and projet.business_plan_id:
        from core.errors import NotFoundError as _Missing
        from dcl_assistant import integration

        try:
            data["plan_affaires"] = integration.study_payload(projet.business_plan_id)
        except _Missing:
            data["plan_affaires"] = None
    if scope == "gcl":
        profile = FideleProfil.objects.filter(user_id=projet.porteur_id).first()
        data["porteur_fiche"] = {
            "user_id": j(projet.porteur_id),
            "email": projet.porteur.email,
            "identite_verifiee": bool(profile and profile.identite_verifiee_le),
            "sexe": profile.sexe if profile else None,
            "annee_naissance": profile.annee_naissance if profile else None,
            "ville": profile.ville if profile else None,
        }
    return data


def tranche_dict(t: Tranche) -> dict:
    return {
        "id": j(t.id),
        "rang": t.rang,
        "montant_usd": j(t.montant_usd),
        "jalon_requis": t.jalon_requis.code if t.jalon_requis_id else None,
        "beneficiaire_paiement": t.beneficiaire_paiement,
        "statut": t.statut,
        "signe_pasteur_le": j(t.signe_pasteur_le),
        "signe_tresorier_le": j(t.signe_tresorier_le),
        "versee_le": j(t.versee_le),
    }


def my_projects(user_id) -> list[dict]:
    return [summary(p) for p in Projet.objects.filter(porteur_id=user_id).select_related("eglise", "porteur")]


def church_projects(eglise: Eglise) -> dict:
    qs = Projet.objects.filter(eglise=eglise).exclude(statut=StatutProjet.BROUILLON).select_related("eglise", "porteur")
    counts = {k: 0 for k in StatutProjet.values}
    for row in qs.values("statut").annotate(n=Count("id")):
        counts[row["statut"]] = row["n"]
    return {"par_statut": counts, "projets": [detail(p, "eglise") for p in qs]}


# --- Brouillon --------------------------------------------------------------------------------------------

DRAFT_FIELDS = ("titre", "secteur", "marche_vise", "description", "besoin_detail", "besoin_estime_usd", "business_plan_id")


def _check_business_plan(plan_id, owner_id) -> None:
    """Plan d'affaires joint : finalise et appartenant au fidele (404 / 409 de `dcl_assistant.integration`)."""
    if plan_id:
        from dcl_assistant import integration

        integration.plan_for_submission(plan_id, owner_id)


def project_ref(projet: Projet) -> str:
    return f"DCL-PRJ-{projet.id}"


def create_draft(user_id, data: dict) -> dict:
    if not FideleProfil.objects.filter(user_id=user_id).exists():
        raise unprocessable("FICHE_FIDELE_REQUISE", "Inscrivez-vous d'abord au parcours « Foi et Prospérité ».")
    _check_business_plan(data.get("business_plan_id"), user_id)
    projet = Projet.objects.create(porteur_id=user_id, **{k: data[k] for k in DRAFT_FIELDS if k in data and data[k] is not None})
    change_status_initial(projet, user_id)
    return detail(projet, "porteur")


def change_status_initial(projet: Projet, user_id) -> None:
    from dcl.models import ProjetStatutHistorique

    ProjetStatutHistorique.objects.create(projet=projet, de="", vers=StatutProjet.BROUILLON, par_id=user_id, motif="Projet créé.")


def update_draft(projet: Projet, data: dict) -> dict:
    if projet.statut not in EDITABLE:
        raise ConflictError("Le projet n'est modifiable qu'en brouillon ou à retravailler.")
    if data.get("business_plan_id") and str(data["business_plan_id"]) != str(projet.business_plan_id):
        _check_business_plan(data["business_plan_id"], projet.porteur_id)
    for k in DRAFT_FIELDS:
        if k in data:
            setattr(projet, k, data[k] if data[k] is not None or k in ("besoin_estime_usd", "business_plan_id") else "")
    projet.save()
    return detail(projet, "porteur")


def add_piece(projet: Projet, document_id, libelle: str, user_id) -> dict:
    from documents.models import Document

    if projet.statut not in EDITABLE + (StatutProjet.EN_STRUCTURATION, StatutProjet.EN_ACCOMPAGNEMENT):
        raise ConflictError("Pièces non modifiables à ce stade.")
    document = Document.objects.filter(id=document_id, owner_id=user_id).first()
    if document is None:
        raise NotFoundError("Document introuvable (déposez-le d'abord).")
    piece = ProjetPiece.objects.create(projet=projet, document=document, libelle=libelle.strip())
    return {"id": j(piece.id), "document_id": j(document.id), "libelle": piece.libelle}


# --- Depot avec le code de l'Eglise ---------------------------------------------------------------------


def _assert_complete(projet: Projet) -> None:
    missing = [k for k in ("titre", "description", "marche_vise") if not (getattr(projet, k) or "").strip()]
    if projet.besoin_estime_usd is None:
        missing.append("besoin_estime_usd")
    if missing:
        raise unprocessable(
            "PROJET_INCOMPLET", "Complétez votre projet avant de le déposer : idée, marché et besoin estimé.", {"champs": missing}
        )


def _excluded(eglise: Eglise, projet: Projet) -> bool:
    secteur = (projet.secteur or "").strip().lower()
    return bool(secteur) and any(secteur == a.strip().lower() for a in eglise.activites_exclues or [])


def _apply_porteur_flags(projet: Projet, profile: FideleProfil) -> None:
    projet.porteur_femme = profile.sexe == "F"
    projet.porteur_jeune = calendar.today().year - profile.annee_naissance <= params.get("age_max_jeune")


def deposit(projet: Projet, user_id, code: str | None, confirm_change: bool) -> dict:
    if str(projet.porteur_id) != str(user_id):
        raise NotFoundError("Projet introuvable.")
    if projet.statut not in EDITABLE:
        raise ConflictError("Ce projet a déjà été déposé.")
    _assert_complete(projet)
    profile = FideleProfil.objects.filter(user_id=user_id).first()
    if profile is None or profile.identite_verifiee_le is None:
        raise unprocessable("IDENTITE_NON_VERIFIEE", "Votre identité doit être vérifiée par GCL (palier 2) avant le dépôt de votre projet.")
    declaration = fideles.active_declaration(user_id)
    if declaration is None:
        raise unprocessable("COMMUNAUTE_REQUISE", "Déclarez votre communauté avant de déposer votre projet.")
    membership = fideles.active_membership(user_id)
    if code:
        eglise = fideles.check_church_code(user_id, code)
    elif membership and membership.eglise.statut == StatutEglise.ACTIVE and membership.eglise.tradition == declaration.tradition:
        eglise = membership.eglise  # J7 : membre deja valide, aucun code a ressaisir
    else:
        raise unprocessable(
            "CODE_EGLISE_REQUIS",
            "Saisissez le code de votre Église : demandez-le à votre pasteur, votre imam ou l'Ambassadeur GCL de votre communauté.",
        )
    if declaration.eglise_id != eglise.id:
        if not confirm_change:
            raise ConflictError(
                f"Ce code désigne « {eglise.nom} », différente de votre communauté déclarée : confirmez ce changement de communauté."
            )
        with transaction.atomic():
            departements = list(declaration.departements.all())
            declaration.jusqu_au = now()
            declaration.save(update_fields=["jusqu_au"])
            declaration = DeclarationCommunaute.objects.create(
                user_id=user_id,
                tradition=declaration.tradition,
                eglise=eglise,
                membre_depuis_annee=declaration.membre_depuis_annee,
                responsabilite=declaration.responsabilite,
                responsabilite_autre=declaration.responsabilite_autre,
                profession=declaration.profession,
                consentement_donnees=True,
                consentement_le=now(),
            )
            declaration.departements.set(departements)
    if _excluded(eglise, projet):
        raise unprocessable("ACTIVITE_EXCLUE", "Cette communauté a exclu l'activité de votre projet : il ne peut pas lui être présenté.")
    already_member = FideleEglise.objects.filter(user_id=user_id, eglise=eglise, jusqu_au__isnull=True).exists()
    with transaction.atomic():
        projet = Projet.objects.select_for_update().get(id=projet.id)
        projet.eglise = eglise
        projet.motif_retour = ""
        _apply_porteur_flags(projet, profile)
        projet.save(update_fields=["eglise", "motif_retour", "porteur_femme", "porteur_jeune", "maj_le"])
        if projet.business_plan_id:
            from dcl_assistant import integration

            integration.link_to_project(projet.business_plan_id, user_id, project_ref=project_ref(projet))
        if already_member:
            _submit(projet, user_id, "Dépôt par un membre validé de la communauté.")
            return detail(projet, "porteur")
        stamp = now()
        try:
            with transaction.atomic():
                demande = DemandeAdhesion.objects.create(
                    user_id=user_id,
                    eglise=eglise,
                    declaration=declaration,
                    projet=projet,
                    code_saisi=(code or "").strip().upper(),
                    soumise_le=stamp,
                    echeance_le=stamp + datetime.timedelta(days=params.get("delai_recommandation_jours")),
                )
        except IntegrityError as exc:
            raise ConflictError("Une demande de validation est déjà en attente auprès de cette communauté.") from exc
        change_status(projet, StatutProjet.ATTENTE_COMMUNAUTE, user_id, "Dépôt avec le code de l'Église.")
    notify.notify(
        notify.church_users(eglise.id, RoleEglise.PASTEUR, RoleEglise.AMBASSADEUR),
        "DEMANDE_VALIDATION",
        "Nouvelle demande de validation",
        f"Un fidèle dépose le projet « {projet.titre} » et demande la confirmation de sa qualité de membre (délai : "
        f"{params.get('delai_recommandation_jours')} jours).",
        (notify.IN_APP, notify.SMS),
        demande=demande.id,
    )
    return detail(projet, "porteur")


def _submit(projet: Projet, actor_id, motif: str) -> None:
    change_status(projet, StatutProjet.SOUMIS, actor_id, motif)
    # Trimestre vise : la date de cloture s'apprecie au passage en SOUMIS (J13).
    projet.trimestre_collecte = calendar.trimestre_eligible(projet.eglise.tradition, calendar.today())
    projet.save(update_fields=["trimestre_collecte"])
    notify.notify(
        [projet.porteur_id],
        "PROJET_SOUMIS",
        "Projet soumis",
        f"Votre projet « {projet.titre} » entre dans la file d'étude de GCL. L'étude est gratuite.",
        (notify.IN_APP, notify.EMAIL),
    )
    notify.notify(
        notify.gcl_officers(),
        "PROJET_SOUMIS",
        "Nouveau projet à étudier",
        f"« {projet.titre} » ({projet.eglise.nom}).",
        (notify.IN_APP, notify.EMAIL),
    )


# --- Validation de la qualite de membre ---------------------------------------------------------------------


def church_requests(eglise: Eglise, statut=None) -> list[dict]:
    qs = (
        DemandeAdhesion.objects.filter(eglise=eglise)
        .select_related("user", "declaration", "projet")
        .prefetch_related("declaration__departements")
    )
    if statut:
        qs = qs.filter(statut=statut)
    stamp = now()
    out = []
    for d in qs.order_by("statut", "echeance_le"):
        remaining = (d.echeance_le - stamp).total_seconds() / 86400
        out.append(
            {
                "id": j(d.id),
                "statut": d.statut,
                "fidele": {
                    "user_id": j(d.user_id),
                    "nom": d.user.full_name,
                    "responsabilite": d.declaration.responsabilite,
                    "responsabilite_autre": d.declaration.responsabilite_autre,
                    "departements": [x.libelle for x in d.declaration.departements.all()],
                    "membre_depuis_annee": d.declaration.membre_depuis_annee,
                },
                "projet": {"id": j(d.projet_id), "titre": d.projet.titre},
                "soumise_le": j(d.soumise_le),
                "echeance_le": j(d.echeance_le),
                "jours_restants": round(remaining, 1),
                "hors_delai": remaining < 0 and d.statut in (StatutDemande.EN_ATTENTE, StatutDemande.ESCALADE),
                "decide_le": j(d.decide_le),
                "decide_role": d.decide_role,
                "motif_refus": d.motif_refus,
                "abstentions": d.abstentions,
            }
        )
    return out


def _get_request(eglise: Eglise, demande_id, lock: bool = True) -> DemandeAdhesion:
    from applications.services import parse_uuid

    pk = parse_uuid(demande_id)
    qs = DemandeAdhesion.objects.select_related("projet", "projet__eglise", "user")
    if lock:
        qs = qs.select_for_update(of=("self",))
    demande = qs.filter(id=pk, eglise=eglise).first() if pk else None
    if demande is None:
        raise NotFoundError("Demande introuvable.")
    return demande


def _decider_role(roles: set[str]) -> str:
    return RoleEglise.PASTEUR if RoleEglise.PASTEUR in roles else RoleEglise.AMBASSADEUR


def abstain(eglise: Eglise, demande_id, user_id, roles: set[str]) -> dict:
    """Conflit d'interets declare (proche) : l'auteur s'abstient ; la demande va au pasteur ou au suppleant."""
    with transaction.atomic():
        demande = _get_request(eglise, demande_id)
        if str(user_id) not in demande.abstentions:
            demande.abstentions = [*demande.abstentions, str(user_id)]
            demande.save(update_fields=["abstentions"])
        journal(eglise.id, user_id, _decider_role(roles), "ABSTENTION", demande.id)
    return {"id": j(demande.id), "abstentions": demande.abstentions}


def decide(eglise: Eglise, demande_id, user_id, roles: set[str], decision: str, motif: str) -> dict:
    role = _decider_role(roles)
    with transaction.atomic():
        demande = _get_request(eglise, demande_id)
        if str(demande.user_id) == str(user_id):
            raise ForbiddenError("Vous ne pouvez pas valider votre propre demande.")
        if str(user_id) in demande.abstentions:
            raise ForbiddenError("Vous vous êtes déclaré en conflit d'intérêts pour cette demande.")
        if demande.statut not in (StatutDemande.EN_ATTENTE, StatutDemande.ESCALADE):
            raise ConflictError("Cette demande a déjà été traitée.")
        projet = Projet.objects.select_for_update(of=("self",)).select_related("eglise").get(id=demande.projet_id)
        demande.decide_par_id, demande.decide_role, demande.decide_le = user_id, role, now()
        if decision == "REFUSER":
            if not (motif or "").strip():
                raise unprocessable("MOTIF_REQUIS", "Le motif du refus est obligatoire.")
            demande.statut, demande.motif_refus = StatutDemande.REFUSE, motif.strip()
            demande.save()
            projet.motif_retour = f"Qualité de membre non confirmée : {motif.strip()}"
            projet.save(update_fields=["motif_retour"])
            change_status(projet, StatutProjet.BROUILLON, user_id, demande.motif_refus)
            journal(eglise.id, user_id, role, "REFUS", demande.id, motif.strip())
            text = f"Votre communauté n'a pas confirmé votre qualité de membre : {motif.strip()}. Votre projet est de nouveau modifiable."
        else:
            demande.statut = StatutDemande.RECOMMANDE
            demande.save()
            FideleEglise.objects.filter(user_id=demande.user_id, jusqu_au__isnull=True).exclude(eglise=eglise).update(
                jusqu_au=now(), motif_fin="Changement de communauté"
            )
            if not FideleEglise.objects.filter(user_id=demande.user_id, eglise=eglise, jusqu_au__isnull=True).exists():
                FideleEglise.objects.create(user_id=demande.user_id, eglise=eglise, demande=demande, depuis=now())
            _submit(projet, user_id, f"Qualité de membre validée ({RoleEglise(role).label}).")
            journal(eglise.id, user_id, role, "RECOMMANDATION", demande.id)
            text = f"{eglise.nom} a confirmé que vous êtes membre de la communauté. Votre projet « {projet.titre} » est soumis à GCL."
    notify.notify([demande.user_id], "DECISION_MEMBRE", "Qualité de membre", text, (notify.IN_APP, notify.SMS))
    return {"id": j(demande.id), "statut": demande.statut, "projet_statut": projet.statut}


def recommendation_letter(eglise: Eglise, demande_id, user_id) -> bytes:
    from dcl.enums import LIBELLES
    from dcl.pdf import render

    demande = _get_request(eglise, demande_id, lock=False)
    if demande.statut != StatutDemande.RECOMMANDE:
        raise ConflictError("La lettre de recommandation suit la validation de la qualité de membre.")
    DemandeAdhesion.objects.filter(id=demande.id, lettre_generee_le__isnull=True).update(lettre_generee_le=now())
    lib = LIBELLES[Tradition(eglise.tradition)]
    signataire = demande.decide_par.full_name if demande.decide_par_id else ""
    qualite = RoleEglise(demande.decide_role).label.lower() if demande.decide_role else lib["pasteur"]
    lines = [
        "## Lettre de recommandation",
        f"Je soussigné(e), {signataire}, {qualite} de la communauté",
        f"{eglise.nom} ({eglise.denomination}, {eglise.ville}), atteste que {demande.user.full_name}",
        f"est membre de notre communauté depuis {demande.declaration.membre_depuis_annee}.",
        "",
        f"Cette attestation accompagne le dépôt du projet « {demande.projet.titre} » dans le parcours",
        f"« Foi et Prospérité », {Tradition(eglise.tradition).label}.",
        "",
        f"Fait le {demande.decide_le.astimezone(calendar.KINSHASA).strftime('%d/%m/%Y')}.",
        "",
        "Signature et cachet de la communauté :",
    ]
    return render("Lettre de recommandation", lines, subtitle=f"{eglise.nom}, {Tradition(eglise.tradition).label}")


# --- Etude, avis et envoi par GCL ---------------------------------------------------------------------------


def gcl_queue(filters: dict) -> list[dict]:
    qs = Projet.objects.exclude(statut=StatutProjet.BROUILLON).select_related("eglise", "porteur")
    for key, lookup in (
        ("statut", "statut"),
        ("eglise", "eglise_id"),
        ("secteur", "secteur__iexact"),
        ("trimestre", "trimestre_collecte"),
        ("ville", "eglise__ville__iexact"),
    ):
        if filters.get(key):
            qs = qs.filter(**{lookup: filters[key]})
    today = calendar.today()
    out = []
    for p in qs.order_by("soumis_le"):
        row = summary(p)
        alerte = False
        if p.statut == StatutProjet.SOUMIS and p.trimestre_collecte and p.eglise_id:
            annee, t = calendar.parse_trimestre(p.trimestre_collecte)
            alerte = calendar.levee_fonds(annee, t, p.eglise.tradition) - today <= datetime.timedelta(days=10)
        row["alerte_j10"] = alerte
        out.append(row)
    return out


def gcl_transition(projet: Projet, vers: str, motif: str, actor_id) -> dict:
    allowed = TRANSITIONS.get(projet.statut, set())
    if vers not in allowed:
        raise ConflictError(f"Transition interdite : {projet.statut} → {vers}.")
    if vers == StatutProjet.MATURE:
        missing = [c["libelle"] for c in maturity_state(projet) if not c["remplie"]]
        if missing:
            raise ConflictError("Conditions de maturité non remplies : " + " ; ".join(missing))
    if vers == StatutProjet.ABANDONNE and not (motif or "").strip():
        raise ValidationError("Motif obligatoire pour un abandon.")
    with transaction.atomic():
        change_status(projet, vers, actor_id, motif)
        if vers == StatutProjet.FINANCE:
            Tranche.objects.filter(projet=projet, rang=1, statut=StatutTranche.PREVUE).update(statut=StatutTranche.DEBLOCABLE)
        if vers == StatutProjet.ENVOYE_EGLISE:  # represente au trimestre suivant
            projet.trimestre_collecte = calendar.trimestre_eligible(projet.eglise.tradition, calendar.today())
            projet.save(update_fields=["trimestre_collecte"])
    return detail(projet, "gcl")


def give_opinion(projet: Projet, data: dict, actor_id) -> dict:
    if projet.statut not in (StatutProjet.SOUMIS, StatutProjet.EN_ETUDE, StatutProjet.EN_STRUCTURATION):
        raise ConflictError("Un avis ne se rend que sur un projet soumis, en étude ou en structuration.")
    decision = data["decision"]
    if decision == DecisionAvis.VALIDE:
        if not data["absence_prete_nom"]:
            raise unprocessable("PRETE_NOM", "Un projet ne peut pas être validé sans constat d'absence de prête-nom.")
        if not data.get("montant_cible_usd"):
            raise unprocessable("MONTANT_CIBLE_REQUIS", "Fixez le montant cible du projet.")
        tranches = data.get("tranches") or []
        if not tranches:
            raise unprocessable("TRANCHES_REQUISES", "Le plan de financement validé contient au moins une tranche.")
        ranks = sorted(t["rang"] for t in tranches)
        if ranks != list(range(1, len(ranks) + 1)):
            raise ValidationError("Les tranches sont numérotées 1, 2, 3...")
        if any(t["rang"] == 1 and t.get("jalon_requis") for t in tranches) or any(t["rang"] > 1 and not t.get("jalon_requis") for t in tranches):
            raise ValidationError("La première tranche n'a pas de jalon ; chaque tranche suivante est liée à un jalon.")
    elif not (data.get("commentaire") or "").strip():
        raise unprocessable("MOTIF_REQUIS", "Le retour écrit motivé est obligatoire.")
    with transaction.atomic():
        projet = Projet.objects.select_for_update(of=("self",)).select_related("eglise", "porteur").get(id=projet.id)
        ProjetAvisGcl.objects.create(
            projet=projet,
            viabilite=data.get("viabilite") or "",
            marche=data.get("marche") or "",
            conformite_loi=data.get("conformite_loi") or "",
            absence_prete_nom=data["absence_prete_nom"],
            decision=decision,
            commentaire=data.get("commentaire") or "",
            redige_par_id=actor_id,
        )
        if projet.statut == StatutProjet.SOUMIS:
            change_status(projet, StatutProjet.EN_ETUDE, actor_id, "Étude par GCL.")
        if decision == DecisionAvis.VALIDE:
            projet.montant_cible_usd = D(str(data["montant_cible_usd"]))
            projet.motif_retour = ""
            projet.save(update_fields=["montant_cible_usd", "motif_retour"])
            projet.postes_budget.all().delete()
            for p in data.get("postes_budget") or []:
                ProjetPosteBudget.objects.create(projet=projet, libelle=p["libelle"], montant_usd=D(str(p["montant_usd"])))
            projet.tranches.filter(statut=StatutTranche.PREVUE).delete()
            jalons = {}
            for code in CodeJalon.values:
                jalons[code], _ = Jalon.objects.get_or_create(projet=projet, code=code)
            for t in sorted(data["tranches"], key=lambda x: x["rang"]):
                Tranche.objects.create(
                    projet=projet,
                    rang=t["rang"],
                    montant_usd=D(str(t["montant_usd"])),
                    jalon_requis=jalons[t["jalon_requis"]] if t.get("jalon_requis") else None,
                    beneficiaire_paiement=t.get("beneficiaire_paiement") or "Porteur du projet",
                )
            change_status(projet, StatutProjet.VALIDE, actor_id, data.get("commentaire") or "Avis favorable de GCL.")
            text = f"GCL a validé votre projet « {projet.titre} ». Sa fiche sera transmise à votre communauté pour la levée de fonds."
        else:
            projet.motif_retour = data["commentaire"].strip()
            projet.save(update_fields=["motif_retour"])
            change_status(projet, StatutProjet.A_RETRAVAILLER, actor_id, projet.motif_retour)
            if projet.business_plan_id:
                from dcl_assistant import integration

                integration.request_rework(projet.business_plan_id, {"fiche": projet.motif_retour[:3000]}, actor_id)
            text = f"GCL vous demande de retravailler votre projet « {projet.titre} » : {projet.motif_retour}"
    notify.notify([projet.porteur_id], "AVIS_GCL", "Avis de GCL sur votre projet", text, (notify.IN_APP, notify.EMAIL, notify.SMS))
    return detail(projet, "gcl")


def _collect_reference(projet: Projet, trimestre: str) -> str:
    eglise = projet.eglise
    ville = (ascii_upper(eglise.ville) or "XXX")[:3]
    initials = "".join(ascii_upper(w)[:1] for w in eglise.nom.split() if ascii_upper(w))[:3] or "EGL"
    n = Projet.objects.filter(eglise=eglise, trimestre_collecte=trimestre, reference_collecte__isnull=False).count() + 1
    while True:
        ref = f"DCL-{ville}-{initials}-{trimestre}-{n:03d}"
        if not Projet.objects.filter(reference_collecte=ref).exists():
            return ref
        n += 1


def send_to_church(projet: Projet, actor_id) -> dict:
    if projet.statut != StatutProjet.VALIDE:
        raise ConflictError("Seul un projet validé par GCL peut être envoyé à la communauté.")
    eglise = projet.eglise
    if eglise is None or eglise.statut != StatutEglise.ACTIVE:
        raise ConflictError("La communauté n'est pas active : elle ne reçoit pas de fiches-projets.")
    if _excluded(eglise, projet):
        raise ConflictError("Cette communauté a exclu l'activité du projet.")
    with transaction.atomic():
        projet = Projet.objects.select_for_update(of=("self",)).select_related("eglise").get(id=projet.id)
        # B4 / J13 : cloture appreciee au passage en SOUMIS et a l'envoi ; apres la cloture, trimestre suivant.
        submitted = projet.soumis_le.astimezone(calendar.KINSHASA).date() if projet.soumis_le else calendar.today()
        trimestre = calendar.trimestre_eligible(eglise.tradition, max(submitted, calendar.today()))
        projet.trimestre_collecte = trimestre
        projet.reference_collecte = projet.reference_collecte or _collect_reference(projet, trimestre)
        projet.save(update_fields=["trimestre_collecte", "reference_collecte"])
        change_status(projet, StatutProjet.ENVOYE_EGLISE, actor_id, f"Fiche-projet envoyée pour la levée de fonds {trimestre}.")
    notify.notify(
        notify.church_users(eglise.id, RoleEglise.PASTEUR, RoleEglise.REFERENT, RoleEglise.TRESORIER, RoleEglise.AMBASSADEUR),
        "FICHE_ENVOYEE",
        "Fiche-projet à présenter",
        f"La fiche du projet « {projet.titre} » (référence {projet.reference_collecte}) est à présenter à la levée de fonds {trimestre}.",
        (notify.IN_APP, notify.EMAIL),
    )
    return detail(projet, "gcl")


def fiche_pdf(projet: Projet) -> bytes:
    from dcl.pdf import render
    from dcl.services.collecte import GCL_NE_RECOIT_PAS

    if projet.statut not in FICHE_STATUTS:
        raise ConflictError("La fiche-projet est générée à la validation du projet.")
    eglise = projet.eglise
    lines = [
        f"## {projet.titre}",
        f"Porteur : {projet.porteur.full_name}",
        f"Communauté : {eglise.nom}, {Tradition(eglise.tradition).label} ({eglise.ville})",
        f"Secteur : {projet.secteur or '-'}",
        f"Montant cible : {j(projet.montant_cible_usd)} USD",
        f"Référence de collecte : {projet.reference_collecte or 'attribuée à l’envoi'}",
        f"Levée de fonds : {projet.trimestre_collecte or '-'}",
        "## Le projet",
        projet.description,
        "## Marché visé",
        projet.marche_vise,
        "## Tranches et jalons",
        *[
            f"Tranche {t.rang} : {j(t.montant_usd)} USD, {('après jalon ' + t.jalon_requis.code) if t.jalon_requis_id else 'au financement'}"
            for t in projet.tranches.select_related("jalon_requis")
        ],
        "",
        GCL_NE_RECOIT_PAS,
    ]
    url = f"{settings.APP_URL}/foi-et-prosperite/projets/{projet.id}"
    return render(
        "Fiche-projet « Foi et Prospérité »",
        lines,
        subtitle="Projet étudié, structuré et validé gratuitement par GCL",
        qr_url=url,
        qr_label="Vérifier et suivre le projet",
    )


# --- Messagerie ---------------------------------------------------------------------------------------------


def messages(projet: Projet) -> list[dict]:
    return [
        {"id": j(m.id), "auteur": m.auteur.full_name, "de_gcl": m.de_gcl, "corps": m.corps, "le": j(m.le)}
        for m in projet.messages.select_related("auteur")
    ]


def post_message(projet: Projet, user_id, corps: str, de_gcl: bool) -> list[dict]:
    ProjetMessage.objects.create(projet=projet, auteur_id=user_id, corps=corps.strip(), de_gcl=de_gcl)
    target = [projet.porteur_id] if de_gcl else notify.gcl_officers()
    notify.notify(target, "MESSAGE_PROJET", "Nouveau message sur un projet", f"« {projet.titre} » : {corps.strip()[:200]}")
    return messages(projet)


# --- Accompagnement : jalons, tranches, maturite, emplois -------------------------------------------------


def attest_milestone(jalon_id, data: dict, actor_id) -> dict:
    from documents.models import OfficialDocument, OfficialDocumentKind
    from documents.official import STATUS_VALID, status_of

    with transaction.atomic():
        jalon = Jalon.objects.select_for_update(of=("self",)).select_related("projet").filter(id=jalon_id).first()
        if jalon is None:
            raise NotFoundError("Jalon introuvable.")
        projet = jalon.projet
        if projet.statut != StatutProjet.EN_ACCOMPAGNEMENT:
            raise ConflictError("Les jalons s'attestent pendant l'accompagnement (après la première tranche).")
        if jalon.atteste_le:
            raise ConflictError("Jalon déjà attesté.")
        if jalon.code == CodeJalon.M12:
            # F4 : Attestation GCL valide (delivree apres un diagnostic IVP-MPME de classe A ou B) du porteur.
            att = OfficialDocument.objects.filter(
                id=data.get("attestation_gcl_id"), kind=OfficialDocumentKind.ATTESTATION_GCL, holder_id=projet.porteur_id
            ).first()
            if att is None or status_of(att) != STATUS_VALID:
                raise unprocessable(
                    "ATTESTATION_GCL_REQUISE", "Le jalon M12 exige une Attestation GCL valide du porteur (classe A ou B au diagnostic IVP-MPME)."
                )
            jalon.attestation_gcl = att
        if data.get("piece_id"):
            from documents.models import Document

            jalon.piece = Document.objects.filter(id=data["piece_id"]).first()
        jalon.atteste_le, jalon.atteste_par_id = now(), actor_id
        jalon.commentaire = data.get("commentaire") or ""
        jalon.save()
        unlocked = list(Tranche.objects.filter(jalon_requis=jalon, statut=StatutTranche.PREVUE))
        Tranche.objects.filter(id__in=[t.id for t in unlocked]).update(statut=StatutTranche.DEBLOCABLE)
        write_audit_log(user_id=actor_id, action="dcl.jalon_atteste", resource_type="DclJalon", resource_id=jalon.id, after={"code": jalon.code})
    if unlocked:
        notify.notify(
            notify.church_users(projet.eglise_id, RoleEglise.PASTEUR, RoleEglise.TRESORIER),
            "TRANCHE_DEBLOCABLE",
            "Tranche déblocable",
            f"Le jalon {jalon.code} du projet « {projet.titre} » est attesté par GCL : la tranche liée peut être signée.",
            (notify.IN_APP, notify.EMAIL),
        )
    return {"id": j(jalon.id), "code": jalon.code, "atteste_le": j(jalon.atteste_le), "tranches_deblocables": [t.rang for t in unlocked]}


def _get_tranche(tranche_id, auth) -> tuple[Tranche, set[str]]:
    from dcl.access import effective_roles

    tranche = Tranche.objects.select_related("projet", "projet__eglise").filter(id=tranche_id).first()
    roles = effective_roles(auth.user_id, tranche.projet.eglise_id) if tranche and tranche.projet.eglise_id else set()
    if tranche is None or not roles:
        raise NotFoundError("Tranche introuvable.")
    return tranche, roles


def sign_tranche(tranche_id, auth) -> dict:
    tranche, roles = _get_tranche(tranche_id, auth)
    usable = roles & {RoleEglise.PASTEUR, RoleEglise.TRESORIER}
    if not usable:
        raise ForbiddenError("Seuls le pasteur et le trésorier signent une tranche.")
    with transaction.atomic():
        tranche = Tranche.objects.select_for_update().get(id=tranche.id)
        if tranche.statut != StatutTranche.DEBLOCABLE:
            raise ConflictError("Tranche non déblocable : le jalon requis n'est pas encore attesté par GCL.")
        signed = []
        if RoleEglise.PASTEUR in usable and tranche.signe_pasteur_le is None and str(tranche.signe_tresorier_par_id) != str(auth.user_id):
            tranche.signe_pasteur_le, tranche.signe_pasteur_par_id = now(), auth.user_id
            signed.append("pasteur")
        elif RoleEglise.TRESORIER in usable and tranche.signe_tresorier_le is None and str(tranche.signe_pasteur_par_id) != str(auth.user_id):
            tranche.signe_tresorier_le, tranche.signe_tresorier_par_id = now(), auth.user_id
            signed.append("tresorier")
        if not signed:
            raise ConflictError("Signature déjà enregistrée : la seconde signature revient à une autre personne.")
        tranche.save()
        write_audit_log(
            user_id=auth.user_id, action="dcl.tranche_signee", resource_type="DclTranche", resource_id=tranche.id, after={"par": signed[0]}
        )
    return tranche_dict(tranche)


def pay_tranche(tranche_id, auth) -> dict:
    tranche, roles = _get_tranche(tranche_id, auth)
    if not roles & {RoleEglise.PASTEUR, RoleEglise.TRESORIER}:
        raise ForbiddenError("Seuls le pasteur et le trésorier enregistrent le versement d'une tranche.")
    with transaction.atomic():
        tranche = Tranche.objects.select_for_update(of=("self",)).select_related("projet").get(id=tranche.id)
        projet = Projet.objects.select_for_update().get(id=tranche.projet_id)
        if tranche.statut != StatutTranche.DEBLOCABLE:
            raise ConflictError("Tranche non déblocable.")
        if not (tranche.signe_pasteur_le and tranche.signe_tresorier_le):
            raise ConflictError("Double signature manquante (pasteur et trésorier).")
        allowed = {StatutProjet.FINANCE, StatutProjet.EN_ACCOMPAGNEMENT} if tranche.rang == 1 else {StatutProjet.EN_ACCOMPAGNEMENT}
        if projet.statut not in allowed:
            raise ConflictError("Aucune tranche n'est versée hors accompagnement (sauf la première, au financement).")
        tranche.statut, tranche.versee_le, tranche.versee_par_id = StatutTranche.VERSEE, now(), auth.user_id
        tranche.save()
        if tranche.rang == 1 and projet.statut == StatutProjet.FINANCE:
            start = calendar.today()
            projet.premiere_tranche_le = now()
            projet.save(update_fields=["premiere_tranche_le"])
            for jalon in projet.jalons.all():
                jalon.echeance = add_months(start, JALON_MOIS[CodeJalon(jalon.code)])
                jalon.save(update_fields=["echeance"])
            change_status(projet, StatutProjet.EN_ACCOMPAGNEMENT, auth.user_id, "Première tranche versée : accompagnement de 24 mois.")
        write_audit_log(user_id=auth.user_id, action="dcl.tranche_versee", resource_type="DclTranche", resource_id=tranche.id)
    return tranche_dict(tranche)


def maturity_state(projet: Projet) -> list[dict]:
    checks = {m.condition: m for m in projet.maturite.all()}
    return [
        {
            "code": c["code"],
            "libelle": c["libelle"],
            "remplie": bool(checks.get(c["code"]) and checks[c["code"]].remplie),
            "commentaire": checks[c["code"]].commentaire if c["code"] in checks else "",
        }
        for c in params.get("conditions_maturite")
    ]


def set_maturity(projet: Projet, conditions: list[dict], actor_id) -> list[dict]:
    known = {c["code"] for c in params.get("conditions_maturite")}
    for c in conditions:
        if c["code"] not in known:
            raise ValidationError(f"Condition inconnue : {c['code']}.")
        ProjetMaturite.objects.update_or_create(
            projet=projet,
            condition=c["code"],
            defaults={"remplie": c["remplie"], "commentaire": c.get("commentaire") or "", "verifie_par_id": actor_id},
        )
    return maturity_state(projet)


def set_mentor(projet: Projet, email: str | None) -> dict:
    from accounts.models import User

    if email:
        mentor = User.objects.filter(email=email.strip().lower()).first()
        if mentor is None:
            raise unprocessable("COMPTE_INCONNU", "Aucun compte avec cette adresse.")
        projet.mentor = mentor
    else:
        projet.mentor = None
    projet.save(update_fields=["mentor"])
    return {"mentor": projet.mentor.full_name if projet.mentor_id else None}


def declare_jobs(projet: Projet, periode: datetime.date, emplois: int) -> dict:
    from dcl.models import EmploiDeclare

    first = datetime.date(periode.year, 3 * ((periode.month - 1) // 3) + 1, 1)
    EmploiDeclare.objects.update_or_create(projet=projet, periode=first, defaults={"emplois": emplois})
    return {"periode": j(first), "emplois": emplois}


def accompaniment_board() -> list[dict]:
    today = calendar.today()
    out = []
    for p in Projet.objects.filter(statut__in=(StatutProjet.FINANCE, StatutProjet.EN_ACCOMPAGNEMENT)).select_related(
        "eglise", "porteur", "mentor"
    ):
        nxt = p.jalons.filter(atteste_le__isnull=True, echeance__isnull=False).order_by("echeance").first()
        out.append(
            {
                **summary(p),
                "mentor": p.mentor.full_name if p.mentor_id else None,
                "jalon": nxt.code if nxt else None,
                "jalon_id": j(nxt.id) if nxt else None,
                "echeance": j(nxt.echeance) if nxt else None,
                "retard_jours": (today - nxt.echeance).days if nxt and nxt.echeance < today else 0,
            }
        )
    return out
