"""
Fiches Contributeur santé (FE-GCL-CONTRIBUTEUR-SANTE-2026) et Partenaire/Sponsor (FE-GCL-PARTENAIRE-2026) :
validation, declarations obligatoires, seuil des sections 4 et 5, chiffrement des coordonnees bancaires,
permissions, cadre reserve a GCL, attestation de don, pieces par lien signe, purge de conservation.
"""

from datetime import timedelta
from decimal import Decimal

import pytest
from django.core import mail
from django.utils import timezone

from contact import soutiens_services as services
from contact import tasks
from contact.models import HealthContribution, PartnerApplication, SupportAttachment, SupportSettings
from core.crypto import decrypt_text
from core.models import AuditLog
from documents import official
from documents.models import Document, OfficialDocument
from documents.tests.conftest import make_pdf

pytestmark = [pytest.mark.django_db, pytest.mark.urls("contact.tests.urls")]
API = "/api/v1"
CONTRIB = f"{API}/formulaires/contribution-sante"
PARTNER = f"{API}/formulaires/partenaire-sponsor"


def contribution_payload(**extra):
    data = {
        "contributorType": "DIASPORA",
        "fullName": "Mbuyi Kabasele",
        "country": "Belgique",
        "city": "Bruxelles",
        "email": "Mbuyi@example.be",
        "phone": "+32 470 00 00 00",
        "amount": "250.00",
        "currency": "USD",
        "nature": "PONCTUEL",
        "allocation": "PALUDISME",
        "wantsReport": True,
        "wantsAttestation": True,
        "publicListing": True,
        "declarations": ["SOURCE_LICITE", "VERIFICATION", "DONNEES"],
        "signatureName": "Mbuyi Kabasele",
        "consent": True,
    }
    data.update(extra)
    return data


def partner_payload(**extra):
    data = {
        "source": "SPONTANEE",
        "partnerType": "ENTREPRISE",
        "fullName": "Rawbank SA",
        "institution": "Rawbank",
        "email": "rse@rawbank.example",
        "supportNature": "FINANCIER",
        "engagementLevel": "SPONSOR",
        "engagementDuration": "Un an",
        "supportAmount": "15000",
        "supportCurrency": "USD",
        "supportFrequency": "PONCTUELLE",
        "expectedReturns": ["VISIBILITE"],
        "integrityCertified": True,
        "hasFinancialInterest": False,
        "hasPublicFunction": False,
        "paymentMethod": "VIREMENT",
        "accountNumber": "CD05 0001 2345 6789 0123",
        "bankNameCountry": "Rawbank, République démocratique du Congo",
        "declarations": ["DEVISE", "EXACTITUDE", "VERIFICATION", "DONNEES"],
        "signatureName": "Directrice RSE",
        "consent": True,
    }
    data.update(extra)
    return data


@pytest.fixture
def send(send):
    """Les limites de debit sont testees ailleurs (test_public) : chaque envoi repart d'un compteur vide."""
    from core.ratelimit import get_redis

    def _send(*args, **kwargs):
        get_redis().flushdb()
        return send(*args, **kwargs)

    return _send


@pytest.fixture
def commit(django_capture_on_commit_callbacks):
    """Execute les callbacks `on_commit` (courriels) d'un appel d'administration."""

    def _run(call, *args, **kwargs):
        with django_capture_on_commit_callbacks(execute=True):
            return call(*args, **kwargs)

    return _run


def ok(response, status=200):
    assert response.status_code == status, response.content
    return response.json()["data"]


# --- Contributeur santé : enregistrement public ------------------------------------------------------------------


