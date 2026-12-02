"""
Vues JSON du Registre selon le lecteur :

- `OWNER` (MPME declarante) : tout son dossier, controles, pieces, demandes, journal des consultations ;
- `INTERNAL` (Cellule, Responsable, Comite) : idem, plus l'instruction, la grille et l'historique interne ;
- `PRINCIPAL` (donneur d'ordres, apres engagement) : declaration complete en lecture seule, SANS numero de piece
  d'identite ni coordonnees ; les pieces d'identite ne sont jamais affichees : type et « vérifiée par la Cellule » ;
- fiche publique (Art. 20) : aucun nom de personne physique, aucune piece, aucune donnee d'identification.
"""

import datetime

from django.utils import timezone

from ownership_registry import controls, defaults, params, services, structure
from ownership_registry.models import (
    ATTESTATION_OUTCOMES,
    AlertSignal,
    Declaration,
    JournalEntry,
    Measure,
    MeasureKind,
    Nature,
    Outcome,
    PieceControl,
    RegistryCompany,
    Status,
    TextCode,
)


def _iso(value):
    return value.isoformat() if value else None


def _label(enum, value):
    return enum(value).label if value else None


def text_json(code: str) -> dict:
    t = params.active_text(code)
    return {"id": str(t.id), "code": t.code, "version": t.version, "body": t.body, "provisional": t.provisional}


def sla(declaration: Declaration) -> dict:
    limit = params.integer("sla_business_days")
    elapsed = services.business_days_elapsed(declaration)
    return {
        "elapsed_business_days": elapsed,
        "limit": limit,
        "late": elapsed is not None and elapsed > limit and declaration.status != Status.DECISION_NOTIFIEE,
    }


def summary(d: Declaration) -> dict:
    company = d.company
    return {
        "id": str(d.id),
        "company_id": str(company.id),
        "company_name": d.company_data.get("name") or company.name,
        "file_number": company.file_number,
        "version": d.version,
        "nature": d.nature,
        "nature_label": Nature(d.nature).label,
        "status": d.status,
        "status_label": Status(d.status).label,
        "outcome": d.outcome or None,
        "outcome_label": _label(Outcome, d.outcome),
        "submitted_at": _iso(d.submitted_at),
        "decided_at": _iso(d.decided_at),
        "assigned_agent": {"id": str(d.assigned_agent_id), "name": d.assigned_agent.full_name} if d.assigned_agent_id else None,
        "pcr": str(d.indicator2_pcr) if d.indicator2_pcr is not None else None,
        "is_current": d.is_current,
        "is_example": company.is_example,
        "gcl_group": controls.has_gcl_group(d),
        "sla": sla(d),
    }


def _pieces(d: Declaration, viewer: str) -> list:
    out = []
    for p in d.pieces.filter(destroyed_at__isnull=True).select_related("person", "entity"):
        row = {
            "id": str(p.id),
            "kind": p.kind,
            "kind_label": defaults.PIECE_LABELS.get(p.kind, p.kind),
            "person_id": str(p.person_id) if p.person_id else None,
            "entity_id": str(p.entity_id) if p.entity_id else None,
            "fiscal_year": p.fiscal_year,
            "control_status": p.control_status,
            "control_label": PieceControl(p.control_status).label,
        }
        if viewer == "PRINCIPAL":
            if p.kind in defaults.IDENTITY_KINDS:
                row = {
                    "kind": p.kind,
                    "kind_label": "Pièce d'identité",
                    "person_id": row["person_id"],
                    "mention": "vérifiée par la Cellule" if p.control_status == PieceControl.CONFORME else "en cours de vérification",
                }
            else:
                row = {"kind": p.kind, "kind_label": row["kind_label"], "control_label": row["control_label"]}
        else:
            row.update(
                {
                    "original_name": p.original_name,
                    "size_bytes": p.size_bytes,
                    "mime_type": p.mime_type,
                    "sha256": p.checksum_sha256,
                    "uploaded_at": _iso(p.uploaded_at),
                    "scan_status": p.scan_status,
                    "control_note": p.control_note,
                    "identity_storage": p.key_scope == "IDENTITE",
                }
            )
        out.append(row)
    return out


def _signatures(d: Declaration) -> list:
    return [
        {
            "id": str(s.id),
            "kind": s.signer_kind,
            "signer": s.signer_name,
            "text_version": s.text.version,
            "text_code": s.text.code,
            "document_hash": s.document_hash,
            "channel": s.channel,
            "signed_at": _iso(s.signed_at),
            "ip": s.ip_address,
        }
        for s in d.signatures.select_related("text")
    ]


def _signal_grid(d: Declaration) -> list:
    checks = {c.signal_id: c for c in d.signal_checks.all()}
    rows = []
    for s in AlertSignal.objects.filter(active=True):
        c = checks.get(s.code)
        rows.append(
            {
                "code": s.code,
                "label": s.label,
                "checks": s.checks,
                "automatic": s.automatic,
                "annex3": s.annex3,
                "checked": bool(c and c.checked),
                "auto_detected": bool(c and c.auto_detected),
                "auto_detail": c.auto_detail if c else "",
                "company_explanation": c.company_explanation if c else "",
                "appreciation": c.appreciation if c else "",
                "unappreciated": bool(c and c.checked and not c.appreciation.strip()),
            }
        )
    return rows


