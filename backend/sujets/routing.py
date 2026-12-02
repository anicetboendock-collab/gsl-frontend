"""
Routage des sujets vers les tableaux de bord (GCL-SPEC-DASH-2026-01 §4 et §6 ; plan d'integration §4).

Signatures fixees au Lot 0 ; corps ecrit au Lot 2a (sauf `for_sme` : Lot 2b ; `for_principal`, `for_institution` : Lot 1, unifies au Lot 4).
Principes :

- `visible_sujets(auth)` renvoie un QuerySet de `Sujet` : un FILTRE EN BASE deterministe (visibilite), calcule a partir
  des cles de routage du sujet et du profil DECLARE de l'acteur. Le matching (`matching.engine.score_sujet`, Lot 2a)
  ne fait que TRIER l'ensemble visible et dire pourquoi ; il n'ajoute ni ne retire aucun sujet.
- Un meme sujet apparait dans tous les espaces dont il satisfait la regle (multi-appartenance attendue).
- Base commune : `published()` (sujets publies) ; le personnel interne voit tout (`sujets.access.is_staff`).
- Guichet sensible (DSEC) : le sujet peut etre routee (titre et fiche), jamais d'action en ligne (`sujets.access`).
- Vocabulaire unique : `matching.domains` (domaines, `FILIERE_DOMAINS`, `SECTEUR_GUICHETS`, `guichets_for_secteur`) ;
  niveaux : `sujets.referentiels.NIVEAUX_PAR_STATUT_ACADEMIQUE` et le parametre `SUJETS_LICENCE_OUVERTE`.

Regles par espace (plan §4, a implementer au Lot 2a) :

| Fonction | Regle |
|---|---|
| `for_student` | domaines du sujet ∩ domaines du profil (fiche FE-GCL-ETUDIANT, repli `infer(filiere, program)`)
|   | ET niveau du profil ∈ `niveaux_admis` |
| `for_professor` | domaines du sujet ∩ domaines de la fiche FE-GCL-ENCADREUR (repli `infer(sous_specialite)`) |
| `for_research_center` | (`FILIERE_DOMAINS[filiere]` ∪ domaines du sujet) ∩ domaines du centre |
| `for_sme` | competences ∩ `ProfilCapacite.competences` ou guichet ∈ guichets declares ; province compatible ; moyens et lourds par defaut |
| `for_principal` | guichet ∈ `SECTEUR_GUICHETS[secteur]` ET niveau ∈ niveaux envisages ET province compatible |
| `for_institution` | `institution_requise` ET (institution ∈ `institutions` ou perimetre ∩ guichet / domaines) |
| `for_guichet` | guichet du sujet ∈ portees de l'utilisateur (`auth.guichet_scopes`) ou guichet dont il est responsable |
| `for_partner` | `SujetPartenaire` couvrant le sujet, son guichet ou sa filiere |
| `for_admin` | tous les sujets, regroupes par responsable de suivi (`responsable_for`) |
"""

from __future__ import annotations

from dataclasses import dataclass, field

from django.conf import settings
from django.db.models import Q, QuerySet

from core.permissions import AuthContext
from matching import domains as dom
from sujets import access
from sujets import referentiels as ref
from sujets.models import ResponsableGuichet, Sujet

# Espaces routes au Lot 2a (cle de l'API `GET /sujets-routage/<espace>`) -> roles qui y ont acces.
ESPACES: dict[str, tuple[str, ...]] = {
    "etudiant": ("STUDENT",),
    "chercheur": ("RESEARCHER",),
    "professeur": ("PROFESSOR", "EXPERT"),
    "centre-recherche": ("RESEARCH_CENTER",),
    "guichet": ("FOLLOWUP_OFFICER",),
    "partenaire": ("PARTNER",),
}


def published() -> QuerySet[Sujet]:
    """Base de tout routage : sujets publies (phase « Publié » ou suivantes)."""
    return Sujet.objects.filter(publie=True)


