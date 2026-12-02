"""
Jeu de demonstration de la Reserve des ingenieurs du transfert technologique (note GCL-SITE-2026-11-RIT).

- ingenieur@gcl.demo.cd : dossier complet soumis (statut « Inscrit », pieces PDF fictives, PME de demonstration) ;
  visible dans /admin/reserve-ingenieurs.
- ingenieur.brouillon@gcl.demo.cd : compte sans dossier, pour essayer le formulaire en huit etapes depuis le debut.

Mot de passe : celui des comptes de demonstration (SEED_DEMO_PASSWORD). Idempotent ; retire par `seed_demo --reset-demo`.
"""

from accounts.models import User
from core.demo.runtime import demo_password, ensure_user, make_pdf, upload_scanned

ENGINEER_EMAIL = "ingenieur@gcl.demo.cd"
ENGINEER_DRAFT_EMAIL = "ingenieur.brouillon@gcl.demo.cd"
DEMO_MARK = " (démonstration)"
PME_RCCM = "CD/LSH/RCCM/19-B-09999"


def all_emails() -> list[str]:
    return [ENGINEER_EMAIL, ENGINEER_DRAFT_EMAIL]


def _answers() -> dict:
    from reserve_ingenieurs import catalog as cat

    return {
        "nom": "Kabeya",
        "post_nom": "Mutombo",
        "prenom": "Patrick",
        "sexe": "HOMME",
        "date_naissance": "1990-04-12",
        "nationalite": "CONGOLAISE",
        "province": "Haut-Katanga",
        "ville": "Lubumbashi",
        "adresse": "Avenue de démonstration 12, Lubumbashi",
        "telephone": "+243 810 000 777",
        "email": ENGINEER_EMAIL,
        "diplome_niveau": "INGENIEUR_CIVIL",
        "diplome_discipline": "Métallurgie",
        "diplome_etablissement": "Université de Lubumbashi",
        "diplome_annee": 2014,
        "experiences": [
            {
                "employeur": "Fonderie de démonstration",
                "poste": "Ingénieur de procédés",
                "duree": "6 ans",
                "realisations": "Mise en service d'un four électrique (exemple fictif).",
            }
        ],
        "secteurs": ["RAFFINAGE_MINERAIS", "BATTERIES_STOCKAGE"],
        "fonctions": ["PROCEDES", "QUALITE_LABORATOIRE"],
        "francais_niveau": "COURANT",
        "anglais_niveau": "INTERMEDIAIRE",
        "autres_langues": [{"langue": "SWAHILI", "niveau": "COURANT"}],
        "passeport": True,
        "passeport_expiration": "2029-06-30",
        "disponibilite": "DE_6_A_12_MOIS",
        "situation": "EMPLOYE",
        "situation_entreprise": "Fonderie de démonstration",
        "laureat_memoire_projet": False,
        "laureat_nmvf": False,
        "pme_raison_sociale": "Atelier Mécanique de démonstration SARL",
        "pme_rccm": PME_RCCM,
        "pme_id_nat": "05-H4901-N99999A",
        "pme_numero_impot": "A9999999Z",
        "pme_dirigeant_nom": "Jeanne Ilunga",
        "pme_dirigeant_fonction": "Gérante",
        "pme_telephone": "+243 990 000 777",
        "pme_email": "direction@atelier.demo.cd",
        "pme_lien": "PRESTATAIRE",
        "pme_disposee_accueil": True,
        **{k: True for k in cat.ENGAGEMENTS},
        "engagement_signature": "Patrick Kabeya Mutombo",
        **{k: True for k in cat.DECLARATIONS},
    }


def _submitted_engineer(log) -> User:
    from reserve_ingenieurs import services
    from reserve_ingenieurs.models import EngineerDossier, EngineerPiece

    user, _ = ensure_user(ENGINEER_EMAIL, "Patrick Kabeya" + DEMO_MARK, "RESERVE_ENGINEER", demo_password(), phone="+243810000777")
    dossier = EngineerDossier.objects.filter(user=user).first()
    if dossier and dossier.status != "DRAFT":
        return user
    services.save_draft(user.id, {"answers": _answers(), "canal": "DEV-RIT"})
    dossier = EngineerDossier.objects.get(user=user)
    present = set(dossier.pieces.values_list("slot", flat=True))
    for slot, label in (
        ("IDENTITE", "Carte d'électeur"),
        ("DIPLOME", "Diplôme d'ingénieur civil"),
        ("CV", "Curriculum vitae"),
        ("REFERENCES", "Attestation de service"),
        ("LETTRE_PME", "Lettre de recommandation de la PME"),
    ):
        if slot in present:
            continue
        document = upload_scanned(
            make_pdf(label + DEMO_MARK, [f"Pièce de démonstration de {user.full_name}.", "Document fictif."]),
            f"{slot.lower()}-demo.pdf",
            user.id,
            "CONFIDENTIAL",
        )
        EngineerPiece.objects.create(dossier=dossier, document=document, slot=slot)
    services.submit(user.id, force_open=True)
    return user


def seed_reserve_ingenieurs(admin: User, log) -> None:
    log("Seed: Réserve des ingénieurs (ingénieur inscrit, compte pour essayer le formulaire)...")
    _submitted_engineer(log)
    ensure_user(ENGINEER_DRAFT_EMAIL, "Esther Mbuyi" + DEMO_MARK, "RESERVE_ENGINEER", demo_password(), phone="+243810000778")
    log(f"  -> {', '.join(all_emails())}")


def reset_reserve_ingenieurs(users) -> int:
    """Dossiers des comptes de demonstration (pieces, recommandation et journal en cascade ; les documents, possedes par ces
    comptes, sont supprimes ensuite par le reset), puis la fiche PME de demonstration si plus rien ne la designe."""
    from reserve_ingenieurs.models import EngineerDataRequest, EngineerDossier, ReservePme

    EngineerDataRequest.objects.filter(user__in=users).delete()
    deleted = EngineerDossier.objects.filter(user__in=users).delete()[0]
    ReservePme.objects.filter(rccm=PME_RCCM, recommendations__isnull=True).delete()
    return deleted