def consultations_for_company(company: RegistryCompany) -> list:
    """Journal des consultations visible par la MPME : qui, quand, motif ; hors transmissions sous discretion."""
    rows = JournalEntry.objects.filter(company_id=str(company.id), consultation=True, discreet=False).order_by("-sequence")[:200]
    return [
        {
            "at": _iso(r.created_at),
            "action": r.action,
            "label": {
                "consultation.viewed": "Consultation",
                "consultation.exported": "Export PDF",
                "transmission.exported": "Transmission à une autorité",
            }.get(r.action, r.action),
            "organisation": r.payload.get("organisation") or r.payload.get("authority"),
            "motive": r.payload.get("motive") or r.payload.get("reference"),
            "market": r.payload.get("market"),
        }
        for r in rows
    ]


def measures_json(company: RegistryCompany) -> list:
    return [
        {
            "id": str(m.id),
            "kind": m.kind,
            "kind_label": MeasureKind(m.kind).label,
            "step": m.step,
            "step_label": m.get_step_display(),
            "facts": m.facts,
            "facts_notified_at": _iso(m.facts_notified_at),
            "observations_deadline": _iso(m.observations_deadline),
            "observations": m.observations,
            "observations_at": _iso(m.observations_at),
            "applied": m.applied,
            "decision_motivation": m.decision_motivation,
            "decided_at": _iso(m.decided_at),
            "target_outcome": m.target_outcome or None,
            "exclusion_until": _iso(m.exclusion_until),
            "regularisation_deadline": _iso(m.regularisation_deadline),
        }
        for m in Measure.objects.filter(company=company)
    ]


def detail(d: Declaration, viewer: str) -> dict:
    principal = viewer == "PRINCIPAL"
    data = summary(d)
    data["content"] = structure.content(d, identity=not principal, contact=not principal)
    data["content"].pop("pieces", None)
    data["pieces"] = _pieces(d, viewer)
    data["computation"] = d.computation if d.status != Status.BROUILLON and d.status != Status.INCOMPLETE else controls.computation(d)
    data["reserve"] = {"text": d.reserve_text, "deadline": _iso(d.reserve_deadline)} if d.outcome == Outcome.VERIFIEE_RESERVES else None
    data["pep_mention"] = "vérification renforcée effectuée" if d.persons.filter(is_pep=True).exists() and d.outcome else None
    data["gcl_group_pct"] = (d.answers or {}).get("gclGroupPct")
    data["disclaimer"] = defaults.DISCLAIMER
    if principal:
        data.pop("assigned_agent", None)
        data.pop("sla", None)
        return data
    data["missing_items"] = d.missing_items
    data["signatures"] = _signatures(d)
    data["requests"] = [
        {
            "id": str(r.id),
            "kind": r.kind,
            "kind_label": r.get_kind_display(),
            "message": r.message,
            "due_date": _iso(r.due_date),
            "created_at": _iso(r.created_at),
            "answer": r.answer,
            "answered_at": _iso(r.answered_at),
        }
        for r in d.requests.all()
    ]
    data["decisions"] = [
        {
            "outcome": x.outcome,
            "outcome_label": Outcome(x.outcome).label,
            "motivation": x.motivation,
            "source": x.source,
            "reserve_deadline": _iso(x.reserve_deadline),
            "at": _iso(x.created_at),
        }
        for x in d.decisions.all()
    ]
    data["appeals"] = [
        {
            "id": str(a.id),
            "grounds": a.grounds,
            "filed_at": _iso(a.filed_at),
            "status": a.status,
            "outcome": a.outcome or None,
            "new_outcome": a.new_outcome or None,
            "motivation": a.motivation,
            "decided_at": _iso(a.decided_at),
            "measure_id": str(a.measure_id) if a.measure_id else None,
        }
        for a in d.appeals.all()
    ]
    data["history"] = [
        {"from": c.from_status, "to": c.to_status, "to_label": Status(c.to_status).label, "at": _iso(c.at), "note": c.note}
        for c in d.status_changes.all()
    ]
    if d.status in (Status.BROUILLON, Status.INCOMPLETE):
        data["controls"] = controls.evaluate(d)
        data["texts"] = {"declaration": text_json(TextCode.DECLARATION), "consent": text_json(TextCode.CONSENTEMENT)}
    data["appeal_deadline"] = None
    if d.status == Status.DECISION_NOTIFIEE and d.notified_at:
        data["appeal_deadline"] = _iso(timezone.localtime(d.notified_at).date() + datetime.timedelta(days=params.integer("appeal_days")))
    if viewer == "INTERNAL":
        instruction = getattr(d, "instruction", None)
        data["instruction"] = (
            {
                "interview_report": instruction.interview_report,
                "visit_report": instruction.visit_report,
                "documentary_review": instruction.documentary_review,
                "cross_checks": instruction.cross_checks,
                "proposal": instruction.proposal or None,
                "proposal_label": _label(Outcome, instruction.proposal),
                "proposal_motivation": instruction.proposal_motivation,
                "proposal_reserve_deadline": _iso(instruction.proposal_reserve_deadline),
                "proposed_by": str(instruction.proposed_by_id) if instruction.proposed_by_id else None,
                "proposed_at": _iso(instruction.proposed_at),
            }
            if instruction
            else None
        )
        data["signals"] = _signal_grid(d)
        data["sector_override"] = {"code": d.sector_override_code, "reason": d.sector_override_reason} if d.sector_override_code else None
        data["live_signals"] = controls.evaluate(d)["signals"] if d.status in (Status.EN_INSTRUCTION, Status.EN_ATTENTE) else None
        data["measures"] = measures_json(d.company)
        data["consultations"] = consultations_for_company(d.company)
    return data


