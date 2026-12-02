"""
Tableau de suivi en ligne et export au format du fichier 7 (`7_Tableau_Suivi_Validation_Cahiers_des_Charges_GCL.xlsx`)
(GCL-SPEC-VAL-2026-01 §7.6 ; GCL-SPEC-DASH-2026-01 §4.9 et §5 ; plan d'integration §1.3 et §6.2).

Une ligne par sujet, colonnes A a T du modele, dans le meme ordre et sous les memes en-tetes (`EN_TETES`), calculees
a partir des donnees de la plateforme (rien n'est saisi deux fois) :

- A a H, R : le sujet (import ou proposition) ; I : `referentiels.ACHETEURS_PAR_GUICHET` (un libelle par guichet) ;
- J, K : campagnes d'invitation (Lot 3b) et relances du Lot 1 ; L : premiere validation recue ;
- M : statut de validation (liste du modele) deduit du statut machine, de l'historique et des validations (Lot 1) ;
- N, O, P : validations du Lot 1 (bloc B q. 5, lettre d'interet signee, bloc E q. 14) ;
- Q : observations du responsable (`ObservationSuivi`) ; S : porteur retenu (saisi, sinon deduit de l'attribution) ;
- T : participation de l'entreprise (candidature d'entreprise du Lot 2b, CHIFFREE) : renseignee seulement pour le
  responsable du suivi, le comite technique et le coordonnateur (GCL-SPEC-VAL-2026-01 §10), vide pour les autres.

Donnees personnelles (Loi n° 20/017) : aucune coordonnee de personne n'est exportee ; la colonne J ne cite que des
noms d'organisations. Les modeles des autres lots sont lus en lecture seule et de facon defensive (`_model`).
"""

from __future__ import annotations

import csv
import io
from collections import defaultdict
from decimal import Decimal, InvalidOperation

from django.apps import apps
from django.db.models import Q
from django.utils import timezone

from core.errors import ForbiddenError
from core.permissions import AuthContext
from sujets import access, referentiels
from sujets.models import (
    CampagneStatut,
    InvitationCampagneStatut,
    NiveauInvestissement,
    ObservationSuivi,
    PorteurRetenu,
    Recueil,
    ResponsableGuichet,
    Sujet,
    SujetHistorique,
    SujetStatut,
)

TITRE = "Tableau de suivi de la validation des cahiers des charges par les entreprises : GCL-VAL-CDC-2026-01"
FEUILLE_SUIVI = "Suivi des validations"
FEUILLE_SYNTHESE = "Synthèse"

# En-tetes de la ligne 3 du modele, a l'identique (verifie par test contre le fichier 7).
EN_TETES = (
    "Code",
    "Sujet",
    "Recueil",
    "Guichet",
    "Province",
    "Niveau",
    "Apport de l'Incubateur (USD)",
    "Financement",
    "Acheteurs à consulter",
    "Entreprises consultées",
    "Date d'envoi",
    "Date de réponse",
    "Statut de validation",
    "Modifications demandées",
    "Lettre d'intérêt",
    "Engagement obtenu",
    "Observations",
    "Porteurs admis",
    "Porteur retenu",
    "Participation de l'entreprise (USD)",
)
CLES = (
    "code",
    "titre",
    "recueil",
    "guichet",
    "province",
    "niveau",
    "apport_usd",
    "financement",
    "acheteurs",
    "entreprises_consultees",
    "date_envoi",
    "date_reponse",
    "statut_validation",
    "modifications_demandees",
    "lettre_interet",
    "engagement_obtenu",
    "observations",
    "porteurs_admis",
    "porteur_retenu",
    "participation_usd",
)
LARGEURS = (13, 48, 24, 11, 16, 9, 12, 22, 32, 26, 12, 12, 22, 30, 10, 24, 24, 40, 24, 14)

