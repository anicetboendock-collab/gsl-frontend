"""
`seed_demo --reset-demo` : supprime uniquement ce que le seed a cree.

Perimetre, identifie par cles naturelles (jamais de TRUNCATE) :
- comptes de demonstration : liste explicite d'emails (seed historique +
  comptes `*.demo.cd` du moteur d'arbitrage) et tout ce qui leur appartient
  (profils, candidatures, problematiques, notifications, pieces, entites
  evaluees et leurs evaluations, campagnes, decisions...) ;
- ressources de guichet, articles, universites et hubs crees par le seed,
  reconnus a leur titre / slug / nom exact.

Conserves : le compte administrateur, les guichets, les categories, les grilles
et seuils (referentiels dont d'autres donnees dependent), et le journal d'audit.
Les dossiers TCO de demonstration sont conserves eux aussi : leurs versions,
signatures, commentaires et decisions sont en ajout seul (declencheurs de la
base) ; leurs porteurs sont donc desactives, et une fiche rattachee a une
candidature supprimee perd ce rattachement (le seed suivant le retablit).

Le journal d'audit est chaine (HMAC de chaque ligne sur la precedente) :
supprimer un utilisateur qui y figure remettrait `user_id` a NULL dans ses
lignes et casserait la chaine. Ces comptes sont donc desactives (DISABLED) au
lieu d'etre supprimes ; le seed suivant les reactive.
"""

from django.db import transaction
from django.db.models import ProtectedError
from django.utils import timezone

from accounts.models import StudentProfile, User
from applications.models import Application
from arbitrage.models import AuditCertification, AuditorInvitation, Contestation, Decision, EvaluatedEntity, Evaluation, RseDotation
from articles.models import Article
from collecte.models import Campaign, SurveyPhoto, SurveySubmission
from core.demo import arbitrage_data, legacy_data
from core.demo.legacy import legacy_resource_titles, resource_titles, slugify
from core.enums import UserStatus
from core.models import AuditLog
from core.storage import delete_stored_document
from documents.models import Document
from guichets.models import Guichet, GuichetResource, Hub, University
from notifications.models import Notification
from problems.models import Problem
from ussd.models import UssdSession, UssdVote


def demo_emails() -> list[str]:
    from core.demo import kyu_seed, research_seed, tco_seed

    arbitrage_emails = arbitrage_data.all_emails()
    assert all(e.endswith(".demo.cd") for e in arbitrage_emails), "Comptes d'arbitrage hors domaine de demonstration"
    from core.demo import (
        coresearch_seed,
        dashboards_v31_seed,
        dcl_seed,  # Foi et Prospérité (DCL)
        internal_accounts,
        reserve_ingenieurs_seed,  # Reserve des ingenieurs du transfert technologique
        technology_seed,
    )
    from core.demo.ownership_registry_seed import all_emails as registry_emails  # Registre de la propriete reelle (Partie F)

    return (
        legacy_data.DEMO_EMAILS
        + arbitrage_emails
        + kyu_seed.all_emails()
        + research_seed.all_emails()
        + tco_seed.all_emails()
        + technology_seed.all_emails()
        + coresearch_seed.all_emails()
        + dashboards_v31_seed.all_emails()
        + internal_accounts.all_emails()
        + dcl_seed.all_emails()
        + reserve_ingenieurs_seed.all_emails()
        + registry_emails()
    )


