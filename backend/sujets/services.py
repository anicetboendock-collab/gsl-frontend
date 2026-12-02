"""
Import du catalogue des sujets (plan d'integration §8) et recalcul des cles de routage.

`load_catalogue` est idempotente : deux passes sur le meme fichier = zero ecriture (aucune ligne, aucune version,
aucune entree d'historique ni d'audit). Regles :

1. controle du fichier (nombre annonce, codes uniques, bareme niveau / apport / porteurs, guichet connu et nom
   identique a celui de la base, filiere et province reconnues, niveaux d'etudes lisibles) ; un ecart = arret sans
   aucune ecriture ;
2. upsert par `code` dans une transaction ; cles de routage recalculees (`sujets.derive`) ;
3. cahier : nouvelle `CahierVersion` seulement si le contenu canonique a change ; une version n'est jamais reecrite
   (declencheur PostgreSQL) ;
4. statut : `A_VALIDER` publie (« Publié ») a la creation seulement, sans aucune notification individuelle (decision
   Q11 du 8 novembre 2026) ; un re-import ne touche jamais au statut ni a la publication ;
5. un code absent du nouveau fichier n'est pas supprime : il est signale ;
6. une entree d'audit `sujet.import` si quelque chose a change.
"""

from __future__ import annotations

import hashlib
import json
import uuid
from collections import Counter
from pathlib import Path

from django.db import transaction
from django.utils import timezone

from contact.catalog import PROVINCES
from core.audit import write_audit_log
from core.text import normalize_text
from matching import domains as dom
from sujets import derive, history, profil
from sujets import referentiels as ref
from sujets.models import (
    CahierVersion,
    Evenement,
    FiliereGuichet,
    Recueil,
    RegleInstitutionnelle,
    Sujet,
    SujetStatut,
    VersionSource,
)
from sujets.states import phase_for

DATA_DIR = Path(__file__).resolve().parent / "data"
DEFAULT_FILE = DATA_DIR / "4_Donnees_Sujets_GCL_464.json"
PAGES_FILE = DATA_DIR / "recueil_pages.json"
IMPORT_MOTIF = "Import du catalogue et publication immédiate, sans notification individuelle (décision Q11 du 8 novembre 2026)."

DATA_FIELDS = (
    "recueil",
    "recueil_libelle",
    "recueil_page",
    "lot5_detaille",
    "filiere",
    "guichet_code",
    "province",
    "nature",
    "niveau",
    "apport_usd",
    "porteurs_code",
    "disciplines",
    "niveaux_admis",
    "niveaux_chef_equipe",
    "licence_conditionnelle",
    "statut_import",
)


class CatalogueInvalide(Exception):
    def __init__(self, errors: list[str]):
        self.errors = errors
        super().__init__(f"{len(errors)} écart(s) dans le catalogue : " + " ; ".join(errors[:10]))


# --- Lecture et controle ----------------------------------------------------------------------------------------------


def read_catalogue(path: Path | str = DEFAULT_FILE) -> tuple[dict, list[dict], str]:
    raw = Path(path).read_bytes()
    payload = json.loads(raw.decode("utf-8"))
    meta = {k: v for k, v in payload.items() if k != "sujets"}
    return meta, list(payload.get("sujets") or []), hashlib.sha256(raw).hexdigest()


def _recueil(item: dict) -> str:
    return Recueil.R275 if "COMPLEMENTAIRE" in normalize_text(item.get("recueil")) else Recueil.R189