# Colonne M : liste de validation du modele (code API -> libelle exact).
STATUTS_SUIVI = {
    "VALIDE": "Validé",
    "VALIDE_MODIFICATIONS": "Validé avec modifications",
    "VALIDE_PROGRAMME": "Validé par le Programme",
    "NON_CONFIRME": "Non confirmé",
    "A_VALIDER": "À valider",
}
STATUTS_VALIDES = ("Validé", "Validé avec modifications", "Validé par le Programme")
PORTEURS_ENTREPRISE = ("MPME", "Start-up", "Binôme entreprise-étudiant")
OUI_NON = ("Oui", "Non")

FINANCEMENT_INITIAL = "Financé et ouvert dès validation"
STATUTS_FINANCES = (SujetStatut.OUVERT, SujetStatut.ATTRIBUE, SujetStatut.EN_COURS, SujetStatut.TERMINE)
RECUEIL_LIBELLES = {
    Recueil.R189: "Recueil des 189 sujets",
    Recueil.R275: "Recueil complémentaire (275)",
    Recueil.PROPOSITION: "Sujet proposé en ligne",
}
NIVEAU_LIBELLES = {NiveauInvestissement.LEGER: "léger", NiveauInvestissement.MOYEN: "moyen", NiveauInvestissement.LOURD: "lourd"}
# Engagements du bloc E (q. 14), libelles courts du tableau (exemple du modele : « Essais sur site »).
ENGAGEMENTS = {
    "ESSAIS_SITE": "Essais sur site",
    "DONNEES_ECHANTILLONS": "Données techniques ou échantillons",
    "TUTEUR": "Tuteur industriel",
    "LETTRE_INTERET": "Lettre d'intérêt",
    "PARRAINAGE_COFINANCEMENT": "Parrainage ou cofinancement",
    "CO_INCUBATION": "Co-incubation",
    "COMMANDE_ESSAI": "Commande d'essai",
}
# Ordre des guichets de la feuille « Synthèse » du modele (lignes 13 a 25).
GUICHETS_SYNTHESE = ("MVCS", "BLAS", "GIC", "RAIT", "HGTT", "CEIDA", "DFIC", "ATRC", "HCRC", "SMAP", "SECE", "DSEC", "Transversal")
MAX_NOMS_CONSULTES = 5


def _model(name: str):
    """Modele d'un autre lot s'il est installe (lecture defensive), sinon None."""
    try:
        return apps.get_model("sujets", name)
    except LookupError:
        return None


def guichet_libelle(code: str) -> str:
    return "Transversal" if code == referentiels.TRANSVERSAL else code


def recueil_libelle(sujet: Sujet) -> str:
    label = RECUEIL_LIBELLES.get(sujet.recueil, sujet.recueil_libelle or sujet.recueil)
    return f"{label} + Lot 5 détaillé" if sujet.recueil == Recueil.R189 and sujet.lot5_detaille else label


def financement(statut: str) -> str:
    if statut in STATUTS_FINANCES:
        return "Financé et ouvert"
    if statut == SujetStatut.OUVERTURE_PROGRAMMEE:
        return "Ouverture prévue sur l'exercice suivant"
    return FINANCEMENT_INITIAL


# --- Perimetre ----------------------------------------------------------------------------------------------------


def can_read_all(auth: AuthContext | None) -> bool:
    return any(access.has(auth, p) for p in (access.MANAGE, access.READ_ALL, access.COMMITTEE))


def scoped_queryset(auth: AuthContext | None):
    """Administration, coordination, comite : tous les sujets ; responsable de suivi : les sujets de ses guichets."""
    if can_read_all(auth):
        return Sujet.objects.all()
    if access.has(auth, access.OFFICER):
        from sujets.routing import guichets_suivis

        return Sujet.objects.filter(Q(guichet_id__in=guichets_suivis(auth)) | Q(responsable_override_id=auth.user_id))
    raise ForbiddenError("Tableau de suivi réservé au personnel de l'Incubateur.")


def can_read_confidential(auth: AuthContext | None) -> bool:
    """Colonne T (participation) : responsable du suivi, comite technique, coordonnateur (doc 2 §10)."""
    return bool(auth) and bool({"FOLLOWUP_OFFICER", "TECH_COMMITTEE", "COORDINATOR"} & set(auth.roles))