def reset_demo(log) -> dict:
    counts: dict[str, int] = {}
    storage_keys: list[str] = []

    def count(label: str, deleted: tuple[int, dict]) -> None:
        counts[label] = counts.get(label, 0) + deleted[0]

    with transaction.atomic():
        users = list(User.objects.filter(email__in=demo_emails()))
        entities = EvaluatedEntity.objects.filter(owner__in=users)
        evaluations = Evaluation.objects.filter(entity__in=entities)
        campaigns = Campaign.objects.filter(entity__in=entities)
        documents: set = set(Document.objects.filter(owner__in=users).values_list("id", flat=True))

        # --- Manifeste : signatures de demonstration (seed_demo uniquement) ---
        from manifeste.models import ManifestoSignature

        count("signatures du Manifeste (démonstration)", ManifestoSignature.objects.filter(is_demo=True).delete())

        # --- Moteur d'arbitrage ---
        decisions = Decision.objects.filter(entity__in=entities)
        documents |= {d for d in decisions.values_list("decision_document_id", flat=True) if d}
        from arbitrage.models import DecisionHistory, DecisionObservation

        count("historique des attestations LSO", DecisionHistory.objects.filter(decision__in=decisions).delete())
        count("observations LSO", DecisionObservation.objects.filter(decision__in=decisions).delete())
        count("decisions", decisions.delete())
        certifications = AuditCertification.objects.filter(evaluation__in=evaluations)
        documents |= {d for d in certifications.values_list("report_document_id", flat=True) if d}
        count("certifications", certifications.delete())
        count("invitations", AuditorInvitation.objects.filter(entity__in=entities).delete())
        count("contestations", Contestation.objects.filter(evaluation__in=evaluations).delete())
        count("dotations RSE", RseDotation.objects.filter(entity__in=entities).delete())
        # Les revisions protegent leur evaluation d'origine : on supprime de la plus recente a la plus ancienne.
        while evaluations.exists():
            leaves = evaluations.exclude(id__in=Evaluation.objects.filter(revision_of__isnull=False).values("revision_of_id"))
            count("evaluations", leaves.delete())

        submissions = SurveySubmission.objects.filter(campaign__in=campaigns)
        photo_documents = set(submissions.values_list("photos__id", flat=True)) - {None}
        count("formulaires de collecte", submissions.delete())
        photos = SurveyPhoto.objects.filter(document_id__in=photo_documents) | SurveyPhoto.objects.filter(
            surveyor__in=users, document__survey_submissions__isnull=True
        )
        documents |= set(photos.values_list("document_id", flat=True))
        count("photos de collecte", SurveyPhoto.objects.filter(id__in=list(photos.values_list("id", flat=True))).delete())
        count("votes USSD", UssdVote.objects.filter(campaign__in=campaigns).delete())
        count("sessions USSD", UssdSession.objects.filter(campaign__in=campaigns, provider_session_id__startswith="demo-").delete())
        count("campagnes", campaigns.delete())
        count("entites evaluees", entities.delete())

        # --- KYU : dossiers (pieces, alertes, grilles... en cascade) et fiches universite proposees ---
        from kyu.models import KyuDossier, KyuPiece

        kyu_dossiers = KyuDossier.objects.filter(user__in=users)
        storage_keys += [k for k in KyuPiece.objects.filter(dossier__in=kyu_dossiers).values_list("storage_key", flat=True) if k]
        count("dossiers KYU", kyu_dossiers.delete())
        count("fiches universite proposees", University.objects.filter(proposed_by__in=users).delete())

        # --- Seed historique ---
        count("candidatures", Application.objects.filter(user__in=users).delete())
        # Centres de recherche du seed (membres en cascade) ; une demande hors demonstration perd son centre.
        from core.demo import research_seed
        from research.models import ResearchCenter

        count("centres de recherche", ResearchCenter.objects.filter(name__in=research_seed.center_names()).delete())
        # Une candidature hors demonstration (ex. test E2E) peut viser une problematique de demonstration :
        # elle redevient « libre » plutot que de bloquer la suppression (on_delete=PROTECT).
        Application.objects.filter(problem__company__user__in=users).update(problem=None)
        # Guichet international : fiches technologie du detenteur de demonstration (pieces jointes,
        # revues, appariements et propositions de licence en cascade ; signatures de l'accord conservees).
        from technologies.models import Technology

        count("technologies", Technology.objects.filter(owner__in=users).delete())
        count("problematiques", Problem.objects.filter(company__user__in=users).delete())
        count("notifications", Notification.objects.filter(user__in=users).delete())
        for guichet in Guichet.objects.filter(code__in=[g["code"] for g in legacy_data.GUICHETS]):
            tdr_title, guide_title = resource_titles(guichet)
            seeded = GuichetResource.objects.filter(
                guichet=guichet,
                title__in=[tdr_title, guide_title, *legacy_resource_titles(guichet)],
                document__original_name__in=[f"TDR-{guichet.code}.pdf", f"Guide-candidat-{guichet.code}.pdf"],
            )
            documents |= set(seeded.values_list("document_id", flat=True))
            count("ressources de guichet", seeded.delete())
        titles = {slugify(a["title"]): a["title"] for a in legacy_data.ARTICLES}
        articles = [a.id for a in Article.objects.filter(slug__in=list(titles)) if titles[a.slug] == a.title]
        count("articles", Article.objects.filter(id__in=articles).delete())

        # Registre GCL de la propriete reelle : dossiers des comptes de demonstration (journal en ajout seul conserve).
        from core.demo.ownership_registry_seed import reset_ownership_registry

        counts["dossiers du Registre de la propriete reelle"] = reset_ownership_registry(users)
        # Fiches d'enregistrement des profils (pieces jointes et decisions en cascade).
        from core.demo.registration_seed import reset_registration

        counts["fiches d'enregistrement"] = reset_registration(users)
        # Foi et Prospérité : communautés de démonstration retirées (historiques en ajout seul conservés).
        from core.demo.dcl_seed import reset_dcl

        counts["communautes Foi et Prosperite retirees"] = reset_dcl(users)
        # Reserve des ingenieurs : dossiers des comptes de demonstration (pieces et journal des statuts en cascade).
        from core.demo.reserve_ingenieurs_seed import reset_reserve_ingenieurs

        counts["dossiers de la Reserve des ingenieurs"] = reset_reserve_ingenieurs(users)
        # Tableaux de bord : depots de pieces (proteges par leur fichier), etats de bienvenue, partages TCO.
        from core.demo.dashboards_seed import reset_dashboards

        documents -= reset_dashboards(users)
        # Jurys avant le suivi des boursiers (dossiers de session lies aux suivis, PROTECT).
        from core.demo.juries_seed import reset_juries

        documents -= reset_juries(users)
        # Suivi des boursiers : dossiers et historique en ajout seul conserves, avec les pieces qu'ils citent.
        from core.demo.followup_seed import reset_followup

        documents -= reset_followup(users)
        # Suivi du Parcours MPME : parcours avec historique en ajout seul conserves (detaches), avec leurs pieces.
        from core.demo.pme_followup_seed import reset_pme_followup

        documents -= reset_pme_followup(users)
        # Messagerie d'encadrement : messages en ajout seul conserves, avec les pieces jointes qu'ils citent.
        from core.demo.messagerie_seed import reset_messagerie

        documents -= reset_messagerie(users)
        doc_rows = Document.objects.filter(id__in=documents)
        storage_keys += list(doc_rows.values_list("storage_key", flat=True))
        count("documents", doc_rows.delete())

        demo_ids = {u.id for u in users}
        for u in legacy_data.UNIVERSITIES:
            university = University.objects.filter(name=u["name"], contact_email=u["contact_email"]).first()
            if not university:
                continue
            foreign = StudentProfile.objects.filter(university=university).exclude(user_id__in=demo_ids).exists()
            hubs = Hub.objects.filter(university=university, name__in=[h["name"] for h in legacy_data.HUBS])
            if foreign or Hub.objects.filter(university=university).exclude(id__in=hubs).exists():
                log(f"  -> Universite conservee (utilisee par des donnees hors demonstration) : {university.name}")
                continue
            if any(h.projects.exists() or h.events.exists() for h in hubs):
                log(f"  -> Universite conservee (hub utilise par des projets ou evenements) : {university.name}")
                continue
            count("hubs", hubs.delete())
            count("universites", University.objects.filter(id=university.id).delete())

        # --- Comptes ---
        journaled = set(AuditLog.objects.filter(user_id__in=demo_ids).values_list("user_id", flat=True).distinct())
        disabled = 0
        for user in users:
            if user.id not in journaled:
                try:
                    with transaction.atomic():
                        user.delete()
                    counts["comptes supprimes"] = counts.get("comptes supprimes", 0) + 1
                    continue
                except ProtectedError:
                    pass
            User.objects.filter(id=user.id).update(status=UserStatus.DISABLED, disabled_at=timezone.now())
            user.refresh_tokens.all().delete()
            disabled += 1
        counts["comptes desactives (cites par le journal d'audit)"] = disabled

        def purge_storage() -> None:
            for key in storage_keys:
                try:
                    delete_stored_document(key)
                except Exception as exc:  # stockage indisponible : les objets restent orphelins, sans consequence
                    log(f"  -> Objet de stockage non supprime ({key}) : {exc}")

        transaction.on_commit(purge_storage)

    for label, n in counts.items():
        log(f"  {label} : {n}")
    return counts
