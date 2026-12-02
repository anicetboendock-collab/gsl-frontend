"""
« Proposer un sujet ou déposer une problématique » (GCL-SPEC-VAL-2026-01 §4.3, §7.1, §7.3 ; scenarios 12 et 13).

Une seule fonction de depot de verrous existe : celle de `problems` (voie 2, inchangee). Ce module n'en cree pas une
seconde ; il ajoute :

- voie 1 « Je rédige mon sujet » : formulaire guide -> `Sujet` au statut PROPOSE_ENTREPRISE (phase « Proposé »), non
  publie, version 1.0 redigee par l'auteur (source AUTEUR), fiche `PropositionSujet` (revue de recevabilite sous dix
  jours ouvres). Volume et prix chiffres. Sujets proches affiches des la saisie ; apres l'envoi, sujets du secteur ;
- revue de recevabilite : ajustements proposes (acceptes ou refuses en ligne par l'auteur), puis decision : recevable
  (code dans la serie du guichet, publication, validation par son auteur, regle d'ouverture) ou non recevable
  (« Non confirmé », jamais de suppression) ;
- voie 2 : l'Incubateur rapproche un verrou depose d'un sujet existant, ou le transforme en nouveau cahier que le
  deposant valide en ligne (`SujetProblemLink`).
"""

from __future__ import annotations

import re
from datetime import date, timedelta

from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone

from contact.catalog import PROVINCES
from core.audit import write_audit_log
from core.errors import CodedError, ConflictError, ForbiddenError, NotFoundError, ValidationError
from core.permissions import AuthContext
from core.text import normalize_text
from sujets import access, derive, history, presenters, services
from sujets import referentiels as ref
from sujets import validation as val
from sujets.models import (
    Avis,
    DecisionVerification,
    Evenement,
    LienVerrou,
    Nature,
    NiveauInvestissement,
    OrigineValidation,
    PropositionStatut,
    PropositionSujet,
    Recueil,
    SourceDerivee,
    Sujet,
    SujetProblemLink,
    SujetStatut,
    TypeValidation,
    Validation,
    VerificationValidation,
    VersionSource,
)
from sujets.states import phase_for

CODE_RE = re.compile(r"^[A-Z0-9][A-Z0-9-]{2,39}$")
STOPWORDS = {
    "AVEC",
    "DANS",
    "POUR",
    "SANS",
    "SUR",
    "PAR",
    "DES",
    "LES",
    "UNE",
    "AUX",
    "DU",
    "DE",
    "LA",
    "LE",
    "ET",
    "OU",
    "EN",
    "PLUS",
    "MOINS",
    "LEUR",
    "LEURS",
    "NOTRE",
    "NOS",
    "VOTRE",
    "VOS",
    "CETTE",
    "CES",
    "QUI",
    "QUE",
    "DONT",
    "ENTRE",
    "SONT",
    "ETRE",
    "FAIRE",
    "LOCAL",
    "LOCALE",
    "LOCAUX",
    "PRODUIT",
    "PRODUITS",
    "SERVICE",
    "SERVICES",
}
ENGAGEMENTS_PROPOSES = {k: val.Q14[k] for k in ("ESSAIS_SITE", "TUTEUR", "LETTRE_INTERET", "PARRAINAGE_COFINANCEMENT", "CO_INCUBATION")}
LIBELLE = {"ENTREPRISE": "Sujet proposé par une entreprise", "INSTITUTION": "Sujet proposé par une institution"}
_LIEN_TEXTE = {LienVerrou.RAPPROCHE: "rapproché du sujet", LienVerrou.TRANSFORME: "transformé en cahier des charges, sujet"}
LIBELLE_VERROU = "Sujet issu d'un verrou déposé par une entreprise"


def jours_ouvres(depart: date, n: int) -> date:
    d = depart
    while n > 0:
        d += timedelta(days=1)
        if d.weekday() < 5:
            n -= 1
    return d