def test_contribution_is_recorded_without_payment_and_acknowledged(send):
    data = ok(send(CONTRIB, contribution_payload()), 201)
    year = timezone.localdate().year
    assert data["reference"] == f"FE-SANTE-{year}-000001" and data["enhancedRequired"] is False
    c = HealthContribution.objects.get()
    assert c.source == "PORTAIL"  # preselectionne pour une soumission par le portail
    assert c.email == "mbuyi@example.be" and c.amount == Decimal("250.00") and c.currency == "USD"
    assert c.threshold_applied is None and c.enhanced_required is False
    assert [d["code"] for d in c.declarations] == ["SOURCE_LICITE", "VERIFICATION", "DONNEES"]
    assert c.declarations[0]["text"] == "Je certifie sur l'honneur que les fonds contribués proviennent d'une source licite."
    assert c.signed_on == timezone.localdate() and len(c.ip_hash) == 64
    team, ack = mail.outbox
    assert team.to == ["partenariats@generationcontenulocal.cd"] and c.reference in team.subject
    assert ack.to == ["mbuyi@example.be"] and "aucun paiement" in ack.body
    assert ok(send(CONTRIB, contribution_payload()), 201)["reference"] == f"FE-SANTE-{year}-000002"


def test_contribution_has_no_payment_fields(send):
    for key, value in (("paymentMethod", "MOBILE_MONEY"), ("transactionReference", "TX-1"), ("modeVersement", "CARTE")):
        assert send(CONTRIB, contribution_payload(**{key: value})).status_code == 400
    assert HealthContribution.objects.count() == 0


@pytest.mark.parametrize(
    "declarations",
    [[], ["SOURCE_LICITE", "VERIFICATION"], ["SOURCE_LICITE", "VERIFICATION", "DONNEES", "DONNEES"], ["AUTRE"]],
)
def test_contribution_requires_every_declaration(send, declarations):
    assert send(CONTRIB, contribution_payload(declarations=declarations)).status_code == 400


@pytest.mark.parametrize(
    "extra",
    [
        {"consent": False},
        {"contributorType": "AUTRE"},  # « Autre : ______ » sans precision
        {"nature": "RECURRENT"},  # periodicite manquante
        {"allocation": "AUTRE"},
        {"amount": "0"},
        {"currency": "BTC"},
        {"publicListing": None},
        {"fullName": "<b>x</b>"},
        {"email": "pas-une-adresse"},
    ],
)
def test_contribution_validation(send, extra):
    payload = contribution_payload(**extra)
    if extra.get("publicListing", 1) is None:
        payload.pop("publicListing")
    assert send(CONTRIB, payload).status_code == 400


def test_recurring_contribution_and_other_precision_are_kept(send):
    payload = contribution_payload(nature="RECURRENT", periodicity="Mensuelle", allocation="AUTRE", allocationOther="Drépanocytose")
    ok(send(CONTRIB, payload), 201)
    c = HealthContribution.objects.get()
    assert c.periodicity == "Mensuelle" and c.allocation_other == "Drépanocytose"
    ok(send(CONTRIB, contribution_payload(periodicity="Ignorée")), 201)
    assert HealthContribution.objects.latest("created_at").periodicity == ""  # don ponctuel : periodicite ignoree


def test_honeypot_stores_nothing(send):
    data = ok(send(CONTRIB, contribution_payload(website="spam")), 201)
    assert data["reference"].startswith("FE-SANTE-") and HealthContribution.objects.count() == 0 and mail.outbox == []
    ok(send(PARTNER, partner_payload(website="spam")), 201)
    assert PartnerApplication.objects.count() == 0


# --- Seuil des sections 4 et 5 -----------------------------------------------------------------------------------------


def test_no_threshold_by_default_sections_4_5_optional(client, send):
    settings_ = ok(client.get(f"{CONTRIB}/parametres"))
    assert settings_["thresholds"] == [] and settings_["thresholdDefined"] is False and "USD" in settings_["currencies"]
    ok(send(CONTRIB, contribution_payload(amount="9999999")), 201)
    assert HealthContribution.objects.get().enhanced_required is False