# --- Profils declares (lecture seule : fiches d'enregistrement et profils existants, aucune saisie nouvelle) -----------


def _answers(user_id, kind: str) -> dict:
    from registration.models import RegistrationFiche

    fiche = RegistrationFiche.objects.filter(user_id=user_id, kind=kind).order_by("-created_at").only("answers").first()
    return fiche.answers if fiche and isinstance(fiche.answers, dict) else {}


def _codes(values) -> list[str]:
    out: list[str] = []
    for v in values:
        if v and v in dom.BY_CODE and v not in out:
            out.append(v)
    return out


@dataclass
class ProfilRoutage:
    """Ce que le routage sait d'un acteur : domaines declares (codes du referentiel unique), niveaux d'etudes, mots."""

    domaines: list[str] = field(default_factory=list)
    niveaux: list[str] = field(default_factory=list)
    # Origine des domaines : « fiche » (declares) ou « profil » (deduits des textes du profil).
    source: str = ""
    manquants: list[str] = field(default_factory=list)
    mots: set[str] = field(default_factory=set)
    fiche_href: str = ""

    def as_dict(self) -> dict:
        return {
            "domaines": [{"value": d, "label": dom.label(d)} for d in self.domaines],
            "niveaux": [{"value": n, "label": ref.NIVEAUX_ETUDES.get(n, n)} for n in self.niveaux],
            "source": self.source,
            "manquants": list(self.manquants),
            "fiche_href": self.fiche_href,
        }


def _domain_set(answers: dict, *texts) -> tuple[list[str], str]:
    """Domaines de la fiche (principal, « Autre : precision », secondaires), sinon deduits des textes du profil."""
    from matching.profiles import domains_from_answers, domains_from_texts

    declared = domains_from_answers(answers)
    if declared.principal:
        extra = dom.infer(*[t for t in texts if isinstance(t, str)])
        return _codes([*declared.all(), *extra]), "fiche"
    inferred = domains_from_texts(*texts)
    return _codes(inferred.all()), "profil" if inferred.principal else ""


def niveaux_profil(user_id, roles) -> list[str]:
    """
    Niveaux d'etudes du profil, codes de `referentiels.NIVEAUX_ETUDES` (decision Q6) :
    1. champ facultatif « Niveau d'études précis » de la fiche FE-GCL-ETUDIANT (M1, M2, ING5...), s'il est rempli ;
    2. sinon statut academique (fiche, KYU, profil etudiant) : MASTER -> M1, M2, ING5 ; DOCTORAT -> DOCTORANT ;
       LICENCE -> LICENCE ; DIPLOME -> CHERCHEUR ;
    3. chercheur (RESEARCHER) : CHERCHEUR (chercheur independant), POSTDOC si son plus haut diplome est un post-doctorat.
    """
    answers = _answers(user_id, "ETUDIANT")
    precis = answers.get("niveau_etudes_precis")
    if precis in ref.NIVEAUX_ETUDES:
        # Un chercheur independant reste aussi « chercheur de niveau équivalent ».
        return list(dict.fromkeys([precis, *(["CHERCHEUR"] if "RESEARCHER" in roles else [])]))
    statut = answers.get("statut_academique")
    if statut not in ref.NIVEAUX_PAR_STATUT_ACADEMIQUE and "STUDENT" in roles:
        from accounts.models import StudentProfile
        from registration.linked import _kyu_values, validated_kyu

        kyu = validated_kyu(user_id)
        if kyu is not None:
            statut = _kyu_values(kyu).get("kyu.level")
        if statut not in ref.NIVEAUX_PAR_STATUT_ACADEMIQUE:
            statut = StudentProfile.objects.filter(user_id=user_id).values_list("level", flat=True).first()
    niveaux = list(ref.NIVEAUX_PAR_STATUT_ACADEMIQUE.get(statut or "", ()))
    if "RESEARCHER" in roles:
        from accounts.models import ResearcherProfile

        degree = ResearcherProfile.objects.filter(user_id=user_id).values_list("highest_degree", flat=True).first()
        niveaux += ["CHERCHEUR"] + (["POSTDOC"] if degree == "POST_DOCTORAT" else [])
    return list(dict.fromkeys(niveaux))


