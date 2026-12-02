"""
Seed de demonstration du module « Foi et Prospérité » (DONNEES FICTIVES, signalees « démonstration »).

- une communaute par tradition (Dimanche, Vendredi, Sabbat du Contenu Local), activee par l'Incubateur ;
- un compte de pasteur (Eglise du Dimanche), d'imam et d'ancien, avec tresorier et membre exterieur pour l'Eglise ;
- un compte de fidele : identite verifiee, membre valide de l'Eglise, un projet en etude par GCL ;
- l'equipe GCL du module, un validateur religieux et un membre du jury independant (MFA avec secret TOTP connu,
  comme les autres comptes internes) ;
- la derniere levee de fonds PASSEE du Dimanche du Contenu Local, planifiee au calendrier : le PV de comptage ne
  se saisit pas avant la date de la levee (specification §6.2), le parcours de demonstration s'y rattache.

Aucun contenu du kit n'est charge : il l'est par l'equipe editoriale depuis le back-office (07_Kit).
Mot de passe : celui de tous les comptes de demonstration (SEED_DEMO_PASSWORD). Idempotent.
"""

import datetime

from django.utils import timezone

from accounts.models import User
from core.crypto import encrypt_text
from core.demo.runtime import demo_password, ensure_user

PASTEUR = "pasteur.dcl@gcl.demo.cd"
IMAM = "imam.dcl@gcl.demo.cd"
ANCIEN = "ancien.dcl@gcl.demo.cd"
TRESORIER = "tresorier.dcl@gcl.demo.cd"
COMPTEUR = "compteur.dcl@gcl.demo.cd"
FIDELE = "fidele.dcl@gcl.demo.cd"
OFFICER = "equipe.dcl@gcl.demo.cd"
VALIDATEUR = "validateur.dcl@gcl.demo.cd"
JURY = "jury.dcl@gcl.demo.cd"
# Secrets TOTP (base32) des comptes internes de demonstration : comptes FICTIFS uniquement.
DEMO_TOTP_SECRETS = {
    OFFICER: "GCLDEMOFOIETPROSPERITEAAAAAAAAAA",
    VALIDATEUR: "GCLDEMOVALIDATEURRELIGIEUXAAAAAA",
    JURY: "GCLDEMOJURYFOIPROSPERITEAAAAAAAA",
}

COMMUNITIES = (
    (
        "CHRETIEN_DIMANCHE",
        "Paroisse de démonstration Saint-Paul (démonstration)",
        "Église catholique",
        "Kinshasa",
        "Lemba",
        PASTEUR,
        "Pasteur de démonstration",
    ),
    (
        "MUSULMAN_VENDREDI",
        "Mosquée de démonstration Al-Nour (démonstration)",
        "Communauté islamique",
        "Kinshasa",
        "Kinshasa",
        IMAM,
        "Imam de démonstration",
    ),
    (
        "ADVENTISTE_SABBAT",
        "Église adventiste de démonstration (démonstration)",
        "Église adventiste du septième jour",
        "Lubumbashi",
        "Kampemba",
        ANCIEN,
        "Ancien de démonstration",
    ),
)


def all_emails() -> list[str]:
    return [PASTEUR, IMAM, ANCIEN, TRESORIER, COMPTEUR, FIDELE, OFFICER, VALIDATEUR, JURY]


def _internal(email: str, name: str, role: str) -> User:
    user, _ = ensure_user(email, name, role, demo_password())
    if not user.mfa_enabled:
        user.mfa_secret_encrypted = encrypt_text(DEMO_TOTP_SECRETS[email])
        user.mfa_enabled = True
        user.save(update_fields=["mfa_secret_encrypted", "mfa_enabled", "updated_at"])
    return user


def past_levee(tradition: str = "CHRETIEN_DIMANCHE"):
    """Derniere levee de fonds strictement passee (heure de Kinshasa), creee par le service du calendrier. Idempotent."""
    from dcl import calendar
    from dcl.enums import TypeDimanche
    from dcl.models import Dimanche
    from dcl.services import collecte

    today = calendar.today()
    annee, trimestre = today.year, (today.month - 1) // 3 + 1
    while calendar.levee_fonds(annee, trimestre, tradition) >= today:
        trimestre -= 1
        if trimestre == 0:
            annee, trimestre = annee - 1, 4
    # get_or_create : une levee deja planifiee (theme, report du sabbat) n'est pas modifiee.
    collecte.ensure_levees(tradition, annee)
    return Dimanche.objects.get(tradition=tradition, type=TypeDimanche.LEVEE_FONDS, date=calendar.levee_fonds(annee, trimestre, tradition))