def test_threshold_makes_funds_origin_mandatory(as_role, client, send):
    admin, _ = as_role("ADMIN")
    rows = ok(admin.put(f"{API}/admin/contributeurs-sante/parametres", {"thresholds": [{"currency": "USD", "amount": "1000"}]}, format="json"))
    assert rows["thresholds"] == [{"currency": "USD", "amount": "1000"}]
    assert ok(client.get(f"{CONTRIB}/parametres"))["thresholdDefined"] is True
    assert AuditLog.objects.filter(action="contact.contribution.thresholds.update").count() == 1

    # Sous le seuil, ou dans une devise sans seuil : palier leger.
    assert ok(send(CONTRIB, contribution_payload(amount="999.99")), 201)["enhancedRequired"] is False
    assert ok(send(CONTRIB, contribution_payload(amount="5000", currency="EUR")), 201)["enhancedRequired"] is False
    # Au seuil : la section 4 devient obligatoire.
    assert send(CONTRIB, contribution_payload(amount="1000")).status_code == 400
    data = ok(send(CONTRIB, contribution_payload(amount="1000", fundsOrigin="EPARGNE")), 201)
    assert data["enhancedRequired"] is True
    c = HealthContribution.objects.get(reference=data["reference"])
    assert c.threshold_applied == Decimal("1000") and c.details["funds_origin"] == "EPARGNE"
    assert "lien sécurisé" in mail.outbox[-1].body
    assert send(CONTRIB, contribution_payload(amount="2000", fundsOrigin="AUTRE")).status_code == 400  # precision manquante

    # Retrait du seuil : retour aux sections facultatives.
    ok(admin.put(f"{API}/admin/contributeurs-sante/parametres", {"thresholds": []}, format="json"))
    assert ok(send(CONTRIB, contribution_payload(amount="5000")), 201)["enhancedRequired"] is False


def test_threshold_input_validation(as_role):
    admin, _ = as_role("ADMIN")
    url = f"{API}/admin/contributeurs-sante/parametres"
    assert admin.put(url, {"thresholds": [{"currency": "BTC", "amount": "1"}]}, format="json").status_code == 400
    assert admin.put(url, {"thresholds": [{"currency": "USD", "amount": "0"}]}, format="json").status_code == 400
    dup = [{"currency": "USD", "amount": "1"}, {"currency": "USD", "amount": "2"}]
    assert admin.put(url, {"thresholds": dup}, format="json").status_code == 400
    assert SupportSettings.objects.filter(contribution_thresholds__USD__isnull=False).count() == 0


# --- Partenaire et sponsor --------------------------------------------------------------------------------------------


def test_partner_bank_details_are_encrypted_at_rest(send):
    data = ok(send(PARTNER, partner_payload()), 201)
    assert data["reference"] == f"FE-PART-{timezone.localdate().year}-000001"
    p = PartnerApplication.objects.get()
    assert p.is_financial and p.payment_method == "VIREMENT" and p.account_last4 == "0123"
    assert "6789" not in p.payment_details_encrypted and "Rawbank, Rép" not in p.payment_details_encrypted
    assert "6789" not in str(p.details)
    assert "CD05 0001 2345 6789 0123" in decrypt_text(p.payment_details_encrypted)
    team, ack = mail.outbox
    assert "6789" not in team.body and "6789" not in ack.body  # jamais de coordonnees bancaires par courriel
    assert team.to == ["partenariats@generationcontenulocal.cd"]


def test_partner_without_financial_support_never_stores_bank_details(send):
    payload = partner_payload(supportNature="RESEAU", supportAmount=None, supportCurrency="", supportFrequency="")
    ok(send(PARTNER, payload), 201)
    p = PartnerApplication.objects.get()
    assert not p.is_financial and p.payment_details_encrypted == "" and p.account_last4 == "" and p.payment_method == ""


def test_partner_combination_including_financial_requires_section_9(send):
    base = partner_payload(supportNature="COMBINAISON", supportCombination=["NATURE", "FINANCIER"])
    assert send(PARTNER, {**base, "accountNumber": ""}).status_code == 400
    assert send(PARTNER, {**base, "supportCombination": ["FINANCIER"]}).status_code == 400  # deux formes au moins
    ok(send(PARTNER, base), 201)
    assert PartnerApplication.objects.get().is_financial