def profil_candidat(auth: AuthContext) -> ProfilRoutage:
    """Etudiant ou chercheur : formation declaree (domaines de la fiche, repli filiere, programme, faculte) et niveau."""
    from accounts.models import ResearcherProfile, StudentProfile
    from matching.profiles import tokens

    answers = _answers(auth.user_id, "ETUDIANT")
    texts: list = [answers.get("filiere"), answers.get("faculte")]
    if "STUDENT" in auth.roles:
        sp = StudentProfile.objects.filter(user_id=auth.user_id).first()
        if sp is not None:
            texts += [sp.program, sp.faculty, sp.skills or []]
    if "RESEARCHER" in auth.roles:
        rp = ResearcherProfile.objects.filter(user_id=auth.user_id).first()
        if rp is not None:
            texts += [rp.research_domains or []]
    domaines, source = _domain_set(answers, *texts)
    niveaux = niveaux_profil(auth.user_id, auth.roles)
    base = "/chercheur" if "RESEARCHER" in auth.roles and "STUDENT" not in auth.roles else "/etudiant"
    manquants = []
    if not domaines:
        manquants.append("Renseignez votre domaine de compétence et votre filière dans votre fiche d'enregistrement.")
    if not niveaux:
        manquants.append("Précisez votre niveau d'études (master 1, master 2, ingénieur, doctorat) dans votre fiche d'enregistrement.")
    return ProfilRoutage(
        domaines=domaines,
        niveaux=niveaux,
        source=source,
        manquants=manquants,
        mots=tokens(*texts),
        fiche_href=f"{base}/fiche-enregistrement",
    )


def profil_professeur(auth: AuthContext) -> ProfilRoutage:
    """Specialite declaree : fiche FE-GCL-ENCADREUR (domaine, autres domaines, sous-specialite), repli profil encadreur."""
    from accounts.models import MentorProfile
    from matching.profiles import tokens

    answers = _answers(auth.user_id, "ENCADREUR")
    mentor = MentorProfile.objects.filter(user_id=auth.user_id).first()
    texts: list = [answers.get("sous_specialite")]
    if mentor is not None:
        texts += [mentor.expertise_areas or [], mentor.title, mentor.department]
    domaines, source = _domain_set(answers, *texts)
    manquants = [] if domaines else ["Renseignez votre domaine principal et votre sous-spécialité dans votre fiche d'enregistrement."]
    return ProfilRoutage(
        domaines=domaines, source=source, manquants=manquants, mots=tokens(*texts), fiche_href="/professeur/fiche-enregistrement"
    )


def profil_centre(auth: AuthContext) -> ProfilRoutage:
    """Domaines declares du centre : fiche FE-GCL-LABORATOIRE (domaine principal, domaines complementaires, axes)."""
    from matching.profiles import tokens

    answers = _answers(auth.user_id, "LABORATOIRE")
    texts: list = [answers.get("axes")]
    domaines, source = _domain_set(answers, *texts)
    manquants = [] if domaines else ["Renseignez le domaine de recherche de votre structure dans votre fiche d'enregistrement."]
    return ProfilRoutage(
        domaines=domaines, source=source, manquants=manquants, mots=tokens(*texts), fiche_href="/centre-recherche/fiche-enregistrement"
    )


# --- Regles par espace ---------------------------------------------------------------------------------------------------


def _domaines_q(domaines: list[str]) -> Q:
    """Sujets dont les domaines recoupent `domaines` (aucun domaine declare : aucun sujet)."""
    q = Q(pk__in=[])
    for d in domaines:
        q |= Q(domaines__contains=[d])
    return q


