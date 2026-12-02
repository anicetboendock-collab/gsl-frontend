"""
Services du registre des classeurs (specification GCL-CLS-2026-01-DEV).

- Enregistrement d'une version de modele (section 4) : maquette controlee, empreinte de structure de reference.
- Delivrance d'un exemplaire numerote (section 5.2), depuis le compte du titulaire.
- Depot (section 7) : controles dans l'ordre de la section 7.1, issues de la section 7.2, rapport de la section 7.3.
- Verification publique (section 9) : jamais de nom complet, de contenu ni de montant.
- Revocation et retrait d'une version (section 10).

Controle de propriete (anti-BOLA) : un exemplaire n'est lisible que par son titulaire, un delegataire actif ou un compte
`classeur:read-all` ; sinon 404, comme un identifiant inconnu.
"""

from __future__ import annotations

import datetime
import re
import secrets

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from classeurs import analyse, gcl_emp, generation, recalcul
from classeurs.models import (
    Delegation,
    Depot,
    Exemplaire,
    IssueDepot,
    OrigineVersion,
    Outil,
    Recalcul,
    StatutExemplaire,
    StatutRecalcul,
    StatutVersionModele,
    TypeExemplaire,
    VersionExemplaire,
    VersionModele,
)
from core.antivirus import CLEAN, INFECTED, NOT_SCANNED, scan_bytes
from core.audit import write_audit_log
from core.crypto import encrypt_text, sha256_hex
from core.errors import CodedError, ConflictError, ForbiddenError, NotFoundError, ValidationError
from core.permissions import AuthContext
from core.storage import put_encrypted_object, retrieve_decrypted_document

USE, READ_ALL, MANAGE = "classeur:use", "classeur:read-all", "classeur:manage"
MESSAGE_INCONNU = "Exemplaire inconnu : téléchargez un exemplaire depuis votre compte."
_IDENTIFIANT = re.compile(r"^GCL-CLS-[A-Z0-9][A-Z0-9-]{1,40}-(\d{6}|MODELE)$")
TYPE_AFFICHE = {
    TypeExemplaire.TRAVAIL: "Exemplaire de travail, numéroté et délivré par la plateforme à son titulaire.",
    TypeExemplaire.RESULTAT: "Résultat officiel produit par la plateforme : aucune modification n'est admise.",
}


# --- Utilitaires ------------------------------------------------------------------------------------------------------


def enabled() -> bool:
    return bool(getattr(settings, "CLASSEURS_ENABLED", False))


def assert_enabled() -> None:
    if not enabled():
        raise CodedError(404, "CLASSEURS_DISABLED", "Le contrôle des classeurs n'est pas encore ouvert.")


def url_verification(identifiant: str) -> str:
    return f"{settings.CLASSEURS_VERIFICATION_BASE_URL.rstrip('/')}/verifier/classeur/{identifiant}"


def identifiant_valide(identifiant: str) -> bool:
    return bool(_IDENTIFIANT.match(identifiant or ""))


def initiales(nom: str) -> str:
    """« Jean-Pierre Mukendi » -> « J.-P. M. » : jamais le nom complet sur la page publique."""
    mots = []
    for mot in (nom or "").split():
        parties = [p for p in mot.split("-") if p]
        if parties:
            mots.append("-".join(f"{p[0].upper()}." for p in parties))
    return " ".join(mots)


def _heure_kinshasa(moment: datetime.datetime) -> tuple[str, str]:
    local = timezone.localtime(moment)
    return local.isoformat(timespec="seconds"), local.strftime("%d/%m/%Y à %H h %M") + " (heure de Kinshasa)"


def _version_libelle(version: VersionModele) -> str:
    return version.libelle_version or version.version


# --- Versions de modele (administration) ------------------------------------------------------------------------------


def get_outil(code: str) -> Outil:
    outil = Outil.objects.filter(code=code).first()
    if not outil:
        raise NotFoundError("Outil inconnu.")
    return outil


