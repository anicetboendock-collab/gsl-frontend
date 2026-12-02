"""
Vérification publique d'un PDF du module Documents par son QR code (note GCL-SITE-2026-11-DOC, chapitre 7.2).

Adresse : /verifier/{reference}/{version}/{code}, où {code} est formé des 10 premiers caractères de l'empreinte SHA-256
du PDF déposé. Réponse sans connexion et sans le contenu : jamais le texte, jamais le titre d'un document non public.
"""

from gestion_documentaire import references
from gestion_documentaire.models import FicheDocument, Niveau, Statut

CONTACT_ETHIQUE = "ethique@generationcontenulocal.cd"
EN_VIGUEUR, REMPLACE, ABROGE, PROJET, NON_RECONNU = "EN_VIGUEUR", "REMPLACE", "ABROGE", "PROJET", "NON_RECONNU"


def _non_reconnu() -> dict:
    return {
        "resultat": NON_RECONNU,
        "message": f"Document non reconnu : ne vous y fiez pas et signalez-le à {CONTACT_ETHIQUE}.",
        "contact": CONTACT_ETHIQUE,
    }


def verifier(reference: str, numero: str, code: str) -> dict:
    code = (code or "").strip().lower()
    fiche = FicheDocument.objects.filter(reference=references.normaliser(reference)).first()
    if fiche is None or len(code) != 10:
        return _non_reconnu()
    version = fiche.versions.select_related("remplacee_par").filter(numero=references.normaliser_version(numero)).first()
    # Un brouillon ne porte pas de QR code : il n'est jamais reconnu.
    if version is None or version.statut == Statut.BROUILLON or version.code_verification.lower() != code:
        return _non_reconnu()
    base = {
        "reference": fiche.reference,
        "version": version.numero,
        "titre": fiche.titre if fiche.niveau == Niveau.PUBLIC else None,
        "date_adoption": version.date_adoption.isoformat() if version.date_adoption else None,
    }
    if version.statut == Statut.ADOPTE:
        return {**base, "resultat": EN_VIGUEUR, "message": "Document authentique : version en vigueur."}
    if version.statut == Statut.REMPLACE:
        suivante = version.remplacee_par
        if suivante is None:
            return {**base, "resultat": REMPLACE, "message": "Document authentique : remplacé par une version plus récente."}
        date = f" du {suivante.date_adoption:%d/%m/%Y}" if suivante.date_adoption else ""
        return {
            **base,
            "resultat": REMPLACE,
            "message": f"Document authentique : remplacé par la version {suivante.numero}{date}.",
            "remplacee_par": {
                "version": suivante.numero,
                "date_adoption": suivante.date_adoption.isoformat() if suivante.date_adoption else None,
            },
        }
    if version.statut == Statut.ABROGE:
        return {**base, "resultat": ABROGE, "message": "Document authentique : abrogé, il n'est plus en vigueur."}
    return {**base, "resultat": PROJET, "message": "Document authentique : projet soumis à l'adoption, non adopté."}
