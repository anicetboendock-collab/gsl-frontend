"""
Export au format Beneficial Ownership Data Standard (BODS 0.4, Open Ownership) d'une version de declaration
(Partie F §13, « Interoperabilite » ; reglement Art. 27).

Reserve au Responsable du Registre et journalise : il ne sert qu'a alimenter un futur registre officiel, avec le
consentement des personnes ou lorsque la loi l'exige. Les numeros de pieces d'identite et les coordonnees ne sont
pas exportes ; les personnes marquees « prete-nom etabli » portent une annotation.
"""

import uuid

from django.utils import timezone

from ownership_registry import engine, structure

NAMESPACE = uuid.UUID("5b0f8d3c-6c1d-4c7e-9a43-7f0e5a1b2c3d")
PUBLISHER = {"name": "Incubateur Génération Contenu Local (Registre GCL de la propriété réelle, outil privé du Programme)"}


def _sid(*parts) -> str:
    return str(uuid.uuid5(NAMESPACE, "|".join(str(p) for p in parts)))


def _share(value) -> dict:
    v = float(engine.q2(value))
    return {"exact": v, "minimum": v, "maximum": v}


def export(declaration) -> dict:
    date = (declaration.decided_at or declaration.submitted_at or timezone.now()).date().isoformat()
    source = {
        "type": ["selfDeclaration", "verified"] if declaration.outcome else ["selfDeclaration"],
        "description": "Registre GCL de la propriété réelle des MPME",
    }
    publication = {"publicationDate": timezone.localdate().isoformat(), "bodsVersion": "0.4", "publisher": PUBLISHER}
    statements, ids = [], {}
    for e in declaration.entities.all():
        sid = _sid("entity", declaration.id, e.id)
        ids[str(e.id)] = sid
        record = {
            "entityType": {"type": "registeredEntity"},
            "name": e.name,
            "jurisdiction": {"code": e.country or "CD"},
            "identifiers": [
                {"id": e.registration_number, "scheme": "CD-RCCM" if e.country == "CD" else "", "schemeName": "Registre du commerce"}
            ]
            if e.registration_number
            else [],
        }
        statements.append(
            {
                "statementId": sid,
                "declarationSubject": ids.get(str(e.id)),
                "statementDate": date,
                "recordId": sid,
                "recordType": "entity",
                "recordDetails": record,
                "publicationDetails": publication,
                "source": source,
            }
        )
    for p in declaration.persons.all():
        sid = _sid("person", declaration.id, p.id)
        ids[str(p.id)] = sid
        record = {
            "personType": "knownPerson",
            "names": [{"type": "legal", "fullName": p.full_name, "familyName": p.last_name, "givenName": p.first_name}],
            "nationalities": [{"code": n} for n in p.nationalities or []],
            "birthDate": p.birth_date.isoformat() if p.birth_date else None,
            "politicalExposure": {
                "status": "isPep" if p.is_pep else "notPep" if p.is_pep is False else "unknown",
                "details": [{"reason": p.pep_function}] if p.is_pep else [],
            },
        }
        annotations = (
            [{"motivation": "commenting", "description": "Prête-nom établi par la Cellule de vérification : parts exclues des indicateurs."}]
            if p.nominee_established
            else []
        )
        statements.append(
            {
                "statementId": sid,
                "statementDate": date,
                "recordId": sid,
                "recordType": "person",
                "recordDetails": {k: v for k, v in record.items() if v is not None},
                "publicationDetails": publication,
                "source": source,
                "annotations": annotations,
            }
        )
    for h in declaration.holdings.all():
        holder = str(h.holder_person_id or h.holder_entity_id)
        sid = _sid("relationship", declaration.id, h.id)
        interests = [
            {
                "type": "shareholding",
                "directOrIndirect": "direct",
                "beneficialOwnershipOrControl": bool(h.holder_person_id),
                "share": _share(h.capital_pct),
                "startDate": h.start_date.isoformat() if h.start_date else None,
            },
            {
                "type": "votingRights",
                "directOrIndirect": "direct",
                "beneficialOwnershipOrControl": bool(h.holder_person_id),
                "share": _share(h.votes_pct),
            },
        ]
        statements.append(
            {
                "statementId": sid,
                "statementDate": date,
                "recordId": sid,
                "recordType": "relationship",
                "recordDetails": {
                    "isComponent": False,
                    "subject": ids[str(h.held_entity_id)],
                    "interestedParty": ids[holder],
                    "interests": [{k: v for k, v in i.items() if v is not None} for i in interests],
                },
                "publicationDetails": publication,
                "source": source,
            }
        )
    for c in declaration.other_controls.exclude(beneficiary=None):
        subject = structure.subject_of(declaration)
        sid = _sid("control", declaration.id, c.id)
        statements.append(
            {
                "statementId": sid,
                "statementDate": date,
                "recordId": sid,
                "recordType": "relationship",
                "recordDetails": {
                    "isComponent": False,
                    "subject": ids[str(subject.id)],
                    "interestedParty": ids[str(c.beneficiary_id)],
                    "interests": [{"type": "otherInfluenceOrControl", "details": c.get_kind_display(), "beneficialOwnershipOrControl": True}],
                },
                "publicationDetails": publication,
                "source": source,
            }
        )
    return {"bodsVersion": "0.4", "statements": statements}