def version_en_vigueur(outil: Outil) -> VersionModele | None:
    return outil.versions.filter(statut=StatutVersionModele.EN_VIGUEUR).first()


def enregistrer_version(
    auth: AuthContext, *, outil_code: str, version: str, libelle_version: str, data: bytes, nom_fichier: str
) -> VersionModele:
    """Section 4 : la plateforme calcule et conserve l'empreinte de structure de reference du modele depose."""
    outil = get_outil(outil_code)
    analyse.controler_fichier(data, nom_fichier)
    try:
        maquette = generation.lire_maquette(data)
    except generation.MaquetteNonConforme as exc:
        raise ValidationError(f"Modèle non conforme à la maquette du classeur pilote : {exc}") from exc
    resultat = analyse.analyser(data, avec_deverrouillees=True)
    identite = resultat.get("identite") or {}
    if identite.get("type") != TypeExemplaire.MODELE:
        raise ValidationError("Le fichier n'est pas un modèle : la clé « type » de la feuille « _identite » doit valoir MODELE.")
    if identite.get("outil") != outil.reference:
        raise ValidationError(f"Ce modèle porte l'outil « {identite.get('outil')} » et non « {outil.reference} ».")
    if outil.versions.filter(version=version).exists():
        raise ConflictError("Cette version du modèle est déjà enregistrée : incrémentez le numéro de version.")
    stocke = put_encrypted_object(data, f"classeurs/modeles/{outil.code}", nom_fichier)
    maintenant = timezone.now()
    with transaction.atomic():
        Outil.objects.select_for_update().get(pk=outil.pk)
        precedente = version_en_vigueur(outil)
        if precedente:
            precedente.statut, precedente.remplacee_le = StatutVersionModele.REMPLACEE, maintenant
            precedente.save(update_fields=["statut", "remplacee_le"])
        nouvelle = VersionModele.objects.create(
            outil=outil,
            version=version,
            libelle_version=libelle_version or version,
            identifiant_modele=identite.get("id_exemplaire") or f"GCL-CLS-{outil.code}-MODELE",
            empreinte_structure=resultat["empreinte_structure"],
            empreinte_donnees=resultat["empreinte_donnees"],
            sha256_fichier=stocke["checksum_sha256"],
            taille_octets=len(data),
            nom_fichier=nom_fichier[:200],
            storage_key=stocke["storage_key"],
            feuilles=resultat["feuilles"],
            cellules=resultat["cellules"],
            deverrouillees=resultat.get("deverrouillees", {}),
            maquette=maquette,
            enregistree_par_id=auth.user_id,
            mise_en_ligne_le=maintenant,
        )
        write_audit_log(
            user_id=auth.user_id,
            action="classeur.modele.enregistrement",
            resource_type="VersionModele",
            resource_id=nouvelle.id,
            after={
                "outil": outil.code,
                "version": version,
                "empreinteStructure": nouvelle.empreinte_structure,
                "remplace": str(precedente.id) if precedente else None,
            },
        )
    return nouvelle


def retirer_version(auth: AuthContext, version_id, motif: str) -> VersionModele:
    """Une version retiree ne delivre plus d'exemplaire et ses exemplaires sont refuses au depot (section 7.1, controle 4)."""
    version = VersionModele.objects.filter(id=_uuid(version_id)).select_related("outil").first()
    if not version:
        raise NotFoundError("Version de modèle introuvable.")
    if version.statut == StatutVersionModele.RETIREE:
        raise ConflictError("Cette version est déjà retirée.")
    avant = version.statut
    version.statut, version.retiree_le, version.retiree_par_id, version.motif_retrait = (
        StatutVersionModele.RETIREE,
        timezone.now(),
        auth.user_id,
        motif,
    )
    with transaction.atomic():
        version.save(update_fields=["statut", "retiree_le", "retiree_par", "motif_retrait"])
        write_audit_log(
            user_id=auth.user_id,
            action="classeur.modele.retrait",
            resource_type="VersionModele",
            resource_id=version.id,
            before={"statut": avant},
            after={"statut": version.statut, "motif": motif},
        )
    return version