def filtrer(qs, params) -> object:
    p = params
    if p.get("q"):
        term = p["q"].strip()[:100]
        qs = qs.filter(Q(code__icontains=term) | Q(version_courante__titre__icontains=term))
    if p.get("guichet"):
        code = p["guichet"].upper()
        if code == referentiels.TRANSVERSAL:
            qs = qs.filter(guichet_code=code)
        else:
            qs = qs.filter(guichet__code=code if code.startswith("GCL-") else f"GCL-{code}")
    if p.get("guichetCode"):
        qs = qs.filter(guichet_code=p["guichetCode"].upper())
    if p.get("province"):
        province = "" if p["province"] == referentiels.TOUTES_PROVINCES else p["province"]
        qs = qs.filter(province=province)
    for param, field in (("niveau", "niveau"), ("recueil", "recueil"), ("statut", "statut"), ("phase", "phase")):
        if p.get(param):
            qs = qs.filter(**{field: p[param]})
    if p.get("responsable"):
        uid = p["responsable"]
        guichets = ResponsableGuichet.objects.filter(user_id=uid).values_list("guichet_id", flat=True)
        qs = qs.filter(Q(responsable_override_id=uid) | Q(responsable_override__isnull=True, guichet_id__in=list(guichets)))
    return qs


# --- Calcul des lignes ----------------------------------------------------------------------------------------------


def _merge_reponses(validation) -> dict:
    merged = dict(validation.reponses or {})
    for complement in validation.complements.all():
        merged.update(complement.reponses or {})
    return merged


def _derniere_decision(validation):
    rows = sorted(validation.verifications.all(), key=lambda r: r.cree_le)
    return rows[-1].decision if rows else None


def _validations_par_sujet(ids) -> dict:
    """Validations du Lot 1 (non remplacees, non rejetees), avec leur statut de verification et leurs reponses."""
    Validation = _model("Validation")
    if Validation is None:
        return {}
    LettreInteret = _model("LettreInteret")
    lettres = set(LettreInteret.objects.filter(validation__sujet_id__in=ids).values_list("validation_id", flat=True)) if LettreInteret else set()
    rows = Validation.objects.filter(sujet_id__in=ids).prefetch_related("verifications", "complements").order_by("cree_le")
    by_sujet: dict = defaultdict(list)
    for v in rows:
        by_sujet[v.sujet_id].append(v)
    result = {}
    for sujet_id, items in by_sujet.items():
        remplacees = {v.remplace_id for v in items if v.remplace_id}
        actives = []
        for v in items:
            decision = _derniere_decision(v)
            if v.id in remplacees or decision == "REJETEE":
                continue
            actives.append({"v": v, "decision": decision, "reponses": _merge_reponses(v), "lettre": v.id in lettres})
        result[sujet_id] = {"toutes": items, "actives": actives, "lettre": any(v.id in lettres for v in items)}
    return result


POSITIFS = ("VALIDE", "VALIDE_AVEC_MODIFICATIONS", "ACCORDEE")


def statut_suivi(sujet: Sujet, validations: dict | None, programme: bool) -> str:
    """Colonne M (plan §5.1) : code de `STATUTS_SUIVI`."""
    statut = sujet.statut
    if statut == SujetStatut.VALIDE_PROGRAMME or (programme and statut in (*STATUTS_FINANCES, SujetStatut.OUVERTURE_PROGRAMMEE)):
        return "VALIDE_PROGRAMME"
    if statut == SujetStatut.NON_CONFIRME:
        return "NON_CONFIRME"
    if statut == SujetStatut.A_MODIFIER:
        return "VALIDE_MODIFICATIONS"
    if statut in (SujetStatut.VALIDE, SujetStatut.OUVERTURE_PROGRAMMEE, *STATUTS_FINANCES):
        confirmees = [a for a in (validations or {}).get("actives", []) if a["decision"] == "CONFIRMEE" and a["v"].avis in POSITIFS]
        if any(a["v"].avis == "VALIDE_AVEC_MODIFICATIONS" for a in confirmees):
            return "VALIDE_MODIFICATIONS"
        return "VALIDE"
    return "A_VALIDER"