# --- Sujets proches et sujets du secteur -----------------------------------------------------------------------------


def _tokens(text: str) -> list[str]:
    words = re.findall(r"[A-Z0-9]{4,}", normalize_text(text))
    seen: list[str] = []
    for w in words:
        if w not in STOPWORDS and w not in seen:
            seen.append(w)
    return seen[:20]


def sujets_proches(
    auth: AuthContext | None, texte: str, *, guichet: str | None = None, province: str | None = None, exclude: str | None = None, limit: int = 5
) -> list[dict]:
    """Sujets du catalogue les plus proches d'un texte (mots-cles du titre et du cahier, guichet, province)."""
    tokens = _tokens(texte)
    if not tokens:
        return []
    qs = access.visible_queryset(auth).filter(publie=True).select_related("version_courante", "guichet")
    cond = Q()
    for t in tokens:
        cond |= (
            Q(version_courante__titre__icontains=t) | Q(version_courante__verrou__icontains=t) | Q(version_courante__problematique__icontains=t)
        )
    if exclude:
        qs = qs.exclude(code=exclude)
    scored = []
    full_guichet = derive.full_guichet_code(guichet) if guichet else None
    for s in qs.filter(cond)[:300]:
        v = s.version_courante
        titre = normalize_text(v.titre if v else "")
        corps = normalize_text(" ".join([v.verrou, v.problematique, v.specifications]) if v else "")
        score = sum(3 for t in tokens if t in titre) + sum(1 for t in tokens if t in corps)
        if full_guichet and s.guichet_id and s.guichet.code == full_guichet:
            score += 2
        if province and s.province in ("", province):
            score += 1
        scored.append((score, s.code, s))
    scored.sort(key=lambda x: (-x[0], x[1]))
    return [{**presenters.summary(s), "score": score} for score, _, s in scored[:limit] if score > 0]


def sujets_secteur(auth: AuthContext, limit: int = 10) -> list[dict]:
    """« Ces sujets ont été identifiés pour votre secteur ; correspondent-ils aussi à vos besoins ? »"""
    from sujets import routing

    qs = routing.for_principal(auth)
    deja = Validation.objects.filter(user_id=auth.user_id).values_list("sujet_id", flat=True)
    qs = qs.filter(statut__in=access.VALIDATION_STATUTS, hors_ligne=False).exclude(id__in=deja).select_related("version_courante", "guichet")
    return [presenters.summary(s) for s in qs.order_by("code")[:limit]]


# --- Voie 1 : proposition -------------------------------------------------------------------------------------------


def _qualite(auth: AuthContext) -> str:
    return "INSTITUTION" if "INSTITUTION" in auth.roles and not (val.COMPANY_ROLES & set(auth.roles)) else "ENTREPRISE"


def _code_provisoire() -> str:
    year = timezone.localdate().year
    n = Sujet.objects.filter(code__startswith=f"PROP-{year}-").count() + 1
    while Sujet.objects.filter(code=f"PROP-{year}-{n:04d}").exists():
        n += 1
    return f"PROP-{year}-{n:04d}"


def _guichet_court(code: str | None, auth: AuthContext | None = None) -> str:
    if code:
        full = derive.full_guichet_code(code.upper())
        from guichets.models import Guichet

        g = Guichet.objects.filter(code=full).first() if full else None
        if g is None:
            raise ValidationError(f"Guichet inconnu : {code}.")
        if g.is_sensitive:
            raise CodedError(409, "SUJET_HORS_LIGNE", val.PROCEDURE_HORS_LIGNE)
        return g.code.removeprefix(ref.GUICHET_PREFIX)
    return ref.TRANSVERSAL


def _province(value: str | None) -> str:
    if not value:
        return ""
    found = next((p for p in PROVINCES if normalize_text(p) == normalize_text(value)), None)
    if found is None:
        raise ValidationError(f"Province inconnue : {value}.")
    return found