def _uuid(value):
    import uuid

    try:
        return uuid.UUID(str(value))
    except ValueError:
        return None


# --- Delivrance (section 5.2) -----------------------------------------------------------------------------------------


def outils_disponibles(auth: AuthContext) -> list[dict]:
    out = []
    for outil in Outil.objects.filter(actif=True):
        if not any(role in outil.roles for role in auth.roles):
            continue
        version = version_en_vigueur(outil)
        out.append(
            {
                "code": outil.code,
                "reference": outil.reference,
                "libelle": outil.libelle,
                "version": version.version if version else None,
                "disponible": bool(version),
            }
        )
    return out


def delivrer(auth: AuthContext, outil_code: str, *, titulaire_nom: str, type_exemplaire: str = TypeExemplaire.TRAVAIL) -> Exemplaire:
    """Etapes 1 a 7 de la section 5.2 : identite, QR code, code-barres, protection, empreintes, copie exacte, journal."""
    outil = get_outil(outil_code)
    if not outil.actif or not any(role in outil.roles for role in auth.roles):
        raise ForbiddenError("Cet outil n'est pas proposé à votre profil.")
    version = version_en_vigueur(outil)
    if version is None:
        raise ConflictError("Aucun modèle de cet outil n'est enregistré : le classeur ne peut pas être délivré pour l'instant.")
    modele = retrieve_decrypted_document(version.storage_key)
    if sha256_hex(modele) != version.sha256_fichier:
        raise ConflictError("Le modèle enregistré est altéré : délivrance suspendue, l'Incubateur est prévenu.")
    maintenant = timezone.now()
    iso, affiche = _heure_kinshasa(maintenant)
    mot_de_passe = secrets.token_urlsafe(24)
    with transaction.atomic():
        verrou = Outil.objects.select_for_update().get(pk=outil.pk)
        verrou.dernier_numero += 1
        verrou.save(update_fields=["dernier_numero"])
        identifiant = f"GCL-CLS-{outil.code}-{verrou.dernier_numero:06d}"
        identite = generation.Identite(
            id_exemplaire=identifiant,
            outil=outil.reference,
            version_outil=version.version,
            type=type_exemplaire,
            delivre_le=iso,
            titulaire=str(auth.user_id),
            empreinte_structure=version.empreinte_structure,
            empreinte_donnees=version.empreinte_donnees,
            url_verification=url_verification(identifiant),
        )
        fichier = generation.fabriquer(
            modele,
            maquette=version.maquette,
            identite=identite,
            affichage=generation.AffichageControle(
                outil=f"{outil.libelle} ({outil.reference})",
                version=_version_libelle(version),
                type=TYPE_AFFICHE.get(type_exemplaire, type_exemplaire),
                delivre_le=affiche,
                titulaire=titulaire_nom,
            ),
            mot_de_passe=mot_de_passe,
        )
        # Etape 5 : empreintes du fichier delivre (fichier produit par la plateforme : analyse dans le processus).
        resultat = gcl_emp.analyser(fichier)
        if resultat["empreinte_structure"] != version.empreinte_structure:
            raise ConflictError("L'exemplaire produit ne correspond pas au modèle enregistré : délivrance annulée.")
        stocke = put_encrypted_object(fichier, f"classeurs/exemplaires/{outil.code}", f"{identifiant}.xlsx")
        exemplaire = Exemplaire.objects.create(
            identifiant=identifiant,
            outil=outil,
            version_modele=version,
            numero=verrou.dernier_numero,
            type=type_exemplaire,
            titulaire_id=auth.user_id,
            titulaire_nom=titulaire_nom[:200],
            delivre_le=maintenant,
            empreinte_structure=resultat["empreinte_structure"],
            empreinte_donnees=resultat["empreinte_donnees"],
            sha256_fichier=stocke["checksum_sha256"],
            taille_octets=len(fichier),
            storage_key=stocke["storage_key"],
            mot_de_passe_chiffre=encrypt_text(mot_de_passe),
        )
        VersionExemplaire.objects.create(
            exemplaire=exemplaire,
            numero=0,
            origine=OrigineVersion.DELIVRANCE,
            auteur_id=auth.user_id,
            empreinte_structure=resultat["empreinte_structure"],
            empreinte_donnees=resultat["empreinte_donnees"],
            sha256_fichier=stocke["checksum_sha256"],
            taille_octets=len(fichier),
            storage_key=stocke["storage_key"],
            cellules=resultat["cellules"],
            saisies=resultat["saisies"],
            valeurs_affichees=resultat["valeurs_affichees"],
        )
        write_audit_log(
            user_id=auth.user_id,
            action="classeur.delivrance",
            resource_type="Exemplaire",
            resource_id=exemplaire.id,
            after={
                "identifiant": identifiant,
                "outil": outil.code,
                "version": version.version,
                "type": type_exemplaire,
                "empreinteStructure": exemplaire.empreinte_structure,
                "empreinteDonnees": exemplaire.empreinte_donnees,
            },
        )
    return exemplaire