@pytest.mark.parametrize(
    "extra",
    [
        {"integrityCertified": False},
        {"declarations": ["DEVISE", "EXACTITUDE", "VERIFICATION"]},
        {"supportAmount": None},  # section 5 obligatoire pour un soutien financier
        {"supportFrequency": "RECURRENTE"},  # periodicite manquante
        {"hasFinancialInterest": True},  # « Oui — préciser »
        {"hasPublicFunction": True},
        {"expectedReturns": ["AUCUNE", "RAPPORT"]},
        {"expectedReturns": ["AUTRE"]},
        {"paymentMethod": ""},
        {"paymentMethod": "AUTRE"},
        {"accountNumber": "<script>"},
        {"bankNameCountry": ""},
        {"engagementDuration": ""},
        {"source": "AUTRE"},
        {"encadreVerification": "x"},
    ],
)
def test_partner_validation(send, extra):
    assert send(PARTNER, partner_payload(**extra)).status_code == 400
    assert PartnerApplication.objects.count() == 0


# --- Administration : permissions ---------------------------------------------------------------------------------


ADMIN_ROUTES = [
    ("get", "/admin/contributeurs-sante"),
    ("get", "/admin/contributeurs-sante/export"),
    ("get", "/admin/contributeurs-sante/parametres"),
    ("get", "/admin/partenaires-sponsors"),
    ("get", "/admin/partenaires-sponsors/export"),
]


@pytest.mark.parametrize(("method", "path"), ADMIN_ROUTES)
def test_admin_routes_require_soutiens_manage(client, as_role, method, path):
    assert getattr(client, method)(f"{API}{path}").status_code == 401
    for role in ("STUDENT", "COMPANY", "PARTNER", "FINANCE_MANAGER"):
        c, _ = as_role(role)
        assert getattr(c, method)(f"{API}{path}").status_code == 403
    admin, _ = as_role("ADMIN")
    assert getattr(admin, method)(f"{API}{path}").status_code == 200


def test_bank_details_need_dedicated_permission_and_are_audited(send, as_role, monkeypatch):
    ok(send(PARTNER, partner_payload()), 201)
    p = PartnerApplication.objects.get()
    admin, _ = as_role("ADMIN")
    detail = ok(admin.get(f"{API}/admin/partenaires-sponsors/{p.id}"))
    assert "paymentDetailsEncrypted" not in detail and "accountNumber" not in detail
    assert detail["hasPaymentDetails"] is True and detail["accountLast4"] == "0123"
    listing = admin.get(f"{API}/admin/partenaires-sponsors").content.decode()
    export = admin.get(f"{API}/admin/partenaires-sponsors/export").content.decode("utf-8-sig")
    assert "6789" not in listing and "6789" not in export and "•••• 0123" in export

    url = f"{API}/admin/partenaires-sponsors/{p.id}/coordonnees-versement"
    details = ok(admin.get(url))
    assert details["accountNumber"] == "CD05 0001 2345 6789 0123" and details["bankNameCountry"].startswith("Rawbank")
    assert AuditLog.objects.filter(action="contact.partner.payment_details.read", resource_id=str(p.id)).count() == 1

    # `soutiens:manage` seul ne suffit pas.
    from core import permissions

    monkeypatch.setitem(permissions.ROLE_PERMISSIONS, "JURY", [*permissions.ROLE_PERMISSIONS["JURY"], "soutiens:manage"])
    jury, _ = as_role("JURY")
    assert jury.get(f"{API}/admin/partenaires-sponsors/{p.id}").status_code == 200
    assert jury.get(url).status_code == 403


# --- Cadre reserve a GCL ----------------------------------------------------------------------------------------------