def _date(value) -> str:
    return timezone.localtime(value).date().isoformat() if value else ""


def _consultations(ids) -> tuple[dict, dict]:
    """Par sujet : organisations invitees (campagnes envoyees) et date du premier envoi (campagnes, relances du Lot 1)."""
    from sujets.campagnes import contact

    InvitationCampagne = _model("InvitationCampagne")
    noms: dict = defaultdict(list)
    premier: dict = {}
    if InvitationCampagne is not None:
        rows = (
            InvitationCampagne.objects.filter(
                campagne__sujets__id__in=ids, envoyee_le__isnull=False, campagne__statut__in=[CampagneStatut.ENVOYEE, CampagneStatut.ANNULEE]
            )
            .exclude(statut=InvitationCampagneStatut.OPPOSITION)
            .values_list("campagne__sujets__id", "id", "contact_chiffre", "envoyee_le")
        )
        cache: dict = {}
        for sujet_id, inv_id, blob, envoyee in rows:
            if inv_id not in cache:
                cache[inv_id] = contact(blob).get("organisation") or "Organisation non nommée"
            if cache[inv_id] not in noms[sujet_id]:
                noms[sujet_id].append(cache[inv_id])
            if sujet_id not in premier or envoyee < premier[sujet_id]:
                premier[sujet_id] = envoyee
    RelanceValidation = _model("RelanceValidation")
    if RelanceValidation is not None:
        for sujet_id, cree in RelanceValidation.objects.filter(sujet_id__in=ids).values_list("sujet_id", "cree_le"):
            if sujet_id not in premier or cree < premier[sujet_id]:
                premier[sujet_id] = cree
    return noms, premier


def _entreprises_consultees(noms: list[str]) -> str:
    if not noms:
        return ""
    shown = ", ".join(noms[:MAX_NOMS_CONSULTES])
    more = len(noms) - MAX_NOMS_CONSULTES
    return f"{len(noms)} : {shown}" + (f" et {more} autre(s)" if more > 0 else "")


def _attributions(ids, confidentiel: bool) -> dict:
    """Candidature retenue (VALIDATED) : porteur deduit (S) et participation dechiffree (T, roles habilites)."""
    from applications.models import Application

    result: dict = {}
    rows = Application.objects.filter(sujet_id__in=ids, status="VALIDATED").order_by("created_at")
    CandidatureEntreprise = _model("CandidatureEntreprise")
    entreprises = {}
    if CandidatureEntreprise is not None:
        entreprises = {c.application_id: c for c in CandidatureEntreprise.objects.filter(sujet_id__in=ids)}
    for app in rows:
        if app.sujet_id in result:
            continue
        ce = entreprises.get(app.id)
        participation = None
        if ce is not None and confidentiel and ce.participation_montant_chiffre:
            from core.crypto import decrypt_text

            try:
                participation = Decimal(decrypt_text(ce.participation_montant_chiffre))
            except (InvalidOperation, ValueError):
                participation = None
        result[app.sujet_id] = {
            "porteur": PorteurRetenu.BINOME.label if ce is not None else PorteurRetenu.ETUDIANTS.label,
            "participation": participation,
        }
    return result


def _responsables(sujets) -> dict:
    by_guichet = {r.guichet_id: r.user for r in ResponsableGuichet.objects.select_related("user")}
    out = {}
    for s in sujets:
        user = s.responsable_override if s.responsable_override_id else by_guichet.get(s.guichet_id)
        out[s.id] = user
    return out