def _bareme(niveau: str) -> dict:
    apport, porteurs = ref.BAREME[niveau]
    return {"niveau": niveau, "apport_usd": apport, "porteurs_code": porteurs}


@transaction.atomic
def proposer(auth: AuthContext, data: dict) -> dict:
    from sujets import notify

    if not access.has(auth, access.VALIDATE):
        raise ForbiddenError("La proposition de sujet est réservée aux donneurs d'ordre et aux institutions.")
    if not data.get("absence_conflit"):
        raise CodedError(
            409, "CONFLIT_INTERETS", "La règle sur les conflits d'intérêts s'applique aussi aux sujets proposés : déclaration obligatoire."
        )
    qualite = _qualite(auth)
    organisation, _ = val._organisation(auth.user_id)
    disciplines = [d.strip() for d in re.split(r"[,;]", data.get("disciplines") or "") if d.strip()]
    sujet = Sujet(
        code=_code_provisoire(),
        recueil=Recueil.PROPOSITION,
        recueil_libelle=LIBELLE[qualite],
        guichet_code=_guichet_court(data.get("guichet_code")),
        province=_province(data.get("province")),
        nature=data.get("nature") or Nature.PROTOTYPE_PILOTE,
        statut=SujetStatut.PROPOSE_ENTREPRISE,
        publie=False,
        disciplines=disciplines,
        auteur_id=auth.user_id,
        **_bareme(NiveauInvestissement.MOYEN),
    )
    sujet.phase = phase_for(sujet.statut, sujet.publie)
    sujet._titre_import = data["titre"]
    derive.apply(sujet, derive.load_tables())
    sujet.save()
    content = {name: "" for name in ref.CAHIER_FIELDS}
    content.update(
        titre=data["titre"],
        problematique=data["problematique"],
        specifications=data.get("specifications") or "",
        livrable=data["livrable"],
        profil_candidats=f"disciplines : {', '.join(disciplines)}" if disciplines else "",
    )
    version = services.create_version(
        sujet, content, source=VersionSource.AUTEUR, acteur_id=auth.user_id, changements="Version initiale rédigée par l'auteur."
    )
    sujet.version_courante = version
    sujet.save(update_fields=["version_courante", "updated_at"])
    engagements = [e for e in data.get("engagements") or [] if e in ENGAGEMENTS_PROPOSES]
    proposition = PropositionSujet.objects.create(
        sujet=sujet,
        auteur_id=auth.user_id,
        qualite=qualite,
        organisation=organisation,
        anonyme=bool(data.get("anonyme")),
        produit_actuel=data.get("produit_actuel") or "",
        engagements=engagements,
        confidentiel_chiffre=val._encrypt({"volume": data.get("volume") or "", "prix": data.get("prix") or ""}),
        echeance_revue=jours_ouvres(timezone.localdate(), 10),
        code_provisoire=sujet.code,
    )
    history.record(
        sujet,
        evenement=Evenement.PROPOSITION,
        acteur_id=auth.user_id,
        motif=f"{LIBELLE[qualite]} : reçu, en revue de recevabilité.",
        version=version,
    )
    write_audit_log(
        action="sujet.proposition.submit",
        resource_type="sujet",
        resource_id=sujet.id,
        user_id=auth.user_id,
        after={
            "code": sujet.code,
            "titre": version.titre,
            "qualite": qualite,
            "anonyme": proposition.anonyme,
            "guichetCode": sujet.guichet_code,
        },
    )
    notify.proposition(
        sujet,
        auth.user_id,
        "Votre sujet a bien été reçu",
        f"Votre sujet « {version.titre} » (référence provisoire {sujet.code}) a bien été reçu. L'Incubateur en fait la revue de "
        f"recevabilité sous dix jours ouvrés (au plus tard le {proposition.echeance_revue.strftime('%d/%m/%Y')}).",
    )
    texte = " ".join([data["titre"], data["problematique"], data.get("produit_actuel") or ""])
    return {
        "proposition": proposition_dict(proposition, auth),
        "sujets_proches": sujets_proches(auth, texte, guichet=data.get("guichet_code"), province=sujet.province, exclude=sujet.code),
        "sujets_secteur": sujets_secteur(auth),
    }