# --- Acces a un exemplaire (anti-BOLA) --------------------------------------------------------------------------------


def _delegataire(auth: AuthContext, exemplaire: Exemplaire) -> bool:
    return Delegation.objects.filter(exemplaire=exemplaire, delegataire_id=_uuid(auth.user_id), revoquee_le__isnull=True).exists()


def est_titulaire_ou_delegue(auth: AuthContext, exemplaire: Exemplaire) -> bool:
    return str(exemplaire.titulaire_id) == str(auth.user_id) or _delegataire(auth, exemplaire)


def exemplaire_lisible(auth: AuthContext, identifiant: str) -> Exemplaire:
    exemplaire = Exemplaire.objects.filter(identifiant=identifiant).select_related("outil", "version_modele", "titulaire").first()
    if exemplaire and (auth.has(READ_ALL) or est_titulaire_ou_delegue(auth, exemplaire)):
        return exemplaire
    raise NotFoundError("Exemplaire introuvable.")


def mes_exemplaires(auth: AuthContext):
    return Exemplaire.objects.filter(titulaire_id=_uuid(auth.user_id)).select_related("outil", "version_modele").order_by("-delivre_le")


def derniere_version(exemplaire: Exemplaire) -> VersionExemplaire:
    return exemplaire.versions.order_by("-numero").first()


def fichier_version(exemplaire: Exemplaire, numero: int | None) -> tuple[bytes, str]:
    version = exemplaire.versions.filter(numero=numero).first() if numero is not None else exemplaire.versions.filter(numero=0).first()
    if version is None:
        raise NotFoundError("Version introuvable.")
    data = retrieve_decrypted_document(version.storage_key)
    suffixe = "" if version.numero == 0 else f"-v{version.numero}"
    return data, f"{exemplaire.identifiant}{suffixe}.xlsx"


# --- Depot (section 7) ------------------------------------------------------------------------------------------------


def _analyser_depot(data: bytes, nom_fichier: str) -> tuple[dict, str]:
    """Controle 1 (fichier), analyse antivirale comme pour les autres pieces, puis analyse en processus isole."""
    analyse.controler_fichier(data, nom_fichier)
    verdict, signature = scan_bytes(data)
    if verdict == INFECTED:
        write_audit_log(
            action="classeur.depot.infecte", resource_type="Exemplaire", after={"signature": signature, "nomFichier": nom_fichier[:120]}
        )
        raise analyse.FichierRefuse("Classeur refusé : l'analyse antivirale a détecté un contenu malveillant.", "CLASSEUR_INFECTE")
    if verdict not in (CLEAN, NOT_SCANNED):
        raise CodedError(
            503, "ANTIVIRUS_INDISPONIBLE", "L'analyse antivirale est momentanément indisponible : réessayez dans quelques instants."
        )
    return analyse.analyser(data), verdict


