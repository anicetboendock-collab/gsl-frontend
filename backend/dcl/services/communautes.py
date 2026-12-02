"""
Communautes de foi partenaires : ouverture du compte « Foi et Prospérité », verification et activation par
l'Incubateur, code de l'Eglise, roles du compte, Ambassadeur GCL, retraits de membres (specification §2, §2 bis).
"""

import json
import re
import secrets
import unicodedata

from django.db import IntegrityError, transaction
from django.db.models import Count, Max, Q

from accounts.models import User, UserRoleAssignment
from core.audit import write_audit_log
from core.errors import ConflictError, ForbiddenError, NotFoundError, ValidationError
from dcl import notify, params
from dcl.enums import CODE_SOUS_ENTREE, RangAmbassadeur, Responsabilite, RoleEglise, StatutEglise, StatutProjet, StatutRetrait, Tradition
from dcl.models import (
    DeclarationCommunaute,
    DemandeRetrait,
    Eglise,
    EgliseRole,
    FideleEglise,
    FideleProfil,
    JournalEglise,
    Projet,
)
from dcl.services.common import dec, eglise_resume, enc, j, journal, labels, now, unprocessable

CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
PROJETS_EN_COURS = set(StatutProjet.values) - {StatutProjet.BROUILLON, StatutProjet.ABANDONNE, StatutProjet.MATURE}


def ascii_upper(text: str) -> str:
    return re.sub(r"[^A-Z]", "", unicodedata.normalize("NFKD", text or "").encode("ascii", "ignore").decode().upper())


def ensure_global_role(user_id, role: str) -> None:
    UserRoleAssignment.objects.get_or_create(user_id=user_id, role=role, guichet=None)


# --- Ouverture du compte ---------------------------------------------------------------------------------


def create_eglise(data: dict, pasteur_id) -> dict:
    contacts = {k: data.get(k) for k in ("referent", "tresorier", "compteur_externe", "pasteur_responsable") if data.get(k)}
    with transaction.atomic():
        eglise = Eglise.objects.create(
            tradition=data["tradition"],
            nom=data["nom"].strip(),
            denomination=data["denomination"].strip(),
            activites_exclues=[a.strip() for a in data.get("activites_exclues") or [] if a.strip()],
            ville=data["ville"].strip(),
            commune=(data.get("commune") or "").strip(),
            adresse=(data.get("adresse") or "").strip(),
            telephone=(data.get("telephone") or "").strip(),
            courriel=(data.get("courriel") or "").strip(),
            fuseau_horaire=data.get("fuseau_horaire") or "Africa/Kinshasa",
            fonds_banque_chiffre=enc((data.get("fonds_banque") or "").strip()),
            fonds_mobile_ref=(data.get("fonds_mobile_ref") or "").strip(),
            contacts_chiffres=enc(json.dumps(contacts, ensure_ascii=False)) if contacts else "",
            cree_par_id=pasteur_id,
        )
        EgliseRole.objects.create(eglise=eglise, user_id=pasteur_id, role=RoleEglise.PASTEUR)
        ensure_global_role(pasteur_id, "DCL_COMMUNITY")
        write_audit_log(
            user_id=pasteur_id,
            action="dcl.eglise_create",
            resource_type="DclEglise",
            resource_id=eglise.id,
            after={"tradition": eglise.tradition},
        )
    notify.notify(
        notify.gcl_officers(),
        "EGLISE_A_VERIFIER",
        "Nouvelle communauté à vérifier",
        f"{eglise.nom} ({Tradition(eglise.tradition).label}, {eglise.ville}) demande l'ouverture d'un compte « Foi et Prospérité ».",
    )
    return eglise_detail(eglise, {RoleEglise.PASTEUR})


def public_list(tradition=None, ville=None, q=None) -> list[dict]:
    qs = Eglise.objects.filter(statut=StatutEglise.ACTIVE)
    if tradition:
        qs = qs.filter(tradition=tradition)
    if ville:
        qs = qs.filter(ville__iexact=ville.strip())
    if q:
        qs = qs.filter(Q(nom__icontains=q.strip()) | Q(ville__icontains=q.strip()) | Q(denomination__icontains=q.strip()))
    return [eglise_resume(e) for e in qs[:300]]