def _niveaux_admis(niveaux: list[str]) -> list[str]:
    """Niveaux du profil effectivement ouverts (la licence reste fermee tant que `SUJETS_LICENCE_OUVERTE` est faux)."""
    return [n for n in niveaux if n != "LICENCE"]


def _niveaux_q(niveaux: list[str]) -> Q:
    q = Q(pk__in=[])
    for n in _niveaux_admis(niveaux):
        q |= Q(niveaux_admis__contains=[n])
    if "LICENCE" in niveaux and getattr(settings, "SUJETS_LICENCE_OUVERTE", False):
        q |= Q(licence_conditionnelle=True)
    return q


def niveau_compatible(sujet: Sujet, niveaux: list[str]) -> bool:
    """Meme regle que `_niveaux_q`, sur un objet (controle de la candidature et grisage des cartes)."""
    if set(_niveaux_admis(niveaux)) & set(sujet.niveaux_admis or []):
        return True
    return "LICENCE" in niveaux and sujet.licence_conditionnelle and bool(getattr(settings, "SUJETS_LICENCE_OUVERTE", False))


def motif_niveau(sujet: Sujet, niveaux: list[str]) -> str:
    """Raison affichee sur une carte grisee : niveau du profil hors des niveaux admis du cahier."""
    admis = ", ".join(ref.NIVEAUX_ETUDES.get(n, n).lower() for n in sujet.niveaux_admis) or "non précisé"
    if not niveaux:
        return f"Niveau d'études non renseigné dans votre fiche. Niveaux admis : {admis}."
    if "LICENCE" in niveaux and sujet.licence_conditionnelle:
        return f"Ouvert à la licence seulement lorsque ce niveau sera ouvert. Niveaux admis : {admis}."
    mine = ", ".join(ref.NIVEAUX_ETUDES.get(n, n).lower() for n in niveaux)
    return f"Votre niveau ({mine}) ne figure pas parmi les niveaux admis : {admis}."


def for_student(auth: AuthContext) -> QuerySet[Sujet]:
    """
    Etudiant et jeune chercheur (doc 1 §4.1) : domaines du sujet (filiere + disciplines) ∩ domaines de la formation
    declaree, ET niveau du profil ∈ niveaux admis. Sert aux espaces etudiant (STUDENT) et chercheur (RESEARCHER).
    """
    return for_student_profile(profil_candidat(auth))


def for_student_profile(profil: ProfilRoutage) -> QuerySet[Sujet]:
    return published().filter(_domaines_q(profil.domaines)).filter(_niveaux_q(profil.niveaux))


def same_domain_other_level(profil: ProfilRoutage) -> QuerySet[Sujet]:
    """Sujets de la formation de l'etudiant mais d'un autre niveau : affiches GRISES, avec le motif (hors routage)."""
    return published().filter(_domaines_q(profil.domaines)).exclude(_niveaux_q(profil.niveaux))


def for_professor(auth: AuthContext) -> QuerySet[Sujet]:
    """Professeur et encadreur (doc 1 §4.2) : disciplines du sujet (ses domaines) ∩ specialite declaree."""
    return published().filter(_domaines_q(profil_professeur(auth).domaines))


def _filieres_q(domaines: list[str]) -> Q:
    """Sujets dont la filiere (ou la filiere de rattachement des TRANSVERSAL) couvre l'un des domaines."""
    filieres = [f for f, ds in dom.FILIERE_DOMAINS.items() if set(ds) & set(domaines)]
    return Q(filiere__in=filieres) | Q(filiere__isnull=True, filiere_rattachement__in=filieres) if filieres else Q(pk__in=[])