def check_catalogue(meta: dict, items: list[dict], guichets: dict) -> list[str]:
    errors: list[str] = []
    if meta.get("nb_sujets") is not None and meta["nb_sujets"] != len(items):
        errors.append(f"nb_sujets annonce {meta['nb_sujets']}, {len(items)} sujets dans le fichier")
    codes = [str(item.get("code") or "").strip() for item in items]
    duplicates = sorted(code for code, n in Counter(codes).items() if n > 1)
    if duplicates:
        errors.append("codes en double : " + ", ".join(duplicates))
    provinces = {normalize_text(p) for p in PROVINCES}
    for item, code in zip(items, codes, strict=True):
        where = code or "(sans code)"
        if not code:
            errors.append("sujet sans code")
        if not (item.get("titre") or "").strip():
            errors.append(f"{where} : titre absent")
        niveau = ref.NIVEAU_FICHIER.get(item.get("niveau"))
        if niveau is None:
            errors.append(f"{where} : niveau inconnu « {item.get('niveau')} »")
        elif ref.BAREME[niveau] != (item.get("apport_incubateur_usd"), item.get("porteurs_code")):
            errors.append(
                f"{where} : bareme non respecte ({item.get('niveau')}, {item.get('apport_incubateur_usd')}, {item.get('porteurs_code')})"
            )
        if item.get("nature") not in ref.NATURE_FICHIER:
            errors.append(f"{where} : nature inconnue « {item.get('nature')} »")
        guichet = item.get("guichet")
        if guichet not in ref.GUICHETS_FICHIER:
            errors.append(f"{where} : guichet inconnu « {guichet} »")
        elif guichet != ref.TRANSVERSAL:
            row = guichets.get(derive.full_guichet_code(guichet))
            if row is None:
                errors.append(f"{where} : guichet {derive.full_guichet_code(guichet)} absent de la base")
            elif item.get("guichet_nom") and normalize_text(item["guichet_nom"]) != normalize_text(row.name):
                errors.append(f"{where} : nom du guichet {guichet} different de la base (« {item['guichet_nom']} »)")
        if item.get("filiere") and dom.filiere_from_label(item["filiere"]) is None:
            errors.append(f"{where} : filiere inconnue « {item['filiere']} »")
        province = item.get("province") or ref.TOUTES_PROVINCES
        if province != ref.TOUTES_PROVINCES and normalize_text(province) not in provinces:
            errors.append(f"{where} : province inconnue « {province} »")
        if not profil.parse(item.get("profil_candidats")).niveaux_admis:
            errors.append(f"{where} : niveau d'etudes illisible dans profil_candidats")
    return errors


# --- Tables d'administration (amorcees, jamais ecrasees) -------------------------------------------------------------


def seed_tables(guichets: dict) -> int:
    """Cree les lignes par defaut manquantes de `FiliereGuichet` et `RegleInstitutionnelle` ; ne modifie rien d'existant."""
    created = 0
    existing = set(FiliereGuichet.objects.values_list("filiere", flat=True))
    for filiere, code in ref.FILIERE_GUICHET_DEFAUT.items():
        if filiere not in existing and code in guichets:
            FiliereGuichet.objects.create(filiere=filiere, guichet=guichets[code])
            created += 1
    rules = set(RegleInstitutionnelle.objects.values_list("portee", "valeur"))
    for portee, valeur, label in ref.REGLES_INSTITUTIONNELLES_DEFAUT:
        if (portee, valeur) not in rules:
            RegleInstitutionnelle.objects.create(portee=portee, valeur=valeur, institution_label=label)
            created += 1
    return created


# --- Cahier des charges --------------------------------------------------------------------------------------------


def cahier_content(item: dict) -> dict:
    return {name: (item.get(name) or "").strip() for name in ref.CAHIER_FIELDS}