def proposition_dict(p: PropositionSujet, auth: AuthContext | None) -> dict:
    owner = bool(auth) and str(p.auteur_id) == auth.user_id
    staff = access.is_staff(auth)
    if not owner and not staff:
        raise ForbiddenError("Proposition réservée à son auteur et à l'Incubateur.")
    sujet = p.sujet
    data = {
        "code": sujet.code,
        "code_provisoire": p.code_provisoire,
        "statut": p.statut,
        "statut_label": PropositionStatut(p.statut).label,
        "sujet_statut": sujet.statut,
        "sujet_statut_label": SujetStatut(sujet.statut).label,
        "qualite": p.qualite,
        "anonyme": p.anonyme,
        "produit_actuel": p.produit_actuel,
        "engagements": p.engagements,
        "echeance_revue": p.echeance_revue.isoformat(),
        "ajustements": p.ajustements,
        "ajustements_message": p.ajustements_message,
        "reponse_auteur": p.reponse_auteur,
        "motif": p.motif,
        "cree_le": p.cree_le.isoformat(),
        "cahier": presenters.version_dict(sujet.version_courante) if sujet.version_courante_id else None,
        "sujet": presenters.summary(sujet),
        "confidentiel": val._decrypt(p.confidentiel_chiffre) if (owner or val.can_read_confidential(auth)) else None,
        "auteur": None,
    }
    if staff:
        data["auteur"] = {"id": str(p.auteur_id), "full_name": p.auteur.full_name, "email": p.auteur.email, "organisation": p.organisation}
    return data


def _proposition(code: str, *, lock: bool = True) -> PropositionSujet:
    qs = PropositionSujet.objects.select_related("sujet", "sujet__version_courante", "auteur")
    if lock:
        qs = qs.select_for_update(of=("self",))
    p = qs.filter(Q(sujet__code=code) | Q(code_provisoire=code)).first()
    if p is None:
        raise NotFoundError("Proposition introuvable.")
    return p


def get_own_proposition(auth: AuthContext, code: str) -> dict:
    p = _proposition(code, lock=False)
    if str(p.auteur_id) != auth.user_id:
        raise NotFoundError("Proposition introuvable.")
    return proposition_dict(p, auth)


def list_propositions(auth: AuthContext, statut: str | None = None) -> list[dict]:
    if not access.is_staff(auth):
        raise ForbiddenError("Réservé à l'Incubateur.")
    qs = PropositionSujet.objects.select_related("sujet", "sujet__version_courante", "sujet__guichet", "auteur").order_by("cree_le")
    if statut:
        qs = qs.filter(statut=statut)
    return [proposition_dict(p, auth) for p in qs]


def _trace(sujet: Sujet, acteur_id, motif: str, action: str, after: dict) -> None:
    history.record(sujet, evenement=Evenement.PROPOSITION, acteur_id=acteur_id, motif=motif, de_statut=sujet.statut, de_phase=sujet.phase)
    write_audit_log(action=action, resource_type="sujet", resource_id=sujet.id, user_id=acteur_id, after={"code": sujet.code, **after})