def _exemplaire_du_fichier(resultat: dict, attendu: str | None) -> Exemplaire:
    """Controle 2 : feuille « _identite » presente et identifiant connu du registre."""
    identite = resultat.get("identite") or {}
    identifiant = identite.get("id_exemplaire") or ""
    exemplaire = Exemplaire.objects.filter(identifiant=identifiant).select_related("version_modele", "outil").first() if identifiant else None
    if exemplaire is None:
        raise CodedError(422, "CLASSEUR_INCONNU", MESSAGE_INCONNU)
    if attendu and attendu != identifiant:
        raise ValidationError(f"Ce fichier porte l'identifiant {identifiant}, et non {attendu}.")
    return exemplaire


def _controler_statut(exemplaire: Exemplaire) -> None:
    """Controle 4 : ni revoque, ni d'une version d'outil retiree (ou remplacee depuis plus du delai parametre)."""
    nouveau = " Téléchargez un nouvel exemplaire depuis votre compte."
    if exemplaire.statut == StatutExemplaire.REVOQUE:
        date = timezone.localtime(exemplaire.revoque_le).strftime("%d/%m/%Y") if exemplaire.revoque_le else ""
        raise CodedError(409, "CLASSEUR_REVOQUE", f"Exemplaire révoqué le {date}.{nouveau}")
    version = exemplaire.version_modele
    if version.statut == StatutVersionModele.RETIREE:
        raise CodedError(409, "CLASSEUR_VERSION_RETIREE", f"La version {version.version} de cet outil a été retirée.{nouveau}")
    if version.statut == StatutVersionModele.REMPLACEE and version.remplacee_le:
        limite = version.remplacee_le + datetime.timedelta(days=int(settings.CLASSEURS_DELAI_VERSION_PRECEDENTE_JOURS))
        if timezone.now() > limite:
            raise CodedError(
                409,
                "CLASSEUR_VERSION_REMPLACEE",
                f"La version {version.version} de cet outil a été remplacée et n'est plus acceptée depuis le "
                f"{timezone.localtime(limite).strftime('%d/%m/%Y')}.{nouveau}",
            )


def rapport_comparaison(reference: VersionExemplaire, resultat: dict) -> tuple[list[dict], bool, bool]:
    """(ecarts, structure conforme, donnees identiques) entre la derniere version enregistree et le fichier depose."""
    modele = reference.exemplaire.version_modele
    ecarts = gcl_emp.comparer(reference.cellules, resultat["cellules"], deverrouillees_modele=modele.deverrouillees, ordre=modele.feuilles)
    feuilles_modele = [f for f in modele.feuilles if f not in gcl_emp.EXCLUES]
    feuilles_depot = [f for f in resultat["feuilles"] if f not in gcl_emp.EXCLUES]
    if feuilles_depot != feuilles_modele:
        ecarts.insert(
            0,
            {
                "nature": "STRUCTURE",
                "feuille": "(classeur)",
                "cellule": "",
                "libelle_ligne": "Liste et ordre des feuilles",
                "libelle_colonne": None,
                "avant": " | ".join(feuilles_modele),
                "apres": " | ".join(feuilles_depot),
            },
        )
    structure = resultat["empreinte_structure"] == modele.empreinte_structure and not any(e["nature"] == "STRUCTURE" for e in ecarts)
    donnees = resultat["empreinte_donnees"] == reference.empreinte_donnees and not any(e["nature"] == "DONNEE" for e in ecarts)
    return ecarts, structure, donnees