def for_research_center(auth: AuthContext) -> QuerySet[Sujet]:
    """Centre de recherche (doc 1 §4.3) : (`FILIERE_DOMAINS[filiere]` ∪ domaines du sujet) ∩ domaines declares du centre."""
    domaines = profil_centre(auth).domaines
    return published().filter(_domaines_q(domaines) | _filieres_q(domaines))


def for_sme(auth: AuthContext) -> QuerySet[Sujet]:
    """MPME et start-up (Lot 2b) : regle et repli documentes dans `sujets.capacite.filtre_mpme`."""
    from sujets.capacite import filtre_mpme

    return published().filter(filtre_mpme(auth.user_id))


def secteur_principal(auth: AuthContext) -> str | None:
    """Secteur de la fiche entreprise (code de `SECTEUR_GUICHETS`), libelle libre rapproche sans accents ; None si inconnu."""
    from accounts.models import CompanyProfile
    from core.text import normalize_text

    sector = CompanyProfile.objects.filter(user_id=auth.user_id).values_list("sector", flat=True).first()
    if not sector:
        return None
    if sector in dom.SECTEUR_GUICHETS:
        return sector
    norm = normalize_text(sector)
    return next((k for k in dom.SECTEUR_GUICHETS if normalize_text(k) == norm), None)


def for_principal(auth: AuthContext) -> QuerySet[Sujet]:
    """Donneur d'ordre (PRINCIPAL) et entreprise (COMPANY) : sujets publies des guichets de son secteur (Lot 1)."""
    secteur = secteur_principal(auth)
    if secteur is None:
        return Sujet.objects.none()
    return access.visible_queryset(auth).filter(publie=True, guichet__code__in=dom.guichets_for_secteur(secteur))


def for_institution(auth: AuthContext) -> QuerySet[Sujet]:
    """Institution : sujets publies a validation institutionnelle ou elle est designee (Lot 1)."""
    return access.visible_queryset(auth).filter(publie=True, institution_requise=True, institutions__id=auth.user_id).distinct()


def guichets_suivis(auth: AuthContext) -> list[str]:
    """Identifiants des guichets de l'acteur : portees de ses roles (`guichet_scopes`) et guichets dont il est responsable."""
    ids = {str(g) for g in auth.guichet_scopes}
    ids |= {str(g) for g in ResponsableGuichet.objects.filter(user_id=auth.user_id).values_list("guichet_id", flat=True)}
    return sorted(ids)


def for_guichet(auth: AuthContext) -> QuerySet[Sujet]:
    """
    Guichet et transfert de technologie (doc 1 §4.7) : tous les sujets rattaches a ses guichets (portee du role ou
    responsable de suivi du guichet), plus ceux dont il est responsable par surcharge. Personnel interne : sujets
    non publies compris (suivi des la phase « Proposé »).
    """
    ids = guichets_suivis(auth)
    base = Sujet.objects.all() if access.is_staff(auth) else published()
    return base.filter(Q(guichet_id__in=ids) | Q(responsable_override_id=auth.user_id))


def partenaires_de(auth: AuthContext) -> list[str]:
    from finance.models import PartnerMember

    return [str(p) for p in PartnerMember.objects.filter(user_id=auth.user_id, revoked_at__isnull=True).values_list("partner_id", flat=True)]


def for_partner(auth: AuthContext) -> QuerySet[Sujet]:
    """Partenaire (doc 1 §4.8) : sujets de son perimetre (`SujetPartenaire` : sujet designe, guichet ou filiere)."""
    from sujets.models import SujetPartenaire

    rows = list(SujetPartenaire.objects.filter(partner_id__in=partenaires_de(auth)).values_list("portee", "sujet_id", "guichet_id", "filiere"))
    sujets = [s for p, s, _, _ in rows if p == "SUJET"]
    guichets = [g for p, _, g, _ in rows if p == "GUICHET"]
    filieres = [f for p, _, _, f in rows if p == "FILIERE"]
    if not rows:
        return published().none()
    return published().filter(
        Q(pk__in=sujets) | Q(guichet_id__in=guichets) | Q(filiere__in=filieres) | Q(filiere__isnull=True, filiere_rattachement__in=filieres)
    )


