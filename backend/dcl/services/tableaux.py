"""
Tableaux de bord (04_Ecrans) : fidele, communaute, suivi-evaluation GCL ; rapports trimestriels ; signalements.
"""

import csv
import io
import secrets

from django.db.models import Count

from core import cellule_ecoute
from core.audit import write_audit_log
from core.errors import ConflictError, NotFoundError
from dcl import calendar, notify
from dcl.enums import (
    STATUTS_FINANCES,
    STATUTS_NON_VALIDES,
    STATUTS_PUBLICS,
    RoleEglise,
    StatutDemande,
    StatutProjet,
    StatutTranche,
    Tradition,
    TypeDimanche,
)
from dcl.models import (
    DeclarationCommunaute,
    DemandeAdhesion,
    Dimanche,
    Don,
    Eglise,
    EgliseRole,
    FideleEglise,
    FideleProfil,
    Jalon,
    PresenceSession,
    Projet,
    PvComptage,
    RapportTrimestriel,
    Signalement,
    Tranche,
)
from dcl.services import collecte, designation, fideles, kit, prix, projets
from dcl.services.common import dec, eglise_resume, enc, j, labels, now


def _next_meetings(tradition: str) -> dict:
    mensuel = calendar.prochain_mensuel(tradition)
    planned = Dimanche.objects.filter(tradition=tradition, type=TypeDimanche.MENSUEL, date=mensuel).select_related("eglise_hote").first()
    levee = calendar.prochaine_levee(tradition)
    return {
        "prochain_rendez_vous": j(mensuel),
        "eglise_hote": eglise_resume(planned.eglise_hote) if planned else None,
        "theme": planned.theme if planned else "",
        "prochaine_levee_fonds": j(levee["date"]),
        "trimestre": levee["trimestre"],
        "cloture_soumissions": j(levee["cloture_soumissions"]),
    }


# --- Fidele -----------------------------------------------------------------------------------------------


def fidele_dashboard(user_id) -> dict:
    profile = FideleProfil.objects.filter(user_id=user_id).select_related("user").first()
    if profile is None:
        raise NotFoundError("Fiche de fidèle introuvable : inscrivez-vous au parcours « Foi et Prospérité ».")
    declaration = fideles.active_declaration(user_id)
    membership = fideles.active_membership(user_id)
    tradition = declaration.tradition if declaration else Tradition.CHRETIEN_DIMANCHE
    church = declaration.eglise if declaration else None
    pasteur = None
    if church:
        row = EgliseRole.objects.filter(eglise=church, role=RoleEglise.PASTEUR, revoque_le__isnull=True).select_related("user").first()
        pasteur = row.user.full_name if row else None
    my = list(Projet.objects.filter(porteur_id=user_id).select_related("eglise", "porteur"))
    # J14 : ses propres donnees et les projets valides de son Eglise seulement.
    a_soutenir = []
    if church:
        a_soutenir = [
            {
                "id": j(p.id),
                "titre": p.titre,
                "statut": p.statut,
                "montant_cible_usd": j(p.montant_cible_usd),
                "reference_collecte": p.reference_collecte,
            }
            for p in Projet.objects.filter(eglise=church, statut__in=STATUTS_PUBLICS).exclude(porteur_id=user_id)
        ]
    contributions = [collecte.don_dict(d, with_identity=False) for d in Don.objects.filter(donateur_id=user_id).select_related("projet")]
    mentor = next((p.mentor.full_name for p in my if p.mentor_id), None)
    return {
        "fidele": {"nom": profile.user.full_name, "identite_verifiee": profile.identite_verifiee_le is not None},
        "libelles": labels(tradition),
        "communaute": {
            "declaration": fideles.declaration_dict(declaration),
            "eglise": eglise_resume(church),
            "responsable_religieux": pasteur,
            "statut": "MEMBRE_VALIDE" if membership and church and membership.eglise_id == church.id else "DECLAREE",
            "membre_valide_depuis": j(membership.depuis) if membership else None,
            **_next_meetings(tradition),
        },
        "qr_code_session": profile.qr_jeton,
        "parcours_gcl": [
            {"code": "PARCOURS_PME", "libelle": "Parcours MPME", "lien": "/pme"},
            {"code": "BOOTCAMP", "libelle": "Bootcamp (gratuit)", "lien": "/bootcamps"},
            {"code": "MEMOIRE_PROJET", "libelle": "Mémoire-Projet", "lien": "/etudiants-chercheurs"},
        ],
        "projets": [projets.detail(p, "porteur") for p in my],
        "mentor": mentor,
        # Cellule SOS-Dirigeant : cellule d'ecoute du Programme (note GCL-SITE-2026-11-SM), WhatsApp 24 h/24.
        "sos_dirigeant": f"{cellule_ecoute.PHONE_INTL} (WhatsApp 24 h/24)",
        "contributions": contributions,
        "projets_a_soutenir": a_soutenir,
        "enseignement_du_mois": kit.guide_of_month(tradition, version="fidele"),
        "lien_plan_affaires": projets.plan_affaires_path(),
        "mention_gratuite": "L'étude de votre projet par GCL est gratuite. Personne ne peut vous demander d'argent pour la soumettre.",
    }