def deposer(auth: AuthContext, data: bytes, nom_fichier: str, *, attendu: str | None = None) -> Depot:
    """Controles 1 a 6 de la section 7.1 dans l'ordre, puis issue de la section 7.2."""
    resultat, verdict = _analyser_depot(data, nom_fichier)
    exemplaire = _exemplaire_du_fichier(resultat, attendu)
    if not est_titulaire_ou_delegue(auth, exemplaire):
        write_audit_log(user_id=auth.user_id, action="classeur.depot.refus_titulaire", resource_type="Exemplaire", resource_id=exemplaire.id)
        raise ForbiddenError("Cet exemplaire n'appartient pas à votre compte et son titulaire ne vous a pas délégué son dépôt.")
    _controler_statut(exemplaire)
    stocke = put_encrypted_object(data, f"classeurs/depots/{exemplaire.outil.code}", nom_fichier)
    a_recalculer = None
    with transaction.atomic():
        exemplaire = Exemplaire.objects.select_for_update().select_related("version_modele", "outil").get(pk=exemplaire.pk)
        reference = derniere_version(exemplaire)
        ecarts, structure, donnees = rapport_comparaison(reference, resultat)
        nouvelle_version = None
        if exemplaire.type == TypeExemplaire.RESULTAT:
            issue = IssueDepot.CONFORME if structure and donnees else IssueDepot.NON_CONFORME
            if issue == IssueDepot.NON_CONFORME:
                exemplaire.statut = StatutExemplaire.NON_CONFORME
            elif exemplaire.statut != StatutExemplaire.NON_CONFORME:
                exemplaire.statut = StatutExemplaire.CONFORME
        elif not structure:
            issue = IssueDepot.REFUSE_STRUCTURE
        elif donnees:
            issue = IssueDepot.SANS_MODIFICATION
        else:
            issue = IssueDepot.NOUVELLE_VERSION
            nouvelle_version = VersionExemplaire.objects.create(
                exemplaire=exemplaire,
                numero=reference.numero + 1,
                origine=OrigineVersion.DEPOT,
                auteur_id=auth.user_id,
                empreinte_structure=resultat["empreinte_structure"],
                empreinte_donnees=resultat["empreinte_donnees"],
                sha256_fichier=stocke["checksum_sha256"],
                taille_octets=len(data),
                storage_key=stocke["storage_key"],
                cellules=resultat["cellules"],
                saisies=resultat["saisies"],
                valeurs_affichees=resultat["valeurs_affichees"],
                rapport=ecarts,
            )
            exemplaire.statut, exemplaire.derniere_version = StatutExemplaire.DEPOSE, nouvelle_version.numero
            a_recalculer = nouvelle_version
        exemplaire.dernier_depot_le = timezone.now()
        exemplaire.save(update_fields=["statut", "derniere_version", "dernier_depot_le"])
        depot = Depot.objects.create(
            exemplaire=exemplaire,
            deposant_id=auth.user_id,
            nom_fichier=nom_fichier[:255],
            sha256_fichier=stocke["checksum_sha256"],
            taille_octets=len(data),
            storage_key=stocke["storage_key"],
            analyse_antivirale=verdict,
            issue=issue,
            structure_conforme=structure,
            donnees_identiques=donnees,
            empreinte_structure=resultat["empreinte_structure"],
            empreinte_donnees=resultat["empreinte_donnees"],
            version=nouvelle_version,
            version_comparee=reference.numero,
            rapport=ecarts,
        )
        write_audit_log(
            user_id=auth.user_id,
            action="classeur.depot",
            resource_type="Exemplaire",
            resource_id=exemplaire.id,
            after={
                "identifiant": exemplaire.identifiant,
                "issue": issue,
                "version": nouvelle_version.numero if nouvelle_version else None,
                "ecarts": len(ecarts),
                "antivirus": verdict,
            },
        )
        if a_recalculer is not None:
            _programmer_recalcul(a_recalculer)
    return depot


def _programmer_recalcul(version: VersionExemplaire) -> None:
    """Section 8 : en tache de fond si un moteur est configure ; sinon le recalcul est consigne « non installe »."""
    if not recalcul.moteur().disponible():
        Recalcul.objects.create(
            version=version,
            moteur=recalcul.moteur().nom,
            statut=StatutRecalcul.INDISPONIBLE,
            message="Aucun moteur de recalcul n'est installé sur le serveur : aucun résultat officiel n'est produit pour cette version.",
        )
        return
    from classeurs import tasks

    version_id = str(version.id)
    transaction.on_commit(lambda: tasks.recalculer_version.delay(version_id))