def _roles_payload(eglise: Eglise) -> list[dict]:
    rows = EgliseRole.objects.filter(eglise=eglise, revoque_le__isnull=True).select_related("user").order_by("role", "rang")
    return [
        {
            "id": j(r.id),
            "user_id": j(r.user_id),
            "nom": r.user.full_name,
            "email": r.user.email,
            "role": r.role,
            "rang": r.rang,
            "charte_acceptee": r.charte_acceptee_le is not None,
            "depuis": j(r.depuis),
        }
        for r in rows
    ]


def eglise_detail(eglise: Eglise, roles: set[str], *, gcl: bool = False) -> dict:
    sees_code = gcl or bool(roles & {RoleEglise.PASTEUR, RoleEglise.AMBASSADEUR, RoleEglise.REFERENT})
    data = {
        **eglise_resume(eglise),
        "libelles": labels(eglise.tradition),
        "activites_exclues": eglise.activites_exclues,
        "adresse": eglise.adresse,
        "telephone": eglise.telephone,
        "courriel": eglise.courriel,
        "fuseau_horaire": eglise.fuseau_horaire,
        "fonds_mobile_ref": eglise.fonds_mobile_ref,
        "code_eglise": eglise.code_eglise if sees_code else None,
        "code_eglise_maj_le": j(eglise.code_eglise_maj_le) if sees_code else None,
        "active_le": j(eglise.active_le),
        "motif_statut": eglise.motif_statut,
        "mes_roles": sorted(roles),
        "roles": _roles_payload(eglise),
    }
    if gcl or RoleEglise.PASTEUR in roles or RoleEglise.TRESORIER in roles:
        data["fonds_banque"] = dec(eglise.fonds_banque_chiffre)
    if gcl:
        data["contacts_declares"] = json.loads(dec(eglise.contacts_chiffres) or "{}")
        data["cree_le"] = j(eglise.cree_le)
    return data


def my_communities(user_id) -> list[dict]:
    rows = EgliseRole.objects.filter(user_id=user_id, revoque_le__isnull=True).select_related("eglise")
    by_church: dict = {}
    for r in rows:
        entry = by_church.setdefault(r.eglise_id, {**eglise_resume(r.eglise), "libelles": labels(r.eglise.tradition), "roles": []})
        entry["roles"].append(r.role)
        if r.role == RoleEglise.AMBASSADEUR:
            entry["charte_acceptee"] = r.charte_acceptee_le is not None
    return list(by_church.values())


# --- Back-office : verification et activation ------------------------------------------------------------


def _next_code(eglise: Eglise) -> str:
    return f"FP-{CODE_SOUS_ENTREE[Tradition(eglise.tradition)]}-{(ascii_upper(eglise.ville) or 'XXX')[:3]}-{eglise.numero:04d}"


def set_status(eglise_id, statut: str, motif: str, actor_id) -> dict:
    with transaction.atomic():
        eglise = Eglise.objects.select_for_update().filter(id=eglise_id).first()
        if eglise is None:
            raise NotFoundError("Communauté introuvable.")
        before = eglise.statut
        if statut in (StatutEglise.SUSPENDUE, StatutEglise.RETIREE) and not (motif or "").strip():
            raise ValidationError("Motif obligatoire pour une suspension ou un retrait.")
        if before == StatutEglise.RETIREE:
            raise ConflictError("Une communauté retirée ne peut plus changer de statut.")
        eglise.statut = statut
        eglise.motif_statut = (motif or "").strip()
        eglise.statut_maj_le = now()
        fields = ["statut", "motif_statut", "statut_maj_le"]
        if statut == StatutEglise.ACTIVE and not eglise.code_eglise:
            eglise.numero = (Eglise.objects.aggregate(m=Max("numero"))["m"] or 0) + 1
            eglise.code_eglise = _next_code(eglise)
            eglise.code_eglise_maj_le = now()
            eglise.active_le, eglise.active_par_id = now(), actor_id
            fields += ["numero", "code_eglise", "code_eglise_maj_le", "active_le", "active_par"]
        eglise.save(update_fields=fields)
        write_audit_log(
            user_id=actor_id,
            action="dcl.eglise_statut",
            resource_type="DclEglise",
            resource_id=eglise.id,
            before={"statut": before},
            after={"statut": statut},
        )
    pasteurs = notify.church_users(eglise.id, RoleEglise.PASTEUR)
    if statut == StatutEglise.ACTIVE and before != StatutEglise.ACTIVE:
        notify.notify(
            pasteurs,
            "EGLISE_ACTIVEE",
            "Votre communauté est activée",
            f"{eglise.nom} est désormais partenaire « Foi et Prospérité ». Le code de votre communauté est visible dans votre tableau "
            "de bord : remettez-le aux fidèles qui veulent déposer un projet.",
            (notify.IN_APP, notify.EMAIL, notify.SMS),
        )
    elif statut != before:
        notify.notify(
            pasteurs,
            "EGLISE_STATUT",
            "Statut de votre communauté",
            f"{eglise.nom} : {StatutEglise(statut).label}. {motif}",
            (notify.IN_APP, notify.EMAIL),
        )
    return eglise_detail(eglise, set(), gcl=True)