def seed_dcl(admin, log) -> None:
    from dcl.enums import RoleEglise, StatutEglise, StatutProjet
    from dcl.models import DeclarationCommunaute, DemandeAdhesion, DepartementRef, Eglise, EgliseRole, FideleEglise, FideleProfil, Projet
    from dcl.services import communautes
    from dcl.services.common import change_status, opaque, phone_fingerprint

    log("Seed: Foi et Prospérité (communautés, pasteur, fidèle, projet en étude)...")
    officer = _internal(OFFICER, "Équipe Foi et Prospérité GCL (démonstration)", "DCL_OFFICER")
    _internal(VALIDATEUR, "Validateur religieux (démonstration)", "DCL_RELIGIOUS_VALIDATOR")
    _internal(JURY, "Membre du jury indépendant (démonstration)", "DCL_JURY")
    churches = {}
    for tradition, nom, denomination, ville, commune, email, name in COMMUNITIES:
        pasteur, _ = ensure_user(email, name, "DCL_COMMUNITY", demo_password())
        # Une communaute retiree (reinitialisation de la demo) ne change plus de statut : on en ouvre une nouvelle.
        eglise = Eglise.objects.filter(nom=nom).exclude(statut=StatutEglise.RETIREE).first()
        if eglise is None:
            communautes.create_eglise(
                {
                    "tradition": tradition,
                    "nom": nom,
                    "denomination": denomination,
                    "ville": ville,
                    "commune": commune,
                    "fonds_mobile_ref": "DEMO-MM-0000",
                    "fonds_banque": "Compte Fonds des Bâtisseurs (démonstration)",
                },
                pasteur.id,
            )
            eglise = Eglise.objects.filter(nom=nom).exclude(statut=StatutEglise.RETIREE).latest("cree_le")
        if eglise.statut != StatutEglise.ACTIVE:
            communautes.set_status(eglise.id, StatutEglise.ACTIVE, "", admin.id)
            eglise.refresh_from_db()
        churches[tradition] = eglise
    levee = past_levee("CHRETIEN_DIMANCHE")
    log(f"  -> levée de fonds passée du Dimanche du Contenu Local : {levee.date.isoformat()} ({levee.trimestre})")
    paroisse = churches["CHRETIEN_DIMANCHE"]
    for email, name, role in (
        (TRESORIER, "Trésorier de démonstration", RoleEglise.TRESORIER),
        (COMPTEUR, "Membre extérieur de démonstration", RoleEglise.COMPTEUR_EXTERNE),
    ):
        user, _ = ensure_user(email, name, "DCL_COMMUNITY", demo_password())
        EgliseRole.objects.get_or_create(eglise=paroisse, user=user, role=role, revoque_le=None)

    fidele, _ = ensure_user(FIDELE, "Grâce Mbuyi (démonstration)", "FIDELE", demo_password(), phone="+243810000901")
    if not FideleProfil.objects.filter(user=fidele).exists():
        FideleProfil.objects.create(
            user=fidele,
            nom="Mbuyi",
            prenom="Grâce",
            sexe="F",
            annee_naissance=1996,
            commune="Lemba",
            ville="Kinshasa",
            telephone_empreinte=phone_fingerprint("+243810000901"),
            telephone_confirme_le=timezone.now(),
            qr_jeton=opaque(),
            identite_verifiee_le=timezone.now(),
            identite_verifiee_par=officer,
        )
        declaration = DeclarationCommunaute.objects.create(
            user=fidele,
            tradition="CHRETIEN_DIMANCHE",
            eglise=paroisse,
            membre_depuis_annee=2012,
            responsabilite="RESPONSABLE_DEPARTEMENT",
            profession="Couturière",
            consentement_donnees=True,
            consentement_le=timezone.now(),
        )
        declaration.departements.set(DepartementRef.objects.filter(tradition="CHRETIEN_DIMANCHE", libelle="Mamans / femmes"))
        projet = Projet.objects.create(
            porteur=fidele,
            eglise=paroisse,
            titre="Atelier de couture de tenues scolaires (démonstration)",
            secteur="Textile",
            marche_vise="Écoles primaires de Lemba et de Ngaba",
            description="Confection et vente de tenues scolaires cousues localement.",
            besoin_estime_usd=2500,
            porteur_femme=True,
            porteur_jeune=True,
        )
        from dcl.models import ProjetStatutHistorique

        ProjetStatutHistorique.objects.create(
            projet=projet, de="", vers=StatutProjet.BROUILLON, par=fidele, motif="Projet créé (démonstration)."
        )
        change_status(projet, StatutProjet.ATTENTE_COMMUNAUTE, fidele.id, "Dépôt avec le code de l'Église (démonstration).")
        pasteur = User.objects.get(email=PASTEUR)
        demande = DemandeAdhesion.objects.create(
            user=fidele,
            eglise=paroisse,
            declaration=declaration,
            projet=projet,
            code_saisi=paroisse.code_eglise or "",
            statut="RECOMMANDE",
            soumise_le=timezone.now(),
            echeance_le=timezone.now() + datetime.timedelta(days=5),
            decide_par=pasteur,
            decide_role="PASTEUR",
            decide_le=timezone.now(),
        )
        FideleEglise.objects.create(user=fidele, eglise=paroisse, demande=demande, depuis=timezone.now())
        change_status(projet, StatutProjet.SOUMIS, pasteur.id, "Qualité de membre validée (démonstration).")
        change_status(projet, StatutProjet.EN_ETUDE, officer.id, "Étude par GCL (démonstration).")
    log("  -> " + ", ".join(all_emails()))


def reset_dcl(users) -> int:
    """Les historiques sont en ajout seul : les communautes de demonstration sont retirees, pas supprimees."""
    from dcl.models import Eglise

    return (
        Eglise.objects.filter(nom__in=[c[1] for c in COMMUNITIES])
        .exclude(statut="RETIREE")
        .update(statut="RETIREE", motif_statut="Démonstration retirée")
    )