def test_contribution_decision_is_audited_and_notified(send, as_role, commit):
    ok(send(CONTRIB, contribution_payload()), 201)
    c = HealthContribution.objects.get()
    admin, admin_user = as_role("ADMIN")
    mail.outbox.clear()
    url = f"{API}/admin/contributeurs-sante/{c.id}/decision"
    body = {
        "admissibility": "RECEVABLE",
        "reviewTier": "LEGER",
        "fundsCheck": "SANS_OBJET",
        "allocationConfirmed": "Lutte antipaludique — Kinshasa",
        "followUp": "Remerciements envoyés.",
    }
    data = ok(commit(admin.post, url, body, format="json"))
    assert data["admissibility"] == "RECEVABLE" and data["reviewTier"] == "LEGER" and data["decidedByName"] == admin_user.full_name
    assert len(mail.outbox) == 1 and mail.outbox[0].to == ["mbuyi@example.be"] and "recevable" in mail.outbox[0].body
    assert "Remerciements" not in mail.outbox[0].body  # le cadre interne n'est jamais communique
    # Meme recevabilite : pas de nouveau courriel.
    ok(commit(admin.post, url, {**body, "followUp": "Relance"}, format="json"))
    assert len(mail.outbox) == 1
    assert AuditLog.objects.filter(action="contact.contribution.decide", resource_id=str(c.id)).count() == 2
    assert admin.post(url, {**body, "attestationIssued": "OUI"}, format="json").status_code == 400
    assert admin.post(url, {"admissibility": "PEUT-ETRE"}, format="json").status_code == 400
    assert admin.post(url, {**body, "inconnu": 1}, format="json").status_code == 400


def test_partner_decision_rules(send, as_role, commit):
    ok(send(PARTNER, partner_payload()), 201)
    p = PartnerApplication.objects.get()
    admin, _ = as_role("ADMIN")
    url = f"{API}/admin/partenaires-sponsors/{p.id}/decision"
    assert admin.post(url, {"admissibility": "RECEVABLE", "conflictBlocking": True}, format="json").status_code == 400
    assert admin.post(url, {"admissibility": "AJOURNEE", "reputationCheck": "RESERVES"}, format="json").status_code == 400
    mail.outbox.clear()
    data = ok(
        commit(
            admin.post,
            url,
            {
                "admissibility": "RECEVABLE",
                "engagementConfirmed": "SPONSOR",
                "reputationCheck": "RESERVES",
                "reputationReserves": "Article de presse de 2019 à vérifier.",
                "conflictBlocking": False,
                "followUp": "Convention de sponsoring à préparer.",
            },
            format="json",
        )
    )
    assert data["engagementConfirmed"] == "SPONSOR" and data["conflictBlocking"] is False
    assert len(mail.outbox) == 1 and "recevable" in mail.outbox[0].body and "presse" not in mail.outbox[0].body
    assert AuditLog.objects.filter(action="contact.partner.decide").count() == 1


def test_list_filters_and_csv(send, as_role):
    ok(send(CONTRIB, contribution_payload()), 201)
    ok(send(CONTRIB, contribution_payload(contributorType="PARTICULIER", fullName="=HYPERLINK()", allocation="EAH")), 201)
    admin, _ = as_role("ADMIN")
    url = f"{API}/admin/contributeurs-sante"
    assert len(ok(admin.get(url))) == 2
    assert [r["contributorType"] for r in ok(admin.get(url, {"contributorType": "PARTICULIER"}))] == ["PARTICULIER"]
    assert len(ok(admin.get(url, {"admissibility": "EN_ATTENTE"}))) == 2
    assert ok(admin.get(url, {"admissibility": "RECEVABLE"})) == []
    assert len(ok(admin.get(url, {"q": "hyperlink"}))) == 1
    assert len(ok(admin.get(url, {"allocation": "EAH"}))) == 1
    export = admin.get(f"{url}/export")
    content = export.content.decode("utf-8-sig")
    assert export["Content-Type"].startswith("text/csv") and content.startswith("N° de dossier;Date;Source")
    assert "'=HYPERLINK()" in content and "Lutte antipaludique" in content


# --- Attestation de don ----------------------------------------------------------------------------------------------