@transaction.atomic
def proposer_ajustements(auth: AuthContext, code: str, data: dict) -> dict:
    from sujets import notify

    if not val.can_verify(auth):
        raise ForbiddenError("Revue de recevabilité réservée à l'Incubateur.")
    p = _proposition(code)
    if p.statut != PropositionStatut.EN_REVUE:
        raise ConflictError("La proposition n'est pas en revue.")
    ajust = {"cahier": {k: v for k, v in (data.get("cahier") or {}).items() if k in ref.CAHIER_FIELDS and v is not None}}
    for key in ("niveau", "nature", "guichet_code", "province"):
        if data.get(key):
            ajust[key] = data[key]
    if not ajust["cahier"] and len(ajust) == 1:
        raise ValidationError("Aucun ajustement proposé.")
    p.ajustements, p.ajustements_message, p.statut = ajust, data["message"], PropositionStatut.AJUSTEMENTS_PROPOSES
    p.examine_par_id, p.examine_le = auth.user_id, timezone.now()
    p.save()
    _trace(p.sujet, auth.user_id, f"Ajustements proposés à l'auteur : {data['message']}", "sujet.proposition.adjust", {"ajustements": ajust})
    notify.proposition(
        p.sujet,
        p.auteur_id,
        "Ajustements proposés sur votre sujet",
        f"L'Incubateur propose des ajustements à votre sujet « {p.sujet.version_courante.titre} » : {data['message']}\n"
        "Vous pouvez les accepter ou les refuser en ligne, dans la rubrique « Mes validations et mes sujets ».",
    )
    return proposition_dict(p, auth)


@transaction.atomic
def repondre_ajustements(auth: AuthContext, code: str, decision: str, commentaire: str) -> dict:
    from sujets import notify

    p = _proposition(code)
    if str(p.auteur_id) != auth.user_id:
        raise NotFoundError("Proposition introuvable.")
    if p.statut != PropositionStatut.AJUSTEMENTS_PROPOSES:
        raise ConflictError("Aucun ajustement en attente de votre réponse.")
    sujet = p.sujet
    if decision == "ACCEPTER":
        ajust = p.ajustements or {}
        if ajust.get("cahier"):
            current = sujet.version_courante
            content = {name: ajust["cahier"].get(name, getattr(current, name)) for name in ref.CAHIER_FIELDS}
            version = services.create_version(
                sujet,
                content,
                source=VersionSource.INCUBATEUR,
                acteur_id=auth.user_id,
                changements="Ajustements de recevabilité acceptés par l'auteur.",
            )
            sujet.version_courante = version
        _appliquer(sujet, ajust)
        sujet.save()
    p.statut, p.reponse_auteur = PropositionStatut.EN_REVUE, commentaire or ""
    p.save()
    label = "acceptés" if decision == "ACCEPTER" else "refusés"
    _trace(
        sujet,
        auth.user_id,
        f"Ajustements {label} par l'auteur." + (f" {commentaire}" if commentaire else ""),
        "sujet.proposition.adjust_answer",
        {"decision": decision},
    )
    notify._responsable(
        sujet,
        "SUJET_PROPOSITION",
        f"Ajustements {label} : {sujet.code}",
        f"L'auteur a {label[:-1]} les ajustements proposés.",
        {"sujet": sujet.code},
    )
    return proposition_dict(p, auth)


def _appliquer(sujet: Sujet, champs: dict) -> None:
    if champs.get("niveau"):
        for k, v in _bareme(champs["niveau"]).items():
            setattr(sujet, k, v)
    if champs.get("nature"):
        sujet.nature = champs["nature"]
    if champs.get("guichet_code"):
        sujet.guichet_code = _guichet_court(champs["guichet_code"])
        sujet.guichet_source = SourceDerivee.DONNEES
    if "province" in champs and champs["province"] is not None:
        sujet.province = _province(champs["province"])
    sujet._titre_import = sujet.version_courante.titre
    derive.apply(sujet, derive.load_tables())


def code_suggere(guichet_code: str) -> str:
    short = (guichet_code or ref.TRANSVERSAL).removeprefix(ref.GUICHET_PREFIX)
    n = Sujet.objects.filter(code__startswith=f"MPE-{short}-P").count() + 1
    while Sujet.objects.filter(code=f"MPE-{short}-P{n:02d}").exists():
        n += 1
    return f"MPE-{short}-P{n:02d}"


