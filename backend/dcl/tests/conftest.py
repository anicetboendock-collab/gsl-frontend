"""Fixtures du module « Foi et Prospérité » : communautes, fideles, projets a chaque etape du parcours."""

import datetime
import uuid

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import User, UserRoleAssignment
from dcl.enums import StatutEglise, Tradition
from dcl.models import DeclarationCommunaute, Eglise, EgliseRole, FideleProfil
from dcl.services import communautes
from dcl.services.common import opaque, phone_fingerprint


@pytest.fixture(autouse=True)
def _sms_echo(settings):
    settings.SMS_DEMO_ECHO = True
    settings.DCL_ENABLED = True


@pytest.fixture
def api(make_user, login):
    """`c, user = api("FIDELE")` : client connecte ; `mfa=True` active la double authentification apres connexion."""

    def _api(role="FIDELE", user=None, mfa=False):
        user = user or make_user(role)
        c = login(user, APIClient())
        # Plusieurs acteurs se connectent dans un meme scenario : le compteur anonyme de la route de login est remis a zero.
        from core.ratelimit import get_redis

        for key in get_redis().scan_iter("ratelimit:anon:*"):
            get_redis().delete(key)
        if mfa:
            User.objects.filter(id=user.id).update(mfa_enabled=True)
        return c, user

    return _api


@pytest.fixture
def officer(api):
    return api("DCL_OFFICER", mfa=True)


@pytest.fixture
def make_church(make_user):
    def _make(tradition=Tradition.CHRETIEN_DIMANCHE, *, active=True, nom=None, ville="Kinshasa", pasteur=None, activites_exclues=None):
        pasteur = pasteur or make_user("DCL_COMMUNITY")
        communautes.create_eglise(
            {
                "tradition": tradition,
                "nom": nom or f"Communauté {uuid.uuid4().hex[:5]}",
                "denomination": "Test",
                "ville": ville,
                "activites_exclues": activites_exclues or [],
                "fonds_mobile_ref": "MM-0001",
                "fonds_banque": "Banque test 0001",
            },
            pasteur.id,
        )
        eglise = Eglise.objects.filter(roles__user=pasteur).order_by("-cree_le").first()
        if active:
            admin = make_user("ADMIN")
            communautes.set_status(eglise.id, StatutEglise.ACTIVE, "", admin.id)
            eglise.refresh_from_db()
        return eglise, pasteur

    return _make


@pytest.fixture
def add_role(make_user):
    def _add(eglise, role, user=None, **extra):
        user = user or make_user("DCL_COMMUNITY")
        UserRoleAssignment.objects.get_or_create(user=user, role="DCL_COMMUNITY", guichet=None)
        EgliseRole.objects.create(eglise=eglise, user=user, role=role, **extra)
        return user

    return _add


@pytest.fixture
def make_fidele(make_user):
    def _make(eglise=None, *, tradition=None, verified=True, sexe="F", annee=1995, user=None):
        user = user or make_user("FIDELE")
        FideleProfil.objects.create(
            user=user,
            nom="Fidèle",
            sexe=sexe,
            annee_naissance=annee,
            commune="Gombe",
            ville="Kinshasa",
            telephone_empreinte=phone_fingerprint(f"+24381{uuid.uuid4().int % 10**7:07d}"),
            telephone_confirme_le=timezone.now(),
            qr_jeton=opaque(),
            identite_verifiee_le=timezone.now() if verified else None,
        )
        DeclarationCommunaute.objects.create(
            user=user,
            tradition=tradition or (eglise.tradition if eglise else Tradition.CHRETIEN_DIMANCHE),
            eglise=eglise,
            eglise_non_partenaire="" if eglise else "Communauté non partenaire",
            membre_depuis_annee=2015,
            responsabilite="MEMBRE_SIMPLE",
            consentement_donnees=True,
            consentement_le=timezone.now(),
        )
        return user

    return _make


PROJET = {
    "titre": "Atelier de couture",
    "description": "Confection de tenues scolaires.",
    "marcheVise": "Écoles de la commune",
    "besoinEstimeUsd": "1500",
    "secteur": "Textile",
}


@pytest.fixture
def journey(api, make_church, make_fidele, officer):
    """Parcours complet jusqu'a l'etape demandee : `j = journey("ENVOYE_EGLISE")`."""

    def _run(until="SOUMIS", tradition=Tradition.CHRETIEN_DIMANCHE, tranches=None):
        eglise, pasteur = make_church(tradition)
        cp, _ = api(user=pasteur)
        fidele = make_fidele(eglise)
        cf, _ = api(user=fidele)
        projet_id = cf.post("/api/v1/dcl/projets", PROJET, format="json").json()["data"]["id"]
        r = cf.post(f"/api/v1/dcl/projets/{projet_id}/depot", {"codeEglise": eglise.code_eglise}, format="json")
        assert r.status_code == 200, r.content
        demande_id = cp.get(f"/api/v1/dcl/eglises/{eglise.id}/demandes").json()["data"][0]["id"]
        state = {
            "eglise": eglise,
            "pasteur": pasteur,
            "cp": cp,
            "fidele": fidele,
            "cf": cf,
            "projet_id": projet_id,
            "demande_id": demande_id,
            "co": officer[0],
        }
        if until == "ATTENTE_COMMUNAUTE":
            return state
        r = cp.post(f"/api/v1/dcl/eglises/{eglise.id}/demandes/{demande_id}/decision", {"decision": "RECOMMANDER"}, format="json")
        assert r.status_code == 200, r.content
        if until == "SOUMIS":
            return state
        co = officer[0]
        r = co.post(
            f"/api/v1/dcl/projets/{projet_id}/avis",
            {
                "decision": "VALIDE",
                "absencePreteNom": True,
                "montantCibleUsd": "1000",
                "viabilite": "Bonne",
                "postesBudget": [{"libelle": "Machines", "montantUsd": "1000"}],
                "tranches": tranches
                or [
                    {"rang": 1, "montantUsd": "600", "beneficiairePaiement": "Fournisseur"},
                    {"rang": 2, "montantUsd": "400", "jalonRequis": "M3"},
                ],
            },
            format="json",
        )
        assert r.status_code == 201, r.content
        if until == "VALIDE":
            return state
        r = co.post(f"/api/v1/dcl/projets/{projet_id}/envoi-eglise")
        assert r.status_code == 200, r.content
        return state

    return _run


def days_ago(n):
    return timezone.now() - datetime.timedelta(days=n)