def test_attestation_is_an_official_document_without_public_amount(send, as_role, client, commit):
    ok(send(CONTRIB, contribution_payload(amount="1234.50")), 201)
    c = HealthContribution.objects.get()
    admin, admin_user = as_role("ADMIN")
    url = f"{API}/admin/contributeurs-sante/{c.id}/attestation"
    assert admin.post(url).status_code == 400  # dossier pas encore recevable
    ok(admin.post(f"{API}/admin/contributeurs-sante/{c.id}/decision", {"admissibility": "RECEVABLE"}, format="json"))
    mail.outbox.clear()
    data = ok(commit(admin.post, url), 201)
    assert data["attestationIssued"] == "OUI" and data["attestationSummary"]["number"].startswith("GCL-ATT-")
    doc = OfficialDocument.objects.get(kind="ATTESTATION_DON")
    assert doc.holder_name == "Mbuyi Kabasele" and doc.holder_id == admin_user.id  # contributeur sans compte
    assert doc.metadata["montant"] == "1234.5" and doc.metadata["devise"] == "USD"
    public = official.public_view(official.find_by_code(doc.verification_code))
    assert "1234" not in str(public) and public["title"] == "Attestation de don"
    assert admin.post(url).status_code == 409  # une seule attestation par dossier

    (ack,) = mail.outbox
    assert ack.to == ["mbuyi@example.be"] and doc.verification_code in ack.body
    link = next(word for word in ack.body.split() if "/attestation?jeton=" in word)
    pdf = client.get(link.split("generationcontenulocal.cd")[-1].replace("http://localhost:3000", ""))
    assert pdf.status_code == 200 and pdf.content.startswith(b"%PDF")
    assert client.get(f"{CONTRIB}/attestation", {"jeton": "faux"}).status_code == 404


def test_attestation_holder_is_existing_account(send, as_role, make_user):
    user = make_user("STUDENT", email="mbuyi@example.be")
    ok(send(CONTRIB, contribution_payload()), 201)
    c = HealthContribution.objects.get()
    admin, _ = as_role("ADMIN")
    ok(admin.post(f"{API}/admin/contributeurs-sante/{c.id}/decision", {"admissibility": "RECEVABLE"}, format="json"))
    ok(admin.post(f"{API}/admin/contributeurs-sante/{c.id}/attestation"), 201)
    assert OfficialDocument.objects.get(kind="ATTESTATION_DON").holder_id == user.id


# --- Liste publique ---------------------------------------------------------------------------------------------------


def test_public_list_only_consenting_and_admissible(send, client, as_role):
    ok(send(CONTRIB, contribution_payload(fullName="Consent Oui")), 201)
    ok(send(CONTRIB, contribution_payload(fullName="Anonyme", publicListing=False)), 201)
    ok(send(CONTRIB, contribution_payload(fullName="Pas examiné")), 201)
    admin, _ = as_role("ADMIN")
    for c in HealthContribution.objects.exclude(full_name="Pas examiné"):
        ok(admin.post(f"{API}/admin/contributeurs-sante/{c.id}/decision", {"admissibility": "RECEVABLE"}, format="json"))
    rows = ok(client.get(f"{CONTRIB}/contributeurs"))
    assert rows == [{"name": "Consent Oui", "year": timezone.localdate().year}]


# --- Pieces jointes par lien signe ------------------------------------------------------------------------------------


def test_pieces_requested_by_admin_and_uploaded_by_link(send, as_role, client, object_storage, commit):
    ok(send(PARTNER, partner_payload()), 201)
    p = PartnerApplication.objects.get()
    admin, admin_user = as_role("ADMIN")
    mail.outbox.clear()
    with_commit = commit(admin.post, f"{API}/admin/partenaires-sponsors/{p.id}/demande-pieces", {"message": "Merci."}, format="json")
    ok(with_commit)
    (link_mail,) = mail.outbox
    assert "Curriculum vitae ou présentation institutionnelle" in link_mail.body
    token = link_mail.body.split("jeton=")[1].split()[0]

    status = ok(client.get(f"{API}/formulaires/pieces", {"jeton": token}))
    assert status["reference"] == p.reference and [c["code"] for c in status["categories"]] == ["CV_PRESENTATION", "STATUTS", "REFERENCES"]
    from django.core.files.uploadedfile import SimpleUploadedFile

    upload = SimpleUploadedFile("cv.pdf", make_pdf(), content_type="application/pdf")
    status = ok(client.post(f"{API}/formulaires/pieces", {"jeton": token, "categorie": "CV_PRESENTATION", "file": upload}), 201)
    assert status["uploaded"][0]["category"] == "CV_PRESENTATION"
    attachment = SupportAttachment.objects.get()
    assert attachment.partner_id == p.id and attachment.document.owner_id == admin_user.id
    assert attachment.document.confidentiality == "CONFIDENTIAL"
    bad = SimpleUploadedFile("x.pdf", make_pdf(), content_type="application/pdf")
    assert client.post(f"{API}/formulaires/pieces", {"jeton": token, "categorie": "PIECE_IDENTITE", "file": bad}).status_code == 400
    detail = ok(admin.get(f"{API}/admin/partenaires-sponsors/{p.id}"))
    assert detail["attachments"][0]["originalName"] == "cv.pdf"

    # Une nouvelle demande invalide l'ancien lien.
    ok(admin.post(f"{API}/admin/partenaires-sponsors/{p.id}/demande-pieces", {}, format="json"))
    assert client.get(f"{API}/formulaires/pieces", {"jeton": token}).status_code == 404
    assert client.get(f"{API}/formulaires/pieces", {"jeton": "invalide-0000"}).status_code == 404