@transaction.atomic
def decider(auth: AuthContext, code: str, data: dict) -> dict:
    """Recevable : code, publication, validation par son auteur, regle d'ouverture. Non recevable : « Non confirmé »."""
    from sujets import notify, workflow

    if not val.can_verify(auth):
        raise ForbiddenError("Revue de recevabilité réservée à l'Incubateur.")
    p = _proposition(code)
    if p.statut != PropositionStatut.EN_REVUE:
        raise ConflictError("La proposition n'est pas en revue (ajustements en attente de l'auteur ou décision déjà prise).")
    sujet = workflow.lock(p.sujet)
    p.examine_par_id, p.examine_le = auth.user_id, timezone.now()
    if data["decision"] == "NON_RECEVABLE":
        if len((data.get("motif") or "").strip()) < 3:
            raise ValidationError("Le motif est obligatoire.")
        p.statut, p.motif = PropositionStatut.NON_RECEVABLE, data["motif"]
        p.save()
        workflow.transition(sujet, SujetStatut.NON_CONFIRME, acteur_id=auth.user_id, motif=f"Sujet proposé non recevable : {data['motif']}")
        notify.proposition(
            sujet,
            p.auteur_id,
            "Revue de recevabilité de votre sujet",
            f"Votre sujet « {sujet.version_courante.titre} » n'a pas été déclaré recevable. Motif : {data['motif']}",
        )
        return proposition_dict(p, auth)
    new_code = (data.get("code") or "").strip().upper() or code_suggere(sujet.guichet.code if sujet.guichet_id else sujet.guichet_code)
    if not CODE_RE.match(new_code):
        raise ValidationError("Code invalide (lettres majuscules, chiffres et tirets).")
    if new_code != sujet.code and Sujet.objects.filter(code=new_code).exists():
        raise CodedError(409, "CODE_EXISTANT", f"Le code {new_code} est déjà attribué.")
    ancien = sujet.code
    _appliquer(sujet, data)
    if sujet.hors_ligne:
        raise CodedError(409, "SUJET_HORS_LIGNE", val.PROCEDURE_HORS_LIGNE)
    sujet.code = new_code
    sujet.publie, sujet.publie_le = True, timezone.now()
    sujet.save()
    p.statut, p.motif = PropositionStatut.RECEVABLE, data.get("motif") or ""
    p.save()
    verifie = val.compte_verifie(p.auteur_id)
    from accounts.models import UserRoleAssignment

    roles = sorted(UserRoleAssignment.objects.filter(user_id=p.auteur_id).values_list("role", flat=True))
    validation = Validation.objects.create(
        numero=val._numero(),
        sujet=sujet,
        version=sujet.version_courante,
        empreinte=sujet.version_courante.empreinte,
        type=TypeValidation.AUTEUR,
        avis=Avis.VALIDE,
        origine=OrigineValidation.AUTEUR,
        user_id=p.auteur_id,
        roles=roles,
        organisation=p.organisation,
        compte_verifie=verifie,
        reponses={"engagements": p.engagements},
        nom_autorise=not p.anonyme,
        signataire_nom=p.auteur.full_name,
        signataire_fonction="Auteur du sujet",
        absence_conflit_declaree=True,
        engagement_texte=val.engagement_texte(sujet.version_courante),
    )
    if verifie:
        VerificationValidation.objects.create(
            validation=validation,
            decision=DecisionVerification.CONFIRMEE,
            motif="Sujet déclaré recevable : validé par son auteur.",
            acteur_id=auth.user_id,
        )
    write_audit_log(
        action="sujet.proposition.recevable",
        resource_type="sujet",
        resource_id=sujet.id,
        user_id=auth.user_id,
        before={"code": ancien, "statut": SujetStatut.PROPOSE_ENTREPRISE},
        after={"code": sujet.code, "validation": validation.numero, "compteVerifie": verifie},
    )
    cible, raison = val.statut_cible(sujet)
    motif = f"Sujet déclaré recevable (code {sujet.code}, référence provisoire {ancien}) et validé par son auteur. {raison}"
    if cible == SujetStatut.VALIDE:
        workflow.transition(sujet, SujetStatut.VALIDE, acteur_id=auth.user_id, motif=motif)
    else:
        workflow.transition(sujet, SujetStatut.A_VALIDER, acteur_id=auth.user_id, motif=motif)
        workflow.synchroniser(sujet, acteur_id=auth.user_id)
    notify.proposition(
        sujet,
        p.auteur_id,
        "Votre sujet est déclaré recevable",
        f"Votre sujet « {sujet.version_courante.titre} » est déclaré recevable sous le code {sujet.code}. Il est publié avec la "
        f"mention « {LIBELLE[p.qualite].lower()} » et validé par son auteur ; il suit la procédure normale d'engagement de l'apport.",
    )
    return proposition_dict(PropositionSujet.objects.select_related("sujet", "sujet__version_courante", "auteur").get(pk=p.pk), auth)