def lignes(qs, auth: AuthContext | None) -> list[dict]:
    """Lignes du tableau (cles `CLES`) et colonnes complementaires de l'ecran (etat, validations, responsable)."""
    sujets = list(qs.select_related("guichet", "version_courante", "responsable_override").order_by("code"))
    ids = [s.id for s in sujets]
    validations = _validations_par_sujet(ids)
    programme = set(
        SujetHistorique.objects.filter(sujet_id__in=ids, vers_statut=SujetStatut.VALIDE_PROGRAMME).values_list("sujet_id", flat=True)
    )
    observations = {o.sujet_id: o for o in ObservationSuivi.objects.filter(sujet_id__in=ids)}
    noms, premier = _consultations(ids)
    confidentiel = can_read_confidential(auth)
    attributions = _attributions(ids, confidentiel)
    responsables = _responsables(sujets)
    out = []
    for s in sujets:
        val = validations.get(s.id)
        actives = val["actives"] if val else []
        confirmees = [a for a in actives if a["decision"] == "CONFIRMEE" and a["v"].avis in POSITIFS]
        modifs = [a for a in actives if a["v"].avis == "VALIDE_AVEC_MODIFICATIONS"]
        engagements: list[str] = []
        for a in confirmees:
            for key in a["reponses"].get("q14") or []:
                label = ENGAGEMENTS.get(key, key)
                if label not in engagements:
                    engagements.append(label)
        obs = observations.get(s.id)
        attribution = attributions.get(s.id) or {}
        porteur = PorteurRetenu(obs.porteur_retenu).label if obs and obs.porteur_retenu else attribution.get("porteur", "")
        code_suivi = statut_suivi(s, val, s.id in programme)
        toutes = val["toutes"] if val else []
        responsable = responsables.get(s.id)
        version = s.version_courante
        out.append(
            {
                "code": s.code,
                "titre": version.titre if version else "",
                "recueil": recueil_libelle(s),
                "guichet": guichet_libelle(s.guichet_code),
                "province": s.province or referentiels.TOUTES_PROVINCES,
                "niveau": NIVEAU_LIBELLES.get(s.niveau, s.niveau),
                "apport_usd": s.apport_usd,
                "financement": financement(s.statut),
                "acheteurs": referentiels.ACHETEURS_PAR_GUICHET.get(s.guichet_code, ""),
                "entreprises_consultees": _entreprises_consultees(noms.get(s.id, [])),
                "date_envoi": _date(premier.get(s.id)),
                "date_reponse": _date(toutes[0].cree_le) if toutes else "",
                "statut_validation": STATUTS_SUIVI[code_suivi],
                "modifications_demandees": (modifs[-1]["reponses"].get("q5") or "") if modifs else "",
                "lettre_interet": ("Oui" if val["lettre"] else "Non") if toutes else "",
                "engagement_obtenu": ", ".join(engagements),
                "observations": obs.observations if obs else "",
                "porteurs_admis": version.porteurs_admis if version else "",
                "porteur_retenu": porteur,
                "participation_usd": attribution.get("participation"),
                # Colonnes de l'ecran (hors modele) : etat, validations obtenues ou requises, responsable.
                "statut_suivi": code_suivi,
                "statut": s.statut,
                "phase": s.phase,
                "publie": s.publie,
                "hors_ligne": s.hors_ligne,
                "guichet_suivi": s.guichet.code if s.guichet_id else None,
                "institution_requise": s.institution_requise,
                "validations_entreprise": sum(1 for a in confirmees if a["v"].type != "INSTITUTIONNELLE"),
                "validations_institution": sum(1 for a in confirmees if a["v"].type == "INSTITUTIONNELLE"),
                "validations_en_attente": sum(1 for a in actives if a["decision"] is None),
                "responsable_id": str(responsable.id) if responsable else None,
                "responsable": responsable.full_name if responsable else None,
            }
        )
    return out


# --- Synthese (feuille « Synthèse » du modele) ----------------------------------------------------------------------


def _part(n: int, d: int) -> float:
    return round(n / d, 4) if d else 0.0