# --- Communaute ------------------------------------------------------------------------------------------------


def church_dashboard(eglise: Eglise, roles: set[str], user_id) -> dict:
    if roles <= {RoleEglise.COMPTEUR_EXTERNE}:
        # H2 : le membre exterieur n'a qu'un ecran, les PV a signer.
        return {
            "eglise": eglise_resume(eglise),
            "libelles": labels(eglise.tradition),
            "mes_roles": sorted(roles),
            "pv_a_signer": collecte.church_pvs(eglise, user_id, roles),
        }
    fiches = Projet.objects.filter(
        eglise=eglise, statut__in=(StatutProjet.ENVOYE_EGLISE, StatutProjet.EN_COLLECTE, StatutProjet.PARTIELLEMENT_FINANCE)
    )
    last_session = Dimanche.objects.filter(presences__eglise=eglise).order_by("-date").first()
    demandes = DemandeAdhesion.objects.filter(eglise=eglise, statut__in=(StatutDemande.EN_ATTENTE, StatutDemande.ESCALADE))
    sees_code = bool(roles & {RoleEglise.PASTEUR, RoleEglise.AMBASSADEUR, RoleEglise.REFERENT})
    members = FideleEglise.objects.filter(eglise=eglise, jusqu_au__isnull=True)
    by_dep: dict[str, int] = {}
    for row in (
        DeclarationCommunaute.objects.filter(eglise=eglise, jusqu_au__isnull=True).values("departements__libelle").annotate(n=Count("id"))
    ):
        if row["departements__libelle"]:
            by_dep[row["departements__libelle"]] = row["n"]
    entreprises = Projet.objects.filter(eglise=eglise, jalons__code="M3", jalons__atteste_le__isnull=False).distinct()
    rapport = RapportTrimestriel.objects.filter(eglise=eglise).first()
    return {
        "eglise": eglise_resume(eglise),
        "libelles": labels(eglise.tradition),
        "mes_roles": sorted(roles),
        "code_eglise": eglise.code_eglise if sees_code else None,
        "rendez_vous": {
            **_next_meetings(eglise.tradition),
            "hote_ce_mois": Dimanche.objects.filter(eglise_hote=eglise, date__gte=calendar.today()).exists(),
        },
        "fideles_inscrits": DeclarationCommunaute.objects.filter(eglise=eglise, jusqu_au__isnull=True).count(),
        "membres_valides": members.count(),
        "presences_derniere_session": PresenceSession.objects.filter(eglise=eglise, dimanche=last_session).count() if last_session else 0,
        "membres_par_departement": by_dep,
        "demandes_en_attente": demandes.count(),
        "demandes_hors_delai": demandes.filter(echeance_le__lt=now()).count(),
        "projets_par_statut": projets.church_projects(eglise)["par_statut"],
        "fiches_a_presenter": [projets.summary(p) for p in fiches.select_related("eglise", "porteur")],
        "pv_en_attente_signature": [
            collecte.pv_dict(pv, viewer_id=user_id) for pv in PvComptage.objects.filter(eglise=eglise, verrouille_le__isnull=True)
        ],
        "tranches_deblocables": [
            {
                **projets.tranche_dict(t),
                "projet": t.projet.titre,
                # L'interface masque « Signer » pour qui a deja signe (la seconde signature revient a une autre personne).
                "signe_par_moi": str(user_id) in (str(t.signe_pasteur_par_id), str(t.signe_tresorier_par_id)),
            }
            for t in Tranche.objects.filter(projet__eglise=eglise, statut=StatutTranche.DEBLOCABLE).select_related("projet", "jalon_requis")
        ],
        "entreprises_creees": {
            "formalisees_m3": entreprises.count(),
            "matures": Projet.objects.filter(eglise=eglise, statut=StatutProjet.MATURE).count(),
            "jalons_attestes": {
                r["code"]: r["n"]
                for r in Jalon.objects.filter(projet__eglise=eglise, atteste_le__isnull=False).values("code").annotate(n=Count("id"))
            },
        },
        "transparence": {
            "dernier_rapport": {"trimestre": rapport.trimestre, "affiche_le": j(rapport.affiche_le)} if rapport else None,
            "dons_par_devise": collecte.total_dons_par_devise(eglise),
        },
        "score_bon_berger": prix.position(eglise),
        # TDR du Prix 5.3 : le responsable religieux ne voit, apres la cloture, que le nombre de designations recues.
        "designations_bon_berger": designation.count_for_responsable(eglise, roles, user_id),
        "guide_du_mois": kit.guide_of_month(eglise.tradition),
        "signalement_telephone": "+243 82 999 0005",
    }