def executer_recalcul(version_id: str) -> Recalcul:
    version = VersionExemplaire.objects.select_related("exemplaire__version_modele").get(id=version_id)
    modele_version = version.exemplaire.version_modele
    moteur = recalcul.moteur()
    try:
        sortie = recalcul.recalculer(
            retrieve_decrypted_document(modele_version.storage_key),
            version.saisies,
            modele_version.deverrouillees,
            version.valeurs_affichees,
            moteur,
        )
    except recalcul.MoteurIndisponible as exc:
        return Recalcul.objects.create(version=version, moteur=moteur.nom, statut=StatutRecalcul.ECHEC, message=str(exc))
    with transaction.atomic():
        resultat = Recalcul.objects.create(
            version=version, moteur=sortie["moteur"], statut=StatutRecalcul.TERMINE, resultats=sortie["resultats"], ecarts=sortie["ecarts"]
        )
        if sortie["ecarts"]:
            # Alerte du responsable du suivi : evenement journalise (le routage vers son tableau de bord reste a brancher).
            write_audit_log(
                action="classeur.resultat_ecart",
                resource_type="Exemplaire",
                resource_id=version.exemplaire_id,
                after={"version": version.numero, "ecarts": len(sortie["ecarts"])},
            )
    return resultat


def comparer_fichier(auth: AuthContext, identifiant: str, data: bytes, nom_fichier: str) -> dict:
    """Comparaison d'un fichier a l'exemplaire enregistre, sans rien enregistrer (titulaire, Incubateur, suivi)."""
    exemplaire = exemplaire_lisible(auth, identifiant)
    resultat, _ = _analyser_depot(data, nom_fichier)
    identite = resultat.get("identite") or {}
    reference = derniere_version(exemplaire)
    ecarts, structure, donnees = rapport_comparaison(reference, resultat)
    write_audit_log(
        user_id=auth.user_id,
        action="classeur.comparaison",
        resource_type="Exemplaire",
        resource_id=exemplaire.id,
        after={"ecarts": len(ecarts), "identifiantFichier": identite.get("id_exemplaire")},
    )
    return {
        "identifiant_fichier": identite.get("id_exemplaire"),
        "meme_exemplaire": identite.get("id_exemplaire") == exemplaire.identifiant,
        "version_comparee": reference.numero,
        "structure_conforme": structure,
        "donnees_identiques": donnees,
        "ecarts": ecarts,
    }


def comparer_versions(exemplaire: Exemplaire, de: int, a: int) -> list[dict]:
    versions = {v.numero: v for v in exemplaire.versions.filter(numero__in=[de, a])}
    if de not in versions or a not in versions:
        raise NotFoundError("Version introuvable.")
    modele = exemplaire.version_modele
    return gcl_emp.comparer(versions[de].cellules, versions[a].cellules, deverrouillees_modele=modele.deverrouillees, ordre=modele.feuilles)


def get_depot(auth: AuthContext, identifiant: str, depot_id) -> Depot:
    exemplaire = exemplaire_lisible(auth, identifiant)
    depot = exemplaire.depots.filter(id=_uuid(depot_id)).select_related("deposant", "version").first()
    if not depot:
        raise NotFoundError("Dépôt introuvable.")
    return depot


# --- Revocation (section 10) ------------------------------------------------------------------------------------------


def revoquer(auth: AuthContext, identifiant: str, motif: str) -> Exemplaire:
    exemplaire = Exemplaire.objects.filter(identifiant=identifiant).first()
    if not exemplaire:
        raise NotFoundError("Exemplaire introuvable.")
    if exemplaire.statut == StatutExemplaire.REVOQUE:
        raise ConflictError("Cet exemplaire est déjà révoqué.")
    avant = exemplaire.statut
    exemplaire.statut, exemplaire.revoque_le, exemplaire.revoque_par_id, exemplaire.motif_revocation = (
        StatutExemplaire.REVOQUE,
        timezone.now(),
        auth.user_id,
        motif,
    )
    with transaction.atomic():
        exemplaire.save(update_fields=["statut", "revoque_le", "revoque_par", "motif_revocation"])
        write_audit_log(
            user_id=auth.user_id,
            action="classeur.revocation",
            resource_type="Exemplaire",
            resource_id=exemplaire.id,
            before={"statut": avant},
            after={"statut": exemplaire.statut, "motif": motif},
        )
    return exemplaire