# --- Voie 2 : verrou rapproche ou transforme ------------------------------------------------------------------------


def _problem(problem_id):
    from problems.models import Problem
    from problems.services import parse_uuid

    pid = parse_uuid(problem_id)
    problem = Problem.objects.select_related("company", "guichet").filter(id=pid).first() if pid else None
    if problem is None:
        raise NotFoundError("Problématique introuvable.")
    return problem


def list_verrous(auth: AuthContext) -> list[dict]:
    from problems.models import Problem

    if not access.is_staff(auth):
        raise ForbiddenError("Réservé à l'Incubateur.")
    rows = Problem.objects.exclude(status__in=["DRAFT", "REJECTED"]).select_related("company", "guichet").order_by("-created_at")[:200]
    links: dict = {}
    for link in SujetProblemLink.objects.filter(problem__in=rows).select_related("sujet"):
        links.setdefault(link.problem_id, []).append({"code": link.sujet.code, "kind": link.kind})
    return [
        {
            "id": str(p.id),
            "title": p.title,
            "challenge": p.challenge,
            "status": p.status,
            "company": p.company.name,
            "is_anonymous": p.is_anonymous,
            "guichet": {"code": p.guichet.code, "name": p.guichet.name},
            "created_at": p.created_at.isoformat(),
            "sujets": links.get(p.id, []),
            "suggestions": [s["code"] for s in sujets_proches(auth, f"{p.title} {p.challenge}", guichet=p.guichet.code, limit=3)],
        }
        for p in rows
    ]


def _link(problem, sujet: Sujet, kind: str, acteur_id, motif: str) -> SujetProblemLink:
    from sujets import notify

    try:
        with transaction.atomic():
            link = SujetProblemLink.objects.create(sujet=sujet, problem=problem, kind=kind, cree_par_id=acteur_id)
    except IntegrityError as exc:
        raise CodedError(409, "VERROU_DEJA_LIE", "Ce verrou est déjà lié à ce sujet.") from exc
    label = LienVerrou(kind).label
    history.record(
        sujet,
        evenement=Evenement.VERROU,
        acteur_id=acteur_id,
        motif=f"{label} : « {problem.title} »." + (f" {motif}" if motif else ""),
        de_statut=sujet.statut,
        de_phase=sujet.phase,
        details={"problem": str(problem.id), "kind": kind},
    )
    write_audit_log(
        action="sujet.verrou.link",
        resource_type="sujet",
        resource_id=sujet.id,
        user_id=acteur_id,
        after={"code": sujet.code, "problem": str(problem.id), "kind": kind},
    )
    notify.invitation_sujet(
        problem.company.user_id,
        sujet,
        "Votre verrou a donné lieu à un sujet",
        f"Votre verrou « {problem.title} » a été {_LIEN_TEXTE[kind]} "
        f"{sujet.code}. Vous pouvez consulter son cahier des charges et le valider en ligne, dans la rubrique « Sujets à valider ».",
    )
    return link