def synthese(rows: list[dict], auth: AuthContext | None) -> dict:
    total = len(rows)
    par_statut = []
    for code, label in STATUTS_SUIVI.items():
        n = sum(1 for r in rows if r["statut_validation"] == label)
        par_statut.append({"statut": code, "libelle": label, "nombre": n, "part": _part(n, total)})
    counts = {p["statut"]: p["nombre"] for p in par_statut}
    valides = counts["VALIDE"] + counts["VALIDE_MODIFICATIONS"] + counts["VALIDE_PROGRAMME"]
    par_guichet = []
    for g in GUICHETS_SYNTHESE:
        sub = [r for r in rows if r["guichet"] == g]
        val = [r for r in sub if r["statut_validation"] in STATUTS_VALIDES]
        par_guichet.append(
            {
                "guichet": g,
                "cahiers": len(sub),
                "valides": len(val),
                "apport_engage_usd": sum(r["apport_usd"] for r in val),
                "apport_total_usd": sum(r["apport_usd"] for r in sub),
            }
        )
    confidentiel = can_read_confidential(auth)
    return {
        "par_statut": par_statut,
        "total": total,
        "part_validee_programme": _part(counts["VALIDE_PROGRAMME"], valides),
        "lettres_interet": sum(1 for r in rows if r["lettre_interet"] == "Oui"),
        "par_guichet": par_guichet,
        "totaux_guichets": {
            "cahiers": sum(x["cahiers"] for x in par_guichet),
            "valides": sum(x["valides"] for x in par_guichet),
            "apport_engage_usd": sum(x["apport_engage_usd"] for x in par_guichet),
            "apport_total_usd": sum(x["apport_total_usd"] for x in par_guichet),
        },
        "sujets_portes_entreprise": sum(1 for r in rows if r["porteur_retenu"] in PORTEURS_ENTREPRISE),
        "participation_convenue_usd": (str(sum((r["participation_usd"] or Decimal(0)) for r in rows)) if confidentiel else None),
        "portefeuilles": portefeuilles(rows),
    }


def portefeuilles(rows: list[dict]) -> list[dict]:
    """Doc 1 §4.9 : pour chaque responsable de suivi, son portefeuille de sujets et leur etat."""
    groups: dict = {}
    for r in rows:
        key = r["responsable_id"] or ""
        g = groups.setdefault(
            key,
            {
                "responsable_id": r["responsable_id"],
                "responsable": r["responsable"] or "Sans responsable affecté",
                "guichets": [],
                "sujets": 0,
                "apport_total_usd": 0,
                "par_statut": dict.fromkeys(STATUTS_SUIVI, 0),
            },
        )
        g["sujets"] += 1
        g["apport_total_usd"] += r["apport_usd"]
        g["par_statut"][r["statut_suivi"]] += 1
        if r["guichet"] not in g["guichets"]:
            g["guichets"].append(r["guichet"])
    return sorted(groups.values(), key=lambda g: (g["responsable_id"] is None, g["responsable"]))


# --- Exports ---------------------------------------------------------------------------------------------------------


def _valeur(row: dict, key: str):
    value = row[key]
    if key == "participation_usd":
        return float(value) if value is not None else None
    return value if value != "" else None


def _csv_cell(value) -> str:
    """Neutralise l'injection de formules (=, +, -, @) a l'ouverture dans un tableur."""
    text = "" if value is None else str(value)
    return f"'{text}" if text[:1] in ("=", "+", "-", "@", "\t", "\r") else text


def export_csv(rows: list[dict]) -> bytes:
    """CSV : en-tetes du modele, separateur point-virgule, UTF-8 avec BOM (ouverture directe dans Excel)."""
    buffer = io.StringIO()
    writer = csv.writer(buffer, delimiter=";", lineterminator="\r\n")
    writer.writerow(EN_TETES)
    for row in rows:
        writer.writerow([_csv_cell(_valeur(row, k)) for k in CLES])
    return ("﻿" + buffer.getvalue()).encode("utf-8")


def _texte(cell, value) -> None:
    """Valeur saisie : jamais interpretee comme une formule (texte commencant par =)."""
    cell.value = value
    if isinstance(value, str):
        cell.data_type = "s"


