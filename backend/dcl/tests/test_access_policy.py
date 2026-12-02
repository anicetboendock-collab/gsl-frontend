"""Politique d'acces declarative (audit du 9 novembre 2026, F1) : plafonds des routes du module et controles relationnels."""

from accounts.models import UserRoleAssignment
from dcl.enums import RoleEglise
from dcl.models import EgliseRole, FideleProfil, PresenceSession
from dcl.tests.test_collecte import BASE, _monthly


def test_ambassador_without_charter_cannot_record_presence(api, make_church, make_fidele, add_role, officer):
    """L'Ambassadeur n'agit qu'apres avoir accepte la charte : aucune presence enregistree avant (403)."""
    eglise, _ = make_church()
    dim = _monthly(officer, eglise)
    amb = add_role(eglise, RoleEglise.AMBASSADEUR, rang="TITULAIRE")
    ca, _ = api(user=amb)
    qr = FideleProfil.objects.get(user=make_fidele(eglise)).qr_jeton
    body = {"qrCode": qr, "egliseId": str(eglise.id)}
    assert ca.post(f"{BASE}/dimanches/{dim}/presences", body, format="json").status_code == 403
    assert not PresenceSession.objects.exists()
    assert ca.post(f"{BASE}/eglises/{eglise.id}/charte-ambassadeur").status_code == 200
    assert ca.post(f"{BASE}/dimanches/{dim}/presences", body, format="json").status_code == 201


def test_community_role_granted_during_session_works_without_new_token(api, make_church, make_user):
    """Role de communaute relu en base (pas dans le jeton) : un compte designe en cours de session agit aussitot."""
    eglise, _ = make_church()
    tresorier = make_user("COMPANY")
    ct, _ = api(user=tresorier)
    assert ct.get(f"{BASE}/eglises/{eglise.id}").status_code == 404
    EgliseRole.objects.create(eglise=eglise, user=tresorier, role=RoleEglise.TRESORIER)
    UserRoleAssignment.objects.get_or_create(user=tresorier, role="DCL_COMMUNITY", guichet=None)
    assert ct.get(f"{BASE}/eglises/{eglise.id}").status_code == 200
    assert ct.get(f"{BASE}/eglises/{eglise.id}/membres").status_code == 403


def test_church_routes_hide_other_communities(api, make_church):
    eglise, _ = make_church()
    _, autre_pasteur = make_church()
    c, _ = api(user=autre_pasteur)
    assert c.get(f"{BASE}/eglises/{eglise.id}/tableau-de-bord").status_code == 404
    assert c.put(f"{BASE}/eglises/{eglise.id}/roles", {"roles": []}, format="json").status_code == 404


def test_anonymous_is_refused_on_member_routes(make_church):
    from rest_framework.test import APIClient

    eglise, _ = make_church()
    anon = APIClient()
    assert anon.get(f"{BASE}/moi/tableau-de-bord").status_code == 401
    assert anon.get(f"{BASE}/eglises/{eglise.id}").status_code == 401