def public_fiche(company: RegistryCompany) -> dict:
    """Fiche publique (Art. 20) : denomination, RCCM, secteur, statut et date, PCR, mention GCL Group SAS. Rien d'autre."""
    d = services.current_declaration(company)
    threshold = params.threshold_for(company.sector_code)
    status = Outcome(d.outcome).label if d and d.outcome else "Non vérifiée"
    if company.suspended_at:
        status = "Attestation GCL suspendue"
    return {
        "name": company.name,
        "rccm": company.rccm,
        "sector": threshold.label if threshold else None,
        "status": status,
        "verified_on": _iso(timezone.localtime(d.decided_at).date()) if d and d.decided_at else None,
        "pcr": str(d.indicator2_pcr) if d and d.indicator2_pcr is not None else None,
        "pcr_display": (f"{d.indicator2_pcr:.2f}".replace(".", ",") + " %") if d and d.indicator2_pcr is not None else None,
        "gcl_group_participation": bool(d and controls.has_gcl_group(d)),
        "disclaimer": defaults.DISCLAIMER,
        "private_tool_note": defaults.PRIVATE_TOOL_NOTE,
    }


def card(company: RegistryCompany | None) -> dict:
    """Carte « Propriété réelle » du tableau de bord MPME : statut, prochaine echeance, action attendue."""
    if company is None:
        return {
            "status": "AUCUNE",
            "message": "Aucune déclaration des bénéficiaires effectifs : commencez votre déclaration.",
            "action": "Commencer ma déclaration",
            "next_deadline": None,
        }
    current = services.current_declaration(company)
    pending = services.open_declaration(company)
    if pending and pending.status in (Status.BROUILLON, Status.INCOMPLETE):
        msg = (
            "Votre déclaration est incomplète : complétez-la puis déposez-la."
            if pending.status == Status.INCOMPLETE
            else "Votre déclaration est en brouillon : terminez-la et recueillez les signatures."
        )
        return {
            "status": pending.status,
            "status_label": Status(pending.status).label,
            "message": msg,
            "action": "Reprendre ma déclaration",
            "next_deadline": None,
            "declaration_id": str(pending.id),
        }
    if pending:
        msg = {
            Status.EN_ATTENTE: "La Cellule attend des pièces ou des explications de votre part.",
        }.get(pending.status, "Votre déclaration est en cours d'instruction par la Cellule de vérification.")
        return {
            "status": pending.status,
            "status_label": Status(pending.status).label,
            "message": msg,
            "action": "Répondre" if pending.status == Status.EN_ATTENTE else "Suivre mon dossier",
            "next_deadline": None,
            "declaration_id": str(pending.id),
        }
    if current is None:
        return {
            "status": "AUCUNE",
            "message": "Aucune déclaration des bénéficiaires effectifs : commencez votre déclaration.",
            "action": "Commencer ma déclaration",
            "next_deadline": None,
        }
    nxt = min([x for x in (company.next_annual_confirmation, company.renewal_due) if x], default=None)
    if current.outcome in ATTESTATION_OUTCOMES:
        what = "confirmation annuelle" if nxt == company.next_annual_confirmation else "déclaration de renouvellement"
        label = "vérifiée" if current.outcome == Outcome.VERIFIEE else "vérifiée avec réserves"
        msg = f"Votre déclaration est {label}." + (f" Prochaine {what} : {_date_long(nxt)}." if nxt else "")
        action = "Confirmer ma déclaration" if what == "confirmation annuelle" else "Renouveler ma déclaration"
    else:
        msg = f"Votre déclaration est « {Outcome(current.outcome).label} » : déposez une nouvelle déclaration ou formez un recours."
        action = "Voir la décision"
    if company.suspended_at:
        msg = "Votre Attestation GCL est suspendue par le Responsable du Registre. " + msg
    return {
        "status": current.status,
        "outcome": current.outcome,
        "outcome_label": Outcome(current.outcome).label,
        "message": msg,
        "action": action,
        "next_deadline": _iso(nxt),
        "declaration_id": str(current.id),
    }


MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"]


def _date_long(day) -> str:
    return f"{day.day} {MONTHS[day.month - 1]} {day.year}" if day else ""