def export_xlsx(rows: list[dict]) -> bytes:
    """Classeur au format du fichier 7 : deux feuilles, memes en-tetes, memes listes de validation, memes formules."""
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter
    from openpyxl.worksheet.datavalidation import DataValidation

    bleu, jaune, gris = "1F5F8B", "FFF8DC", "F2F2F2"
    wb = Workbook()
    ws = wb.active
    ws.title = FEUILLE_SUIVI
    first, last = 5, max(5, 4 + len(rows))
    ws["A1"] = TITRE
    ws["A1"].font = Font(bold=True, size=13, color=bleu)
    ws["A2"] = (
        "Export de la plateforme du "
        + timezone.localdate().strftime("%d/%m/%Y")
        + ". Colonnes saisies sur la plateforme : Q (Observations) et S (Porteur retenu) ; les autres colonnes sont calculées. "
        "Statut : Validé, Validé avec modifications, Validé par le Programme, Non confirmé ou À valider. La ligne 4 (grisée) "
        "est un exemple de saisie, non comptée dans la synthèse."
    )
    ws["A2"].font = Font(size=9, color="595959")
    for i, (header, width) in enumerate(zip(EN_TETES, LARGEURS, strict=True), start=1):
        cell = ws.cell(row=3, column=i, value=header)
        cell.font = Font(bold=True, size=10, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor=bleu)
        cell.alignment = Alignment(wrap_text=True, vertical="center")
        ws.column_dimensions[get_column_letter(i)].width = width
    exemple = (
        "EXEMPLE",
        "Ligne d'exemple de saisie (non comptée dans la synthèse)",
        None,
        "MVCS",
        "Lualaba",
        "moyen",
        30000,
        FINANCEMENT_INITIAL,
        "sociétés minières",
        "2 sociétés minières du Lualaba",
        "2026-11-09",
        "2026-11-27",
        "Validé avec modifications",
        "Teneur en CaO à revoir",
        "Oui",
        "Essais sur site",
        "À reproduire pour chaque cahier",
        "sujet mixte : étudiants-chercheurs, ou MPME et start-up en binôme avec au moins un jeune chercheur.",
        "Binôme entreprise-étudiant",
        5000,
    )
    for i, value in enumerate(exemple, start=1):
        cell = ws.cell(row=4, column=i, value=value)
        cell.font = Font(size=9, color="7F7F7F")
        cell.fill = PatternFill("solid", fgColor=gris)
    saisie = {10, 11, 12, 13, 14, 15, 16, 17, 19, 20}
    for r, row in enumerate(rows, start=first):
        for c, key in enumerate(CLES, start=1):
            cell = ws.cell(row=r, column=c)
            _texte(cell, _valeur(row, key))
            cell.font = Font(size=9)
            cell.alignment = Alignment(wrap_text=True, vertical="top")
            if key in ("apport_usd", "participation_usd"):
                cell.number_format = "#,##0"
            if c in saisie:
                cell.fill = PatternFill("solid", fgColor=jaune)
    ws.freeze_panes = "C5"
    ws.auto_filter.ref = f"A3:T{last}"
    porteurs = DataValidation(type="list", formula1='"' + ",".join(p.label for p in PorteurRetenu) + '"', allow_blank=True)
    porteurs.add(f"S{first}:S{last}")
    statuts = DataValidation(type="list", formula1='"' + ",".join(STATUTS_SUIVI.values()) + '"', allow_blank=False)
    statuts.add(f"M{first}:M{last}")
    oui_non = DataValidation(type="list", formula1='"Oui,Non"', allow_blank=True)
    oui_non.add(f"O{first}:O{last}")
    for dv in (porteurs, statuts, oui_non):
        ws.add_data_validation(dv)
    _feuille_synthese(wb, first, last)
    buffer = io.BytesIO()
    wb.save(buffer)
    return buffer.getvalue()