# --- Rapports trimestriels -----------------------------------------------------------------------------------


def church_indicators(eglise: Eglise) -> dict:
    qs = Projet.objects.filter(eglise=eglise)
    return {
        "inscrits_declares": DeclarationCommunaute.objects.filter(eglise=eglise, jusqu_au__isnull=True).count(),
        "membres_valides": FideleEglise.objects.filter(eglise=eglise, jusqu_au__isnull=True).count(),
        "projets_valides": qs.exclude(statut__in=STATUTS_NON_VALIDES).count(),
        "projets_finances": qs.filter(statut__in=STATUTS_FINANCES).count(),
        "projets_matures": qs.filter(statut=StatutProjet.MATURE).count(),
        "tranches_versees": Tranche.objects.filter(projet__eglise=eglise, statut=StatutTranche.VERSEE).count(),
        "dons_par_devise": collecte.total_dons_par_devise(eglise),
    }


def generate_report(eglise: Eglise, trimestre: str) -> dict:
    calendar.parse_trimestre(trimestre)
    rapport, _ = RapportTrimestriel.objects.update_or_create(
        eglise=eglise, trimestre=trimestre, defaults={"indicateurs": church_indicators(eglise)}
    )
    return report_dict(rapport)


def report_dict(r: RapportTrimestriel) -> dict:
    return {"id": j(r.id), "trimestre": r.trimestre, "indicateurs": r.indicateurs, "genere_le": j(r.genere_le), "affiche_le": j(r.affiche_le)}


def confirm_display(eglise: Eglise, rapport_id, user_id) -> dict:
    r = RapportTrimestriel.objects.filter(id=rapport_id, eglise=eglise).first()
    if r is None:
        raise NotFoundError("Rapport introuvable.")
    if r.affiche_le:
        raise ConflictError("Affichage déjà confirmé.")
    r.affiche_le, r.affiche_par_id = now(), user_id
    r.save(update_fields=["affiche_le", "affiche_par"])
    return report_dict(r)


# --- Suivi-evaluation GCL ------------------------------------------------------------------------------------