def for_admin(auth: AuthContext) -> QuerySet[Sujet]:
    """Administrateur (doc 1 §4.9) : tous les sujets, publies ou non (regroupement par responsable : `portefeuilles`)."""
    if not access.is_staff(auth):
        return Sujet.objects.none()
    return Sujet.objects.all()


# Regle de chaque role.
_RULES = (
    (("STUDENT", "RESEARCHER"), for_student),
    (("PROFESSOR", "EXPERT"), for_professor),
    (("RESEARCH_CENTER",), for_research_center),
    (("SME",), for_sme),
    (("PRINCIPAL", "COMPANY"), for_principal),
    (("INSTITUTION",), for_institution),
    (("FOLLOWUP_OFFICER",), for_guichet),
    (("PARTNER",), for_partner),
)


def visible_sujets(auth: AuthContext | None, *, elargir: bool = False) -> QuerySet[Sujet]:
    """
    Sujets proposes par defaut a `auth` dans SON tableau de bord : union des regles de ses roles (un sujet satisfait
    par plusieurs regles n'apparait qu'une fois : c'est le meme objet). Administration, coordination et comite
    technique : tous les sujets ; responsable de suivi : les sujets de ses guichets.
    `elargir=True` (« Élargir à tout le catalogue », GCL-SPEC-VAL-2026-01 §4.1) : tout ce que l'acteur peut lire.
    """
    if elargir or auth is None:
        return access.visible_queryset(auth)
    if any(access.has(auth, p) for p in (access.MANAGE, access.READ_ALL, access.COMMITTEE)):
        return for_admin(auth)
    q = Q(pk__in=[])
    for roles, rule in _RULES:
        if set(roles) & set(auth.roles):
            q |= Q(pk__in=rule(auth).values("pk"))
    return Sujet.objects.filter(q)


def portefeuilles(queryset: QuerySet[Sujet] | None = None) -> list[dict]:
    """
    Vue de l'administrateur (doc 1 §4.9) : sujets regroupes sous leur responsable de suivi (`responsable_for` :
    surcharge du sujet, sinon responsable du guichet), avec le nombre de sujets par phase. Calcul en deux requetes.
    """
    qs = (queryset if queryset is not None else Sujet.objects.all()).select_related("guichet", "responsable_override", "version_courante")
    by_guichet = {r.guichet_id: r.user for r in ResponsableGuichet.objects.select_related("user")}
    groups: dict[str, dict] = {}
    for sujet in qs.order_by("code"):
        user = sujet.responsable_override if sujet.responsable_override_id else by_guichet.get(sujet.guichet_id)
        key = str(user.id) if user else ""
        group = groups.setdefault(
            key,
            {
                "responsable": {"id": str(user.id), "full_name": user.full_name} if user else None,
                "guichets": set(),
                "sujets": [],
                "par_phase": {},
            },
        )
        if sujet.guichet_id:
            group["guichets"].add(sujet.guichet.code)
        group["sujets"].append(sujet)
        group["par_phase"][sujet.phase] = group["par_phase"].get(sujet.phase, 0) + 1
    out = sorted(groups.values(), key=lambda g: (g["responsable"] is None, (g["responsable"] or {}).get("full_name", "")))
    for g in out:
        g["guichets"] = sorted(g["guichets"])
    return out


def responsable_for(sujet: Sujet):
    """Responsable de suivi et validation : surcharge du sujet, sinon celui de son guichet (`ResponsableGuichet`)."""
    if sujet.responsable_override_id:
        return sujet.responsable_override
    if not sujet.guichet_id:
        return None
    row = ResponsableGuichet.objects.select_related("user").filter(guichet_id=sujet.guichet_id).first()
    return row.user if row else None