def gcl_list(statut=None, tradition=None, q=None) -> list[dict]:
    qs = Eglise.objects.annotate(
        n_membres=Count("membres", filter=Q(membres__jusqu_au__isnull=True), distinct=True),
        n_declares=Count("declarations", filter=Q(declarations__jusqu_au__isnull=True), distinct=True),
    )
    if statut:
        qs = qs.filter(statut=statut)
    if tradition:
        qs = qs.filter(tradition=tradition)
    if q:
        qs = qs.filter(Q(nom__icontains=q) | Q(ville__icontains=q))
    return [
        {
            **eglise_resume(e),
            "code_eglise": e.code_eglise,
            "cree_le": j(e.cree_le),
            "membres_valides": e.n_membres,
            "inscrits_declares": e.n_declares,
        }
        for e in qs.order_by("statut", "nom")
    ]


# --- Code de l'Eglise ------------------------------------------------------------------------------------


def renew_code(eglise: Eglise, actor_id, role: str) -> dict:
    """Nouveau code ; les membres valides et les demandes en attente ne sont pas touches (ils visent l'Eglise)."""
    if eglise.statut != StatutEglise.ACTIVE or not eglise.numero:
        raise ConflictError("Le code n'existe qu'une fois la communauté activée.")
    suffix = "".join(secrets.choice(CODE_ALPHABET) for _ in range(4))
    eglise.code_eglise = f"{_next_code(eglise)}-{suffix}"
    eglise.code_eglise_maj_le = now()
    eglise.save(update_fields=["code_eglise", "code_eglise_maj_le"])
    journal(eglise.id, actor_id, role, "CODE_RENOUVELE")
    return {"code_eglise": eglise.code_eglise, "code_eglise_maj_le": j(eglise.code_eglise_maj_le)}


# --- Roles du compte Eglise ------------------------------------------------------------------------------

ASSIGNABLE = (RoleEglise.PASTEUR, RoleEglise.REFERENT, RoleEglise.TRESORIER, RoleEglise.COMPTEUR_EXTERNE)


