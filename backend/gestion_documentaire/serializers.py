"""Représentations JSON du module Documents (le contenu n'est jamais exposé à qui n'a pas le droit de le lire)."""

from gestion_documentaire import access
from gestion_documentaire.models import Espace, FicheDocument, Niveau, Statut, VersionDocument


def _date(valeur):
    return valeur.isoformat() if valeur else None


def version_json(version: VersionDocument, *, gestion: bool = False) -> dict:
    data = {
        "numero": version.numero,
        "statut": version.statut,
        "statut_label": Statut(version.statut).label,
        "date_adoption": _date(version.date_adoption),
        "deliberation": version.deliberation or None,
        "date_entree_vigueur": _date(version.date_entree_vigueur),
        "pages": version.pages,
        "taille": version.taille,
        "empreinte": version.empreinte,
        "code_verification": version.code_verification,
        "notes_de_version": version.notes_de_version or None,
        "a_une_source": bool(version.source_id),
        "deposee_le": _date(version.depose_le),
        "remplacee_par": version.remplacee_par.numero if version.remplacee_par_id else None,
    }
    if gestion:
        data["id"] = str(version.id)
        data["analyse_antivirale"] = version.pdf.scan_status
    return data


def actions(lecteur: access.Lecteur, fiche: FicheDocument, version: VersionDocument) -> dict:
    strict = fiche.niveau == Niveau.STRICT
    return {
        # Strictement confidentiel : consultation en ligne seulement, sans téléchargement ni impression (chapitre 3.1).
        "telecharger": not strict,
        "lecture_ecran": True,
        "source": bool(version.source_id) and access.peut_voir_source(lecteur, fiche),
        "filigrane_projet": version.statut == Statut.PROJET,
        "filigrane_nominatif": fiche.niveau in (Niveau.CONFIDENTIEL, Niveau.STRICT),
    }


def fiche_reservee(fiche: FicheDocument, lecteur: access.Lecteur, decision: access.Decision | None = None) -> dict:
    """Visiteur ou profil non autorisé : rien que la référence et le motif (chapitre 7.1, recette 1)."""
    data = {
        "reference": fiche.reference,
        "reserve": True,
        "motif": decision.code if decision else access.RESERVE,
        "message": (decision.message if decision else "")
        or ("Document réservé : connectez-vous." if not lecteur.user_id else "Accès non autorisé."),
    }
    # Document interne à résumé public (ex. politique d'acceptation des dons) : titre et résumé, jamais le fichier.
    if (
        fiche.niveau == Niveau.INTERNE
        and Espace.SITE_PUBLIC in (fiche.espaces or [])
        and fiche.resume_public
        and access.version_en_vigueur(fiche) is not None
    ):
        data.update({"titre": fiche.titre, "resume_public": fiche.resume_public})
    return data


def fiche_json(lecteur: access.Lecteur, fiche: FicheDocument, version: VersionDocument, *, versions_visibles: list | None = None) -> dict:
    vigueur = access.version_en_vigueur(fiche)
    return {
        "reference": fiche.reference,
        "reserve": False,
        "titre": fiche.titre,
        "famille": fiche.famille,
        "famille_label": fiche.get_famille_display(),
        "rubrique": fiche.rubrique,
        "rubrique_label": fiche.get_rubrique_display(),
        "niveau": fiche.niveau,
        "niveau_label": fiche.get_niveau_display(),
        "proprietaire": fiche.proprietaire,
        "instance_adoption": fiche.get_instance_adoption_display(),
        "resume_public": fiche.resume_public or None,
        "mots_cles": fiche.mots_cles,
        "abrogee": vigueur is None and fiche.versions.filter(statut=Statut.ABROGE).exists(),
        "version": version_json(version),
        "version_en_vigueur": vigueur.numero if vigueur else None,
        # Version consultée remplacée : lien « une version plus récente existe » (chapitre 6).
        "plus_recente": vigueur.numero if vigueur and vigueur.ordre > version.ordre else None,
        "versions": [version_json(v) for v in (versions_visibles or [])],
        "actions": actions(lecteur, fiche, version),
        "accuse_lecture": accuse_json(lecteur, fiche, version),
    }


def accuse_json(lecteur: access.Lecteur, fiche: FicheDocument, version: VersionDocument) -> dict | None:
    if not (fiche.lecture_obligatoire and lecteur.user_id and version.statut == Statut.ADOPTE):
        return None
    if not (lecteur.profils & set(fiche.lecture_profils or [])):
        return None
    accuse = version.accuses.filter(user_id=lecteur.user_id).first()
    return {"requis": True, "fait": accuse is not None, "le": _date(accuse.accepte_le) if accuse else None}


def resume_json(fiche: FicheDocument, version: VersionDocument) -> dict:
    """Ligne de liste (espaces, recherche) : document accessible au lecteur."""
    return {
        "reference": fiche.reference,
        "titre": fiche.titre,
        "rubrique": fiche.rubrique,
        "rubrique_label": fiche.get_rubrique_display(),
        "famille": fiche.famille,
        "famille_label": fiche.get_famille_display(),
        "niveau": fiche.niveau,
        "niveau_label": fiche.get_niveau_display(),
        "resume_public": fiche.resume_public or None,
        "version": version.numero,
        "statut": version.statut,
        "statut_label": Statut(version.statut).label,
        "date_adoption": _date(version.date_adoption),
    }


def fiche_gestion_json(fiche: FicheDocument, *, contenu: bool) -> dict:
    """Back-office. `contenu` faux (F4) : métadonnées et droits seulement, jamais le texte ni les notes des versions."""
    versions = list(fiche.versions.select_related("pdf", "remplacee_par").order_by("-ordre"))
    return {
        "id": str(fiche.id),
        "reference": fiche.reference,
        "titre": fiche.titre,
        "famille": fiche.famille,
        "rubrique": fiche.rubrique,
        "niveau": fiche.niveau,
        "espaces": fiche.espaces,
        "profils_autorises": fiche.profils_autorises,
        "profils_exclus": fiche.profils_exclus,
        "proprietaire": fiche.proprietaire,
        "titulaires": [{"id": str(u.id), "nom": u.full_name, "email": u.email} for u in fiche.titulaires.all()],
        "nominatifs": [
            {"user_id": str(d.user_id), "nom": d.user.full_name, "email": d.user.email, "effet": d.effet}
            for d in fiche.designations.select_related("user").order_by("user__full_name")
        ],
        "instance_adoption": fiche.instance_adoption,
        "resume_public": fiche.resume_public,
        "mots_cles": fiche.mots_cles,
        "prochaine_revision": _date(fiche.prochaine_revision),
        "lecture_obligatoire": fiche.lecture_obligatoire,
        "lecture_profils": fiche.lecture_profils,
        "taille_max_mo": fiche.taille_max_mo,
        "decision_taille": fiche.decision_taille,
        "version_prevue": fiche.version_prevue,
        "fichier_attendu": fiche.fichier_attendu,
        "statut_courant": _statut_courant(versions),
        "versions": [version_json(v, gestion=True) if contenu else _version_meta(v) for v in versions],
        "cree_le": _date(fiche.cree_le),
    }


def _version_meta(version: VersionDocument) -> dict:
    return {"id": str(version.id), "numero": version.numero, "statut": version.statut, "statut_label": Statut(version.statut).label}


def _statut_courant(versions: list) -> str | None:
    for statut in (Statut.ADOPTE, Statut.PROJET, Statut.BROUILLON, Statut.ABROGE, Statut.REMPLACE):
        if any(v.statut == statut for v in versions):
            return statut
    return None
