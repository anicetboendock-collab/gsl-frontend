"""
Donnees de demonstration de l'integration du 6 novembre 2026 :

- registre des documents de reference (Note technique GCL-NT-2026-01, Manifeste GCL-MAN-2026-01) ;
- deux signatures du Manifeste confirmees et EN ATTENTE de validation, libellees « (démonstration) », pour montrer
  l'ecran de validation de l'administration. Aucune n'est validee : la liste publique des signataires ne montre
  jamais de signataire fictif. Supprimees par `seed_demo --reset-demo` (`is_demo`).

Le compte de l'Economiste en chef (economiste@gcl.demo.cd, MFA et secret TOTP documentes) est cree avec les autres
comptes internes (`core.demo.internal_accounts`).
"""

from django.utils import timezone

from core.crypto import encrypt_text
from documents import reference_documents
from manifeste.models import ManifestoSignature, SignatureCategory, SignatureStatus
from manifeste.services import email_hash

DEMO_SIGNATURES = (
    {
        "full_name": "Signataire citoyen",
        "quality": "Ingénieur process (démonstration)",
        "organisation": "",
        "category": SignatureCategory.CITOYEN,
        "province": "Haut-Katanga",
        "email": "signature.citoyen@gcl.demo.cd",
    },
    {
        # MPME de demonstration du Parcours MPME : son Attestation GCL est rapprochee automatiquement (meme courriel).
        "full_name": "Gérance de l'Atelier Mécanique Tshikala",
        "quality": "Gérant (démonstration)",
        "organisation": "Atelier Mecanique Tshikala SARL",
        "category": SignatureCategory.MPME_ATTESTATION,
        "province": "Haut-Katanga",
        "email": "contact@tshikala-mecanique.demo.cd",
    },
)


def seed_manifeste(log) -> None:
    log("Seed: documents de reference (GCL-NT-2026-01, GCL-MAN-2026-01) et signatures du Manifeste (démonstration)...")
    for ref, state in reference_documents.load().items():
        log(f"  -> {ref} : {state}")
    now = timezone.now()
    for row in DEMO_SIGNATURES:
        digest = email_hash(row["email"])
        if ManifestoSignature.objects.filter(email_hash=digest).exists():
            continue
        ManifestoSignature.objects.create(
            full_name=row["full_name"],
            quality=row["quality"],
            organisation=row["organisation"],
            category=row["category"],
            province=row["province"],
            email_encrypted=encrypt_text(row["email"]),
            phone_encrypted=encrypt_text("+243 000 000 000"),
            email_hash=digest,
            status=SignatureStatus.CONFIRMED,
            consents_at=now,
            confirmed_at=now,
            is_demo=True,
        )
    log("  -> 2 signatures confirmées en attente de validation (/admin/manifeste)")