# --- Verification publique (section 9) --------------------------------------------------------------------------------


def statut_public(exemplaire: Exemplaire) -> str:
    if exemplaire.statut == StatutExemplaire.DEPOSE:
        return f"Déposé (version {exemplaire.derniere_version})"
    if exemplaire.statut == StatutExemplaire.REVOQUE and exemplaire.revoque_le:
        return f"Exemplaire révoqué le {timezone.localtime(exemplaire.revoque_le).strftime('%d/%m/%Y')}"
    return StatutExemplaire(exemplaire.statut).label


def verification_publique(identifiant: str) -> dict:
    """Authenticite, outil, version, type, date de delivrance, statut, initiales du titulaire : rien d'autre."""
    identifiant = (identifiant or "").strip().upper()
    if identifiant_valide(identifiant) and identifiant.endswith("-MODELE"):
        version = VersionModele.objects.filter(identifiant_modele=identifiant).select_related("outil").order_by("-mise_en_ligne_le").first()
        if version:
            return {
                "authentique": True,
                "identifiant": identifiant,
                "outil": f"{version.outil.libelle} ({version.outil.reference})",
                "version": version.version,
                "type": TypeExemplaire.MODELE,
                "type_libelle": TypeExemplaire.MODELE.label,
                "delivre_le": timezone.localtime(version.mise_en_ligne_le).date(),
                "statut": version.statut,
                "statut_libelle": f"Modèle {StatutVersionModele(version.statut).label.lower()}",
                "revoque_le": None,
                "titulaire_initiales": None,
            }
    exemplaire = (
        Exemplaire.objects.filter(identifiant=identifiant).select_related("outil", "version_modele", "titulaire").first()
        if identifiant_valide(identifiant)
        else None
    )
    if exemplaire is None:
        raise NotFoundError("Aucun exemplaire ne porte ce numéro.")
    return {
        "authentique": True,
        "identifiant": exemplaire.identifiant,
        "outil": f"{exemplaire.outil.libelle} ({exemplaire.outil.reference})",
        "version": exemplaire.version_modele.version,
        "type": exemplaire.type,
        "type_libelle": TypeExemplaire(exemplaire.type).label,
        "delivre_le": timezone.localtime(exemplaire.delivre_le).date(),
        "statut": exemplaire.statut,
        "statut_libelle": statut_public(exemplaire),
        "revoque_le": timezone.localtime(exemplaire.revoque_le).date() if exemplaire.revoque_le else None,
        "titulaire_initiales": initiales(exemplaire.titulaire.full_name or exemplaire.titulaire_nom),
    }


# --- Export (encadre « Securite » : neutralisation des formules) -----------------------------------------------------


def neutraliser(valeur) -> str:
    """Valeur exportee (CSV, tableur) : un debut par =, +, - ou @ est neutralise par une apostrophe (injection de formules)."""
    texte = "" if valeur is None else str(valeur)
    return "'" + texte if texte[:1] in ("=", "+", "-", "@", "\t", "\r") else texte


def rapport_csv(ecarts: list[dict]) -> str:
    import csv
    import io

    sortie = io.StringIO()
    ecrivain = csv.writer(sortie, delimiter=";", lineterminator="\r\n")
    ecrivain.writerow(["Nature", "Feuille", "Cellule", "Ligne", "Colonne", "Avant", "Après"])
    for e in ecarts:
        ecrivain.writerow(
            [neutraliser(e.get(k)) for k in ("nature", "feuille", "cellule", "libelle_ligne", "libelle_colonne", "avant", "apres")]
        )
    return "﻿" + sortie.getvalue()