def test_admin_can_add_piece(send, as_role, object_storage):
    from django.core.files.uploadedfile import SimpleUploadedFile

    ok(send(CONTRIB, contribution_payload()), 201)
    c = HealthContribution.objects.get()
    admin, _ = as_role("ADMIN")
    upload = SimpleUploadedFile("rccm.pdf", make_pdf(), content_type="application/pdf")
    data = ok(admin.post(f"{API}/admin/contributeurs-sante/{c.id}/pieces", {"categorie": "PIECE_IDENTITE", "file": upload}), 201)
    assert data["channel"] == "ADMIN" and data["category"] == "PIECE_IDENTITE"


# --- Conservation -----------------------------------------------------------------------------------------------------


def test_support_retention_purge(send, as_role, object_storage):
    from django.core.files.uploadedfile import SimpleUploadedFile

    ok(send(CONTRIB, contribution_payload(fullName="Ancien")), 201)
    ok(send(CONTRIB, contribution_payload(fullName="Retenu")), 201)
    ok(send(PARTNER, partner_payload()), 201)
    admin, _ = as_role("ADMIN")
    old = HealthContribution.objects.get(full_name="Ancien")
    upload = SimpleUploadedFile("id.pdf", make_pdf(), content_type="application/pdf")
    ok(admin.post(f"{API}/admin/contributeurs-sante/{old.id}/pieces", {"categorie": "PIECE_IDENTITE", "file": upload}), 201)
    kept = HealthContribution.objects.get(full_name="Retenu")
    ok(admin.post(f"{API}/admin/contributeurs-sante/{kept.id}/decision", {"admissibility": "RECEVABLE"}, format="json"))
    three_years = timezone.now() - timedelta(days=3 * 365)
    HealthContribution.objects.update(last_activity_at=three_years)
    PartnerApplication.objects.update(last_activity_at=three_years)

    assert tasks.support_retention_purge() == {"contributions": 1, "partners": 1}
    old.refresh_from_db()
    assert old.anonymized_at and old.email == "" and old.full_name == "" and old.amount == Decimal("250.00")
    assert SupportAttachment.objects.count() == 0 and Document.objects.count() == 0
    p = PartnerApplication.objects.get()
    assert p.payment_details_encrypted == "" and p.account_last4 == "" and p.email == ""
    kept.refresh_from_db()
    assert kept.anonymized_at is None  # recevable : conserve 10 ans
    assert tasks.support_retention_purge() == {"contributions": 0, "partners": 0}


def test_routing_rows_and_beat_schedule():
    from config.celery import app

    codes = {code for scope, code, _ in __import__("contact.catalog", fromlist=["x"]).routing_catalog() if scope == "FORM"}
    assert {"CONTRIBUTION_SANTE", "PARTENAIRE_SPONSOR"} <= codes
    assert "contact.tasks.support_retention_purge" in {entry["task"] for entry in app.conf.beat_schedule.values()}
    assert services.fake_reference("FE-PART").startswith("FE-PART-")