def indicators() -> dict:
    qs = Projet.objects.all()
    soumis = qs.exclude(statut__in=(StatutProjet.BROUILLON, StatutProjet.ATTENTE_COMMUNAUTE))
    par_tradition = {}
    for t in Tradition.values:
        sub = qs.filter(eglise__tradition=t)
        par_tradition[t] = {
            "communautes_actives": Eglise.objects.filter(tradition=t, statut="ACTIVE").count(),
            "inscrits": DeclarationCommunaute.objects.filter(tradition=t, jusqu_au__isnull=True).count(),
            "projets_soumis": sub.exclude(statut__in=(StatutProjet.BROUILLON, StatutProjet.ATTENTE_COMMUNAUTE)).count(),
            "projets_valides": sub.exclude(statut__in=STATUTS_NON_VALIDES).count(),
            "projets_finances": sub.filter(statut__in=STATUTS_FINANCES).count(),
        }
    femmes = soumis.filter(porteur_femme=True).count()
    return {
        "participants_sessions": PresenceSession.objects.values("user_id").distinct().count(),
        "inscriptions": FideleProfil.objects.count(),
        "fiches_projets_envoyees": qs.filter(envoye_eglise_le__isnull=False).count(),
        "projets_soumis": soumis.count(),
        "projets_valides": qs.exclude(statut__in=STATUTS_NON_VALIDES).count(),
        "projets_finances": qs.filter(statut__in=STATUTS_FINANCES).count(),
        "jalons_m12_attestes": Jalon.objects.filter(code="M12", atteste_le__isnull=False).count(),
        "projets_matures": qs.filter(statut=StatutProjet.MATURE).count(),
        "part_femmes": round(femmes / soumis.count(), 4) if soumis.count() else 0,
        "part_jeunes": round(soumis.filter(porteur_jeune=True).count() / soumis.count(), 4) if soumis.count() else 0,
        "par_tradition": par_tradition,
        "usage_kit": kit.usage_stats(),
    }


def indicators_csv() -> str:
    data = indicators()
    out = io.StringIO()
    writer = csv.writer(out, delimiter=";")
    writer.writerow(["indicateur", "valeur"])
    for key, value in data.items():
        if isinstance(value, dict):
            continue
        writer.writerow([key, value])
    for tradition, values in data["par_tradition"].items():
        for key, value in values.items():
            writer.writerow([f"{tradition}.{key}", value])
    return out.getvalue()


# --- Signalements ----------------------------------------------------------------------------------------------


def report_abuse(data: dict, user_id=None) -> dict:
    projet = Projet.objects.filter(id=data["projet_id"]).first() if data.get("projet_id") else None
    eglise = Eglise.objects.filter(id=data["eglise_id"]).first() if data.get("eglise_id") else (projet.eglise if projet else None)
    ref = "SIG-" + secrets.token_hex(4).upper()
    s = Signalement.objects.create(
        reference=ref,
        projet=projet,
        eglise=eglise,
        nature=data["nature"],
        description_chiffree=enc(data["description"].strip()),
        contact_chiffre=enc((data.get("contact") or "").strip()),
        auteur_id=user_id,
    )
    write_audit_log(user_id=user_id, action="dcl.signalement", resource_type="DclSignalement", resource_id=s.id, after={"nature": s.nature})
    notify.notify(
        notify.gcl_officers(),
        "SIGNALEMENT",
        "Nouveau signalement « Foi et Prospérité »",
        f"{ref} : {s.get_nature_display()}.",
        (notify.IN_APP, notify.EMAIL),
    )
    return {"reference": ref, "telephone": "+243 82 999 0005"}


def signalements() -> list[dict]:
    return [
        {
            "id": j(s.id),
            "reference": s.reference,
            "nature": s.nature,
            "statut": s.statut,
            "description": dec(s.description_chiffree),
            "contact": dec(s.contact_chiffre),
            "projet": {"id": j(s.projet_id), "titre": s.projet.titre} if s.projet_id else None,
            "eglise": eglise_resume(s.eglise),
            "note_traitement": s.note_traitement,
            "cree_le": j(s.cree_le),
        }
        for s in Signalement.objects.select_related("projet", "eglise")[:500]
    ]


def update_signalement(signalement_id, statut: str, note: str, actor_id) -> dict:
    s = Signalement.objects.filter(id=signalement_id).first()
    if s is None:
        raise NotFoundError("Signalement introuvable.")
    s.statut, s.note_traitement, s.traite_par_id = statut, note or s.note_traitement, actor_id
    s.save(update_fields=["statut", "note_traitement", "traite_par", "maj_le"])
    return {"id": j(s.id), "statut": s.statut}