def set_roles(eglise: Eglise, entries: list[dict], actor_id) -> dict:
    """Remplace les roles PASTEUR, REFERENT, TRESORIER et COMPTEUR_EXTERNE (les Ambassadeurs ont leur route)."""
    emails = {e["email"].strip().lower() for e in entries}
    users = {u.email.lower(): u for u in User.objects.filter(email__in=emails)}
    unknown = sorted(emails - set(users))
    if unknown:
        raise unprocessable("COMPTE_INCONNU", "Ces adresses n'ont pas de compte sur la plateforme : " + ", ".join(unknown), {"emails": unknown})
    wanted = {(users[e["email"].strip().lower()].id, e["role"]) for e in entries}
    if not any(role == RoleEglise.PASTEUR for _, role in wanted):
        raise unprocessable("PASTEUR_REQUIS", "Le compte doit garder au moins un responsable religieux.")
    externes = {uid for uid, role in wanted if role == RoleEglise.COMPTEUR_EXTERNE}
    for uid in externes:
        # Exterieur a l'Eglise et a GCL : ni membre valide, ni autre role, ni compte de l'equipe GCL.
        if (
            any(u == uid and r != RoleEglise.COMPTEUR_EXTERNE for u, r in wanted)
            or FideleEglise.objects.filter(user_id=uid, eglise=eglise, jusqu_au__isnull=True).exists()
            or EgliseRole.objects.filter(eglise=eglise, user_id=uid, role=RoleEglise.AMBASSADEUR, revoque_le__isnull=True).exists()
        ):
            raise unprocessable(
                "COMPTEUR_NON_EXTERIEUR", "Le membre extérieur du comité de comptage ne peut être ni membre ni responsable de la communauté."
            )
        if UserRoleAssignment.objects.filter(user_id=uid, role__in=["DCL_OFFICER", "ADMIN"]).exists():
            raise unprocessable("COMPTEUR_NON_EXTERIEUR", "Le membre extérieur du comité de comptage doit être extérieur à GCL.")
    stamp = now()
    with transaction.atomic():
        current = EgliseRole.objects.select_for_update().filter(eglise=eglise, role__in=ASSIGNABLE, revoque_le__isnull=True)
        for row in current:
            if (row.user_id, row.role) not in wanted:
                row.revoque_le = stamp
                row.save(update_fields=["revoque_le"])
                journal(eglise.id, actor_id, RoleEglise.PASTEUR, "ROLE_REVOQUE", row.user_id, row.role)
        existing = {(r.user_id, r.role) for r in current if r.revoque_le is None}
        for uid, role in wanted - existing:
            EgliseRole.objects.create(eglise=eglise, user_id=uid, role=role, designe_par_id=actor_id)
            ensure_global_role(uid, "DCL_COMMUNITY")
            journal(eglise.id, actor_id, RoleEglise.PASTEUR, "ROLE_ATTRIBUE", uid, role)
    return {"roles": _roles_payload(eglise)}


def _assert_designable(eglise: Eglise, user_id) -> None:
    if not FideleEglise.objects.filter(user_id=user_id, eglise=eglise, jusqu_au__isnull=True).exists():
        raise unprocessable("AMBASSADEUR_NON_MEMBRE", "L'Ambassadeur GCL doit être membre validé de la communauté.")
    if not FideleProfil.objects.filter(user_id=user_id, identite_verifiee_le__isnull=False).exists():
        raise unprocessable("AMBASSADEUR_NON_VERIFIE", "L'identité de l'Ambassadeur GCL doit avoir été vérifiée par GCL (palier 2).")
    if EgliseRole.objects.filter(eglise=eglise, user_id=user_id, role=RoleEglise.COMPTEUR_EXTERNE, revoque_le__isnull=True).exists():
        raise unprocessable("AMBASSADEUR_INCOMPATIBLE", "Le membre extérieur du comité de comptage ne peut pas être Ambassadeur GCL.")


