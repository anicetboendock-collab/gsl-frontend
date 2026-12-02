"""
Jeu de donnees de demonstration de la plateforme GCL.

    python manage.py seed_demo               # cree ce qui manque (idempotent)
    python manage.py seed_demo --reset-demo  # supprime uniquement ce que le seed a cree
    python manage.py seed_demo --skip-arbitrage

Portage de `prisma/seed.ts` (guichets, categories, administrateur, universites,
hubs, comptes, ressources, candidatures, problematiques, articles), complete par
les referentiels et un jeu de demonstration du moteur d'arbitrage.

Variables d'environnement reprises du seed d'origine :
- SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD (defaut admin@gcl.cd / ChangeMoi!2026#Admin) ;
- SEED_DEMO_PASSWORD, mot de passe de tous les comptes de demonstration (defaut Decouverte!2026#GCL),
  y compris le superviseur et le verificateur KYU (`*@kyu.demo.cd`, voir core/demo/kyu_seed.py).

Les notifications sont creees directement en base (aucun email, SMS ni tache
Celery) ; l'analyse antivirale et le certificat LSO s'executent dans le processus.
"""
import logging

from django.core.management.base import BaseCommand, CommandError

from arbitrage.management.commands.load_arbitrage_referentials import load_referentials


class Command(BaseCommand):
    help = "Charge (ou retire avec --reset-demo) le jeu de donnees de demonstration."

    def add_arguments(self, parser):
        parser.add_argument("--reset-demo", action="store_true", help="Supprime uniquement les donnees creees par ce seed.")
        parser.add_argument("--skip-arbitrage", action="store_true", help="Ne charge que le seed historique (sans le moteur d'arbitrage).")

    def handle(self, *args, **options):
        from core.demo.runtime import seeding_side_effects

        log = self.stdout.write
        if options["reset_demo"]:
            from core.demo.reset import reset_demo

            log("Suppression du jeu de demonstration...")
            reset_demo(log)
            log(self.style.SUCCESS("Jeu de demonstration supprime."))
            return

        from core.demo.arbitrage_seed import seed_arbitrage
        from core.demo.coresearch_seed import seed_coresearch
        from core.demo.dashboards_seed import seed_dashboards
        from core.demo.dashboards_v31_seed import seed_dashboards_v31
        from core.demo.finance_seed import seed_finance
        from core.demo.followup_seed import seed_followup
        from core.demo.internal_accounts import seed_internal_officers
        from core.demo.juries_seed import seed_juries
        from core.demo.kyu_seed import seed_kyu
        from core.demo.legacy import seed_legacy
        from core.demo.pme_followup_seed import seed_pme_followup
        from core.demo.tco_seed import seed_tco
        from core.demo.technology_seed import seed_technologies
        from guichets.management.commands.load_guichet_tdr import load_guichet_tdr

        # Une ligne de log par analyse antivirale (plusieurs centaines de photos) noierait la sortie du seed.
        logging.getLogger("celery.app.trace").setLevel(logging.WARNING)
        try:
            with seeding_side_effects():
                log("Seed: referentiels du moteur d'arbitrage...")
                load_referentials(self.stdout)
                admin = seed_legacy(log)
                load_guichet_tdr(owner_email=admin.email, log=log)  # TDR officiels des 12 guichets (dossier v3.1, B14)
                # Module Sujets (livrable du 7 novembre 2026) : 464 sujets publies, sans notification (idempotent, apres les guichets).
                from sujets.management.commands.load_sujets import load_sujets

                load_sujets(log=log)
                if not options["skip_arbitrage"]:
                    seed_arbitrage(admin, log)
                seed_kyu(log)
                seed_tco(admin, log)
                seed_technologies(admin, log)
                seed_coresearch(admin, log)  # Binome Co-Research (Guichet international), apres la technologie appariee
                # Tableaux de bord internes de l'Incubateur (dossier v3.1) : comptes avec MFA (secrets documentes).
                officers = seed_internal_officers(log)
                # Module Documents (note GCL-SITE-2026-11-DOC, chapitre 12) : 28 fiches au statut « projet », les deux fichiers
                # fournis (GCL-ARC-2026-01, GCL-PDS-2026-01) deposes en version 2.0 par le Secretariat General de demonstration.
                from gestion_documentaire.chargement import charger as charger_documents

                log("Seed: module Documents (chargement initial)...")
                charger_documents(secretariat=officers["SECRETARIAT_GENERAL"], log=log)
                # Suivi du Parcours MPME avant les tableaux de bord : son dossier d'Attestation GCL de demonstration
                # reste « soumis » (une attestation deja delivree le remplacerait par un suivi annuel).
                # Registre GCL de la propriete reelle (Partie F) : AVANT le Parcours MPME, dont le dossier d'Attestation GCL
                # de Tshikala exige une declaration « Verifiee » (Attestation bloquee sinon).
                from core.demo.ownership_registry_seed import seed_ownership_registry

                seed_ownership_registry(admin, log)
                seed_pme_followup(admin, log)
                seed_dashboards(admin, log)
                # Transparence financiere (Partie E) : avant le suivi, dont les tranches validees entrent dans le circuit.
                seed_finance(admin, log)
                seed_followup(admin, log)
                # Jurys (Partie C) : apres le suivi, dont les dossiers prets alimentent la session du Jury Special.
                seed_juries(admin, log)
                seed_dashboards_v31(admin, log)
                # Fiches d'enregistrement des profils (FE-GCL-*-2026) : apres tous les comptes de demonstration.
                from core.demo.registration_seed import seed_registration

                seed_registration(admin, log)
                # Foi et Prospérité (DCL) : communautés des trois traditions, pasteur, fidèle et projet en étude (démonstration).
                from core.demo.dcl_seed import seed_dcl

                seed_dcl(admin, log)
                # Reserve des ingenieurs (note GCL-SITE-2026-11-RIT) : ingenieur inscrit et compte pour essayer le formulaire. Avant le
                # dossier v7.5, qui accepte les politiques de tous les comptes de demonstration.
                from core.demo.reserve_ingenieurs_seed import seed_reserve_ingenieurs

                seed_reserve_ingenieurs(admin, log)
                # Dossier v7.5 : ecoute, RUP, Particuliers, Parrains, institutions, politiques (en dernier : tous les comptes).
                from core.demo.v75_seed import seed_v75

                seed_v75(admin, log)
                # Plan d'integration (6 novembre 2026) : messagerie d'encadrement de Grace Kalala et domaines du matching.
                from core.demo.messagerie_seed import seed_messagerie

                seed_messagerie(admin, log)
                # Integration du 6 novembre 2026 : documents de reference verifiables et signatures du Manifeste a valider
                # (démonstration). Le compte economiste@gcl.demo.cd (CHIEF_ECONOMIST, MFA) est cree par seed_internal_officers.
                from core.demo.manifeste_seed import seed_manifeste

                seed_manifeste(log)
        except RuntimeError as exc:
            raise CommandError(str(exc)) from exc
        log(self.style.SUCCESS("Seed termine."))