def _feuille_synthese(wb, first: int, last: int) -> None:
    """Feuille « Synthèse » : formules du modele, plages ajustees au nombre de lignes exportees."""
    from openpyxl.styles import Font

    ws = wb.create_sheet(FEUILLE_SYNTHESE)
    ref = f"'{FEUILLE_SUIVI}'!"

    def rng(col: str) -> str:
        return f"{ref}${col}${first}:${col}${last}"

    bold, normal = Font(bold=True, size=10), Font(size=10)
    ws["A1"] = "Synthèse de la validation"
    ws["A1"].font = Font(bold=True, size=13, color="1F5F8B")
    for col, width in zip("ABCDE", (34, 16, 30, 26, 24), strict=True):
        ws.column_dimensions[col].width = width
    for cell, value in (("A3", "Statut"), ("B3", "Nombre de cahiers"), ("C3", "Part")):
        ws[cell] = value
        ws[cell].font = bold
    for i, label in enumerate(STATUTS_SUIVI.values(), start=4):
        ws[f"A{i}"] = label
        ws[f"B{i}"] = f"=COUNTIF({rng('M')},A{i})"
        ws[f"C{i}"] = f"=IFERROR(B{i}/B9,0)"
        ws[f"C{i}"].number_format = "0.0%"
    ws["A9"], ws["B9"], ws["C9"] = "Total", "=SUM(B4:B8)", "=SUM(C4:C8)"
    ws["A9"].font = bold
    ws["C9"].number_format = "0.0%"
    ws["A10"] = "Part validée par le Programme (plafond 20 % des sujets validés)"
    ws["B10"] = "=IFERROR(B6/(B4+B5+B6),0)"
    ws["B10"].number_format = "0.0%"
    ws["A11"] = "Lettres d'intérêt obtenues"
    ws["B11"] = f'=COUNTIF({rng("O")},"Oui")'
    for col, value in zip(
        "ABCDE",
        (
            "Guichet",
            "Cahiers",
            "Validés (avec ou sans modifications)",
            "Apport engagé : sujets validés (USD)",
            "Apport si tous les sujets sont validés (USD)",
        ),
        strict=True,
    ):
        ws[f"{col}12"] = value
        ws[f"{col}12"].font = bold
    for i, g in enumerate(GUICHETS_SYNTHESE, start=13):
        ws[f"A{i}"] = g
        ws[f"B{i}"] = f"=COUNTIF({rng('D')},A{i})"
        ws[f"C{i}"] = "=" + "+".join(f'COUNTIFS({rng("D")},A{i},{rng("M")},"{s}")' for s in STATUTS_VALIDES)
        ws[f"D{i}"] = "=" + "+".join(f'SUMIFS({rng("G")},{rng("D")},A{i},{rng("M")},"{s}")' for s in STATUTS_VALIDES)
        ws[f"E{i}"] = f"=SUMIF({rng('D')},A{i},{rng('G')})"
        ws[f"D{i}"].number_format = ws[f"E{i}"].number_format = "#,##0"
    end = 12 + len(GUICHETS_SYNTHESE)
    ws[f"A{end + 1}"] = "Total"
    ws[f"A{end + 1}"].font = bold
    for col in "BCDE":
        ws[f"{col}{end + 1}"] = f"=SUM({col}13:{col}{end})"
    ws[f"D{end + 1}"].number_format = ws[f"E{end + 1}"].number_format = "#,##0"
    ws[f"A{end + 3}"] = "Sujets portés par une MPME, une start-up ou un binôme entreprise-étudiant"
    ws[f"B{end + 3}"] = "=" + "+".join(f'COUNTIF({rng("S")},"{p}")' for p in ("MPME", "Start-up", "Binôme entreprise-étudiant"))
    ws[f"A{end + 4}"] = "Participation des entreprises convenue (USD)"
    ws[f"B{end + 4}"] = f"=SUM({rng('T')})"
    ws[f"B{end + 4}"].number_format = "#,##0"
    for row in ws.iter_rows(min_row=3, max_row=end + 4):
        for cell in row:
            if cell.value is not None and not cell.font.b:
                cell.font = normal


def nom_fichier(extension: str) -> str:
    return f"Tableau_Suivi_Validation_Cahiers_des_Charges_GCL_{timezone.localdate().isoformat()}.{extension}"