def set_ambassadors(eglise: Eglise, titulaire_id, suppleant_id, actor_id) -> dict:
    """Seul le pasteur designe ou revoque (titulaire et suppleant ; `ambassadeurs_max`)."""
    wanted = {RangAmbassadeur.TITULAIRE: titulaire_id, RangAmbassadeur.SUPPLEANT: suppleant_id}
    chosen = [u for u in wanted.values() if u]
    if len(set(map(str, chosen))) != len(chosen):
        raise unprocessable("AMBASSADEUR_DOUBLON", "Le titulaire et le suppléant doivent être deux personnes différentes.")
    if len(chosen) > params.get("ambassadeurs_max"):
        raise unprocessable("AMBASSADEURS_MAX", f"Au plus {params.get('ambassadeurs_max')} Ambassadeurs GCL.")
    for uid in chosen:
        _assert_designable(eglise, uid)
    stamp = now()
    notified = []
    with transaction.atomic():
        for rang, uid in wanted.items():
            current = (
                EgliseRole.objects.select_for_update()
                .filter(eglise=eglise, role=RoleEglise.AMBASSADEUR, rang=rang, revoque_le__isnull=True)
                .first()
            )
            if current and (not uid or str(current.user_id) != str(uid)):
                current.revoque_le = stamp
                current.save(update_fields=["revoque_le"])
                journal(eglise.id, actor_id, RoleEglise.PASTEUR, "AMBASSADEUR_REVOQUE", current.user_id, rang)
                notified.append((current.user_id, "révoqué"))
            if uid and (not current or str(current.user_id) != str(uid)):
                # Un meme membre ne peut pas occuper les deux rangs : son autre rang est revoque.
                EgliseRole.objects.filter(eglise=eglise, role=RoleEglise.AMBASSADEUR, user_id=uid, revoque_le__isnull=True).update(
                    revoque_le=stamp
                )
                try:
                    with transaction.atomic():
                        EgliseRole.objects.create(eglise=eglise, user_id=uid, role=RoleEglise.AMBASSADEUR, rang=rang, designe_par_id=actor_id)
                except IntegrityError as exc:
                    raise ConflictError("Désignation concurrente : réessayez.") from exc
                ensure_global_role(uid, "DCL_COMMUNITY")
                journal(eglise.id, actor_id, RoleEglise.PASTEUR, "AMBASSADEUR_DESIGNE", uid, rang)
                notified.append((uid, "désigné"))
    for uid, verb in notified:
        notify.notify(
            [uid, actor_id],
            "AMBASSADEUR",
            f"Ambassadeur GCL {verb}",
            f"Ambassadeur GCL {verb} pour {eglise.nom}. "
            + ("Acceptez la charte de l'Ambassadeur depuis votre tableau de bord." if verb == "désigné" else ""),
            (notify.IN_APP, notify.EMAIL, notify.SMS),
        )
    return {"roles": _roles_payload(eglise)}


def accept_charter(eglise: Eglise, user_id) -> dict:
    rows = EgliseRole.objects.filter(eglise=eglise, user_id=user_id, role=RoleEglise.AMBASSADEUR, revoque_le__isnull=True)
    if not rows.exists():
        raise ForbiddenError("Vous n'êtes pas Ambassadeur GCL de cette communauté.")
    rows.filter(charte_acceptee_le__isnull=True).update(charte_acceptee_le=now())
    journal(eglise.id, user_id, RoleEglise.AMBASSADEUR, "CHARTE_ACCEPTEE")
    return {"charte_acceptee": True}


# --- Membres, inscrits declares, journal -----------------------------------------------------------------


def members_overview(eglise: Eglise) -> dict:
    declared = DeclarationCommunaute.objects.filter(eglise=eglise, jusqu_au__isnull=True)
    by_resp = {k: 0 for k in Responsabilite.values}
    for row in declared.values("responsabilite").annotate(n=Count("id")):
        by_resp[row["responsabilite"]] = row["n"]
    by_dep: dict[str, int] = {}
    for row in declared.values("departements__libelle").annotate(n=Count("id")):
        if row["departements__libelle"]:
            by_dep[row["departements__libelle"]] = row["n"]
    members = FideleEglise.objects.filter(eglise=eglise, jusqu_au__isnull=True).select_related("user", "user__dcl_profil")
    a_relancer = (
        Projet.objects.filter(
            statut=StatutProjet.BROUILLON, porteur__dcl_declarations__eglise=eglise, porteur__dcl_declarations__jusqu_au__isnull=True
        )
        .select_related("porteur")
        .distinct()
    )
    return {
        "inscrits_declares": declared.count(),
        "declares_par_responsabilite": by_resp,
        "declares_par_departement": by_dep,
        "membres_valides": [
            {
                "user_id": j(m.user_id),
                "nom": m.user.full_name,
                "depuis": j(m.depuis),
                "identite_verifiee": bool(getattr(getattr(m.user, "dcl_profil", None), "identite_verifiee_le", None)),
            }
            for m in members
        ],
        "a_relancer": [{"user_id": j(p.porteur_id), "nom": p.porteur.full_name, "projet": p.titre} for p in a_relancer[:200]],
    }