def empreinte(content: dict) -> str:
    canonical = json.dumps({k: content.get(k, "") for k in ref.CAHIER_FIELDS}, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def version_numero(rang: int) -> str:
    return "1.0" if rang <= 1 else f"1.{rang - 1}"


def create_version(sujet: Sujet, content: dict, *, source=VersionSource.IMPORT, acteur_id=None, changements: str = "") -> CahierVersion:
    last = sujet.versions.order_by("-rang").values_list("rang", flat=True).first() or 0
    return CahierVersion.objects.create(
        sujet=sujet,
        rang=last + 1,
        numero=version_numero(last + 1),
        empreinte=empreinte(content),
        source=source,
        cree_par_id=acteur_id,
        changements=changements,
        **content,
    )


# --- Import ---------------------------------------------------------------------------------------------------------


def _data_fields(item: dict, pages: dict) -> dict:
    parsed = profil.parse(item.get("profil_candidats"))
    province = item.get("province") or ref.TOUTES_PROVINCES
    return {
        "recueil": _recueil(item),
        "recueil_libelle": item.get("recueil") or "",
        "recueil_page": pages.get(item["code"]),
        "lot5_detaille": bool(item.get("cahier_detaille_lot5")),
        "filiere": dom.filiere_from_label(item.get("filiere")),
        "guichet_code": item["guichet"],
        "province": "" if province == ref.TOUTES_PROVINCES else next(p for p in PROVINCES if normalize_text(p) == normalize_text(province)),
        "nature": ref.NATURE_FICHIER[item["nature"]],
        "niveau": ref.NIVEAU_FICHIER[item["niveau"]],
        "apport_usd": item["apport_incubateur_usd"],
        "porteurs_code": item["porteurs_code"],
        "disciplines": parsed.disciplines,
        "niveaux_admis": parsed.niveaux_admis,
        "niveaux_chef_equipe": parsed.niveaux_chef_equipe,
        "licence_conditionnelle": parsed.licence_conditionnelle,
        "statut_import": {
            "statut_validation": item.get("statut_validation") or ref.STATUT_VALIDATION_INITIAL,
            "statut_financement": item.get("statut_financement") or ref.STATUT_FINANCEMENT_INITIAL,
        },
    }


def load_catalogue(path: Path | str = DEFAULT_FILE, *, dry_run: bool = False, acteur_id=None, log=print) -> dict:
    from guichets.models import Guichet

    meta, items, sha256 = read_catalogue(path)
    guichets = {g.code: g for g in Guichet.objects.all()}
    errors = check_catalogue(meta, items, guichets)
    if errors:
        raise CatalogueInvalide(errors)
    pages = json.loads(PAGES_FILE.read_text(encoding="utf-8")) if PAGES_FILE.exists() else {}
    report = {"fichier": Path(path).name, "sha256": sha256, "reference": meta.get("reference"), "version": meta.get("version")}
    report.update(created=0, updated=0, unchanged=0, new_versions=0, tables_seeded=0, dry_run=dry_run)

    with transaction.atomic():
        report["tables_seeded"] = seed_tables(guichets)
        tables = derive.load_tables()
        existing = {s.code: s for s in Sujet.objects.select_related("version_courante")}
        now = timezone.now()
        for item in items:
            fields = _data_fields(item, pages)
            content = cahier_content(item)
            sujet = existing.get(item["code"])
            if sujet is None:
                sujet = Sujet(code=item["code"], statut=SujetStatut.A_VALIDER, publie=True, publie_le=now, **fields)
                sujet.phase = phase_for(sujet.statut, sujet.publie)
                sujet._titre_import = content["titre"]
                derive.apply(sujet, tables)
                sujet.save()
                version = create_version(sujet, content, changements="Version initiale (import du catalogue).")
                Sujet.objects.filter(pk=sujet.pk).update(version_courante=version)
                sujet.version_courante = version
                history.record(sujet, evenement=Evenement.IMPORT, acteur_id=acteur_id, motif=IMPORT_MOTIF, de_phase="", version=version)
                existing[sujet.code] = sujet
                report["created"] += 1
                continue
            changed = {name for name, value in fields.items() if getattr(sujet, name) != value}
            for name in changed:
                setattr(sujet, name, fields[name])
            sujet._titre_import = content["titre"]
            changed |= derive.apply(sujet, tables)
            if sujet.version_courante is None or sujet.version_courante.empreinte != empreinte(content):
                version = create_version(sujet, content, acteur_id=acteur_id, changements="Contenu modifié dans le catalogue (ré-import).")
                sujet.version_courante = version
                changed.add("version_courante")
                history.record(
                    sujet,
                    evenement=Evenement.NOUVELLE_VERSION,
                    acteur_id=acteur_id,
                    motif=f"Nouvelle version {version.numero} du cahier des charges (ré-import du catalogue).",
                    de_statut=sujet.statut,
                    de_phase=sujet.phase,
                    version=version,
                )
                report["new_versions"] += 1
                # Lot 1 : un sujet qui porte deja une validation n'est jamais remplace en silence (plan §8, point 3) :
                # ses valideurs sont invites a confirmer la nouvelle version (acceptation tacite sous sept jours).
                if not dry_run:
                    from sujets.validation import on_reimport_version

                    report["versions_a_confirmer"] = report.get("versions_a_confirmer", 0) + on_reimport_version(sujet, version, acteur_id)
            if changed:
                update_fields = sorted({"guichet" if n == "guichet_id" else n for n in changed} | {"updated_at"})
                sujet.save(update_fields=update_fields)
                report["updated"] += 1
            else:
                report["unchanged"] += 1
        codes = {item["code"] for item in items}
        report["absents_du_fichier"] = sorted(
            Sujet.objects.filter(recueil__in=[Recueil.R189, Recueil.R275]).exclude(code__in=codes).values_list("code", flat=True)
        )
        report.update(summary())
        if report["created"] or report["updated"] or report["new_versions"] or report["tables_seeded"]:
            write_audit_log(
                action="sujet.import",
                resource_type="sujet_catalogue",
                resource_id=sha256[:32],
                user_id=acteur_id,
                after={k: report[k] for k in ("fichier", "sha256", "created", "updated", "unchanged", "new_versions", "tables_seeded")},
            )
        if dry_run:
            transaction.set_rollback(True)
    return report


def summary() -> dict:
    """Repartition actuelle : par guichet de suivi, par phase, drapeaux (hors ligne, validation institutionnelle)."""
    rows = Sujet.objects.select_related("guichet")
    by_guichet: Counter = Counter()
    transversal: Counter = Counter()
    for s in rows.only("guichet__code", "guichet_code"):
        by_guichet[s.guichet.code if s.guichet_id else "(sans guichet)"] += 1
        if s.guichet_code == ref.TRANSVERSAL:
            transversal[s.guichet.code if s.guichet_id else "(sans guichet)"] += 1
    return {
        "total": rows.count(),
        "par_guichet": dict(sorted(by_guichet.items())),
        "transversal_rattaches": dict(sorted(transversal.items())),
        "par_phase": {p: n for p, n in Counter(Sujet.objects.values_list("phase", flat=True)).items()},
        "publies": Sujet.objects.filter(publie=True).count(),
        "hors_ligne": Sujet.objects.filter(hors_ligne=True).count(),
        "institution_requise": Sujet.objects.filter(institution_requise=True).count(),
        "sans_domaine": Sujet.objects.filter(domaines=[]).count(),
    }


# --- Recalcul apres une correction des tables -------------------------------------------------------------------------


def recompute(queryset=None, *, acteur_id=None, motif: str = "") -> list[str]:
    """Recalcule les cles derivees ; une ligne d'historique CORRECTION par sujet dont le routage a change."""
    tables = derive.load_tables()
    changed_codes: list[str] = []
    qs = (queryset if queryset is not None else Sujet.objects.all()).select_related("version_courante")
    for sujet in qs:
        before = {name: getattr(sujet, name) for name in derive.DERIVED_FIELDS}
        changed = derive.apply(sujet, tables)
        if not changed:
            continue
        sujet.save(update_fields=sorted({"guichet" if n == "guichet_id" else n for n in changed} | {"updated_at"}))
        details = {n: {"avant": _json(before[n]), "apres": _json(getattr(sujet, n))} for n in sorted(changed)}
        history.record(
            sujet,
            evenement=Evenement.CORRECTION,
            acteur_id=acteur_id,
            motif=motif,
            de_statut=sujet.statut,
            de_phase=sujet.phase,
            details=details,
        )
        changed_codes.append(sujet.code)
    return changed_codes


def _json(value):
    return str(value) if isinstance(value, uuid.UUID) else value