@transaction.atomic
def rapprocher(auth: AuthContext, problem_id, code: str, motif: str = "") -> dict:
    if not val.can_verify(auth):
        raise ForbiddenError("Réservé à l'Incubateur.")
    problem = _problem(problem_id)
    sujet = Sujet.objects.select_related("version_courante").filter(code=code).first()
    if sujet is None:
        raise NotFoundError("Sujet introuvable.")
    _link(problem, sujet, LienVerrou.RAPPROCHE, auth.user_id, motif)
    return {"code": sujet.code, "kind": LienVerrou.RAPPROCHE}


@transaction.atomic
def transformer(auth: AuthContext, problem_id, data: dict) -> dict:
    """Nouveau cahier redige par l'Incubateur a partir du verrou, publie « à valider » ; le deposant le valide en ligne."""
    if not val.can_verify(auth):
        raise ForbiddenError("Réservé à l'Incubateur.")
    problem = _problem(problem_id)
    code = data["code"].strip().upper()
    if not CODE_RE.match(code):
        raise ValidationError("Code invalide (lettres majuscules, chiffres et tirets).")
    if Sujet.objects.filter(code=code).exists():
        raise CodedError(409, "CODE_EXISTANT", f"Le code {code} est déjà attribué.")
    now = timezone.now()
    sujet = Sujet(
        code=code,
        recueil=Recueil.PROPOSITION,
        recueil_libelle=LIBELLE_VERROU,
        guichet_code=_guichet_court(data.get("guichet_code") or problem.guichet.code),
        province=_province(data.get("province")),
        nature=data.get("nature") or Nature.PROTOTYPE_PILOTE,
        statut=SujetStatut.A_VALIDER,
        publie=True,
        publie_le=now,
        auteur_id=problem.company.user_id,
        **_bareme(data.get("niveau") or NiveauInvestissement.MOYEN),
    )
    sujet.phase = phase_for(sujet.statut, sujet.publie)
    titre = data.get("titre") or problem.title
    sujet._titre_import = titre
    derive.apply(sujet, derive.load_tables())
    sujet.save()
    content = {name: "" for name in ref.CAHIER_FIELDS}
    content.update(
        titre=titre,
        problematique=data.get("problematique") or problem.challenge,
        specifications=data.get("specifications") or (problem.constraints or ""),
        livrable=data.get("livrable") or (problem.deliverables or ""),
        profil_candidats=data.get("profil_candidats") or "",
    )
    version = services.create_version(
        sujet,
        content,
        source=VersionSource.INCUBATEUR,
        acteur_id=auth.user_id,
        changements="Cahier rédigé par l'Incubateur à partir d'un verrou déposé.",
    )
    sujet.version_courante = version
    sujet.save(update_fields=["version_courante", "updated_at"])
    history.record(
        sujet,
        evenement=Evenement.IMPORT,
        acteur_id=auth.user_id,
        motif="Sujet créé à partir d'un verrou déposé et publié « à valider », sans notification groupée.",
        version=version,
    )
    _link(problem, sujet, LienVerrou.TRANSFORME, auth.user_id, data.get("motif") or "")
    return {"code": sujet.code, "kind": LienVerrou.TRANSFORME}


def mes_sujets_lies(auth: AuthContext) -> list[dict]:
    """Sujets issus des verrous de l'utilisateur (rapproches ou transformes)."""
    links = SujetProblemLink.objects.filter(problem__company__user_id=auth.user_id).select_related(
        "sujet", "sujet__version_courante", "sujet__guichet", "problem"
    )
    return [
        {"sujet": presenters.summary(link.sujet), "kind": link.kind, "verrou": {"id": str(link.problem_id), "title": link.problem.title}}
        for link in links
    ]