def journal_entries(eglise: Eglise) -> dict:
    rows = JournalEglise.objects.filter(eglise=eglise).select_related("auteur")[:300]
    entries = [
        {
            "id": j(r.id),
            "auteur": r.auteur.full_name,
            "auteur_role": r.auteur_role,
            "action": r.action,
            "objet_id": r.objet_id,
            "detail": r.detail,
            "le": j(r.le),
        }
        for r in rows
    ]
    week_ago = now().timestamp() - 7 * 86400
    recap = [e for e, r in zip(entries, rows, strict=False) if r.auteur_role == RoleEglise.AMBASSADEUR and r.le.timestamp() >= week_ago]
    return {"entrees": entries, "recap_hebdomadaire_ambassadeur": recap}


# --- Retrait d'un membre -------------------------------------------------------------------------------


def request_withdrawal(eglise: Eglise, user_id, motif: str, actor_id, role: str) -> dict:
    if str(user_id) == str(actor_id):
        raise ForbiddenError("Vous ne pouvez pas modifier vos propres données de membre.")
    member = FideleEglise.objects.filter(eglise=eglise, user_id=user_id, jusqu_au__isnull=True).first()
    if member is None:
        raise NotFoundError("Membre validé introuvable.")
    if not (motif or "").strip():
        raise ValidationError("Motif obligatoire.")
    ongoing = Projet.objects.filter(porteur_id=user_id, eglise=eglise, statut__in=PROJETS_EN_COURS).exists()
    with transaction.atomic():
        if ongoing:
            retrait = DemandeRetrait.objects.create(membre=member, motif=motif.strip(), demande_par_id=actor_id, statut=StatutRetrait.SOUMIS_GCL)
            journal(eglise.id, actor_id, role, "RETRAIT_SOUMIS_GCL", user_id, motif.strip())
        else:
            retrait = DemandeRetrait.objects.create(
                membre=member,
                motif=motif.strip(),
                demande_par_id=actor_id,
                statut=StatutRetrait.APPLIQUE,
                decide_le=now(),
                decide_par_id=actor_id,
            )
            member.jusqu_au, member.motif_fin = now(), f"Retrait : {motif.strip()}"
            member.save(update_fields=["jusqu_au", "motif_fin"])
            journal(eglise.id, actor_id, role, "RETRAIT", user_id, motif.strip())
    if ongoing:
        notify.notify(
            notify.gcl_officers(),
            "RETRAIT_A_DECIDER",
            "Retrait d'un membre à examiner",
            f"{eglise.nom} demande le retrait d'un membre qui porte un projet en cours.",
        )
    return {"id": j(retrait.id), "statut": retrait.statut}


def gcl_withdrawals() -> list[dict]:
    rows = DemandeRetrait.objects.select_related("membre__user", "membre__eglise").order_by("statut", "-cree_le")[:300]
    return [
        {
            "id": j(r.id),
            "eglise": eglise_resume(r.membre.eglise),
            "membre": {"user_id": j(r.membre.user_id), "nom": r.membre.user.full_name},
            "motif": r.motif,
            "statut": r.statut,
            "cree_le": j(r.cree_le),
            "decide_le": j(r.decide_le),
        }
        for r in rows
    ]


def decide_withdrawal(retrait_id, appliquer: bool, actor_id) -> dict:
    with transaction.atomic():
        retrait = DemandeRetrait.objects.select_for_update(of=("self",)).select_related("membre").filter(id=retrait_id).first()
        if retrait is None:
            raise NotFoundError("Demande de retrait introuvable.")
        if retrait.statut != StatutRetrait.SOUMIS_GCL:
            raise ConflictError("Demande déjà décidée.")
        retrait.statut = StatutRetrait.APPLIQUE if appliquer else StatutRetrait.REJETE
        retrait.decide_par_id, retrait.decide_le = actor_id, now()
        retrait.save(update_fields=["statut", "decide_par", "decide_le"])
        if appliquer:
            member = retrait.membre
            member.jusqu_au, member.motif_fin = now(), f"Retrait (décision GCL) : {retrait.motif}"
            member.save(update_fields=["jusqu_au", "motif_fin"])
        write_audit_log(
            user_id=actor_id, action="dcl.retrait_decision", resource_type="DclRetrait", resource_id=retrait.id, after={"statut": retrait.statut}
        )
    return {"id": j(retrait.id), "statut": retrait.statut}
