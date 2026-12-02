"""
Dossier des contenus v1.8 (Partie A, section 4 et fiche B14) : 12 guichets sectoriels exactement.

Sur une base existante (production comprise), sans jamais supprimer de guichet :
- renomme ACBA -> CEIDA, SSGH -> SECE, MSPS -> SMAP, TREVT -> HGTT (meme ligne, meme identifiant) ;
- archive IHGE et WASH (statut ARCHIVED) apres avoir rattache leurs problematiques, candidatures,
  projets, ressources, sous-guichets, responsables et roles restreints a GIC et HCRC respectivement ;
- cree BLAS, RAIT et DSEC s'ils sont absents ;
- ecrit sur les 12 guichets les textes de la fiche B14 (nom francais, nom anglais, importations,
  sujets, filieres, dispositions particulieres de DSEC), l'ordre de la fiche et le statut ACTIVE ;
- archive tout autre guichet encore actif (hors des 12), sans le supprimer.

Une base vide (installation neuve, base de test) n'est pas modifiee : le jeu de demonstration
(`seed_demo`) cree alors les 12 guichets. Les textes sont figes ici (copie de
`guichets/catalogue.py` au 18 octobre 2026) pour que la migration reste rejouable a l'identique.
Migration irreversible cote donnees (retour arriere sans effet).
"""

import uuid

from django.db import migrations

DSEC_SPECIAL_PROVISIONS = "Les sujets de ce guichet sont soumis à des règles de confidentialité et de sécurité renforcées. Avant toute candidature, contactez l'Incubateur Génération Contenu Local ou le Ministère de la Défense nationale."

GUICHETS = [
    {
        "code": "GCL-MVCS",
        "name": "Chaîne de valeur minière et approvisionnement local",
        "english_name": "Mining Value Chain & Local Sourcing",
        "imports_text": "pièces d'usure et de rechange, réactifs de traitement, ingénierie de précision, services de maintenance.",
        "subjects_text": "production locale de réactifs de flottation ; optimisation de procédés de métallurgie "
        "extractive ; rétro-ingénierie de pièces d'usure de broyeurs et d'engins ; maintenance "
        "prédictive ; traçabilité des minerais artisanaux et sécurité des coopératives.",
        "disciplines_text": "mines, métallurgie, génie mécanique, électromécanique, génie chimique, géologie, informatique.",
    },
    {
        "code": "GCL-BLAS",
        "name": "Biotechnologies, laboratoire et sciences appliquées",
        "english_name": "BioTech, Lab-Innovation & Applied Sciences",
        "imports_text": "réactifs chimiques, agents floculants, consommables et kits de laboratoire, analyses confiées à l'étranger.",
        "subjects_text": "formulation de réactifs biodégradables pour l'hydrométallurgie ; bio-floculants végétaux ; "
        "milieux de culture et kits de diagnostic rapide à bas coût ; bio-indicateurs de pollution ; "
        "analyse microbiologique rapide de l'eau.",
        "disciplines_text": "biologie, biotechnologie, chimie industrielle, pharmacie, techniques de laboratoire, sciences de l'environnement.",
    },
    {
        "code": "GCL-GIC",
        "name": "Innovation verte",
        "english_name": "Green Innovation Challenge",
        "imports_text": "technologies et services environnementaux, équipements d'énergie, solutions de traitement des eaux et des déchets.",
        "subjects_text": "mini-réseaux solaires et micro-centrales hydroélectriques ; phytoremédiation de sites miniers "
        "; valorisation des déchets ; bio-pesticides ; gestion de l'eau comme ressource et traitement "
        "des eaux industrielles ; mesure du carbone des forêts communautaires.",
        "disciplines_text": "génie électrique, génie civil, environnement, agronomie, chimie, foresterie, économie.",
    },
    {
        "code": "GCL-RAIT",
        "name": "Agro-industrialisation rurale et résilience des territoires",
        "english_name": "Rural Agro-Industrialization & Territorial Resilience",
        "imports_text": "denrées alimentaires transformées, rations des bases-vie, équipements de conservation ; les "
        "pertes après récolte privent par ailleurs les villes de la production locale.",
        "subjects_text": "unités mobiles de séchage et de conditionnement ; conservation hors réseau électrique ; "
        "fourniture alimentaire des bases-vie ; énergie et communication pour les zones rurales ; "
        "paiement et épargne pour les coopératives.",
        "disciplines_text": "agronomie, sciences des aliments, génie rural, génie électrique, économie rurale, informatique.",
    },
    {
        "code": "GCL-HGTT",
        "name": "Hôtellerie, gastronomie et tourisme",
        "english_name": "Hospitality, GastroTech & Territorial Tourism",
        "imports_text": "produits alimentaires et concepts culinaires, logiciels de gestion hôtelière, expertise de "
        "direction et de restauration.",
        "subjects_text": "standardisation des recettes congolaises selon les normes d'hygiène ; approvisionnement "
        "direct des hôtels et bases-vie en produits locaux ; itinéraires d'écotourisme ; logiciels "
        "hôteliers adaptés aux coupures d'électricité et au Mobile Money.",
        "disciplines_text": "gestion hôtelière, tourisme, arts culinaires, nutrition, informatique, gestion.",
    },
    {
        "code": "GCL-CEIDA",
        "name": "Économie créative, design industriel et architecture",
        "english_name": "Creative Economy, Industrial Design & Architecture",
        "imports_text": "emballages, mobilier, campagnes et animations 3D, architecture intérieure confiées à des cabinets étrangers.",
        "subjects_text": "emballages biodégradables en fibres végétales locales ; mobilier hôtelier et de bureau en "
        "matériaux locaux ; contenus animés de formation à la sécurité ; interfaces d'applications ; "
        "architecture intérieure éco-responsable.",
        "disciplines_text": "beaux-arts, design, architecture, communication visuelle, génie civil, informatique.",
    },
    {
        "code": "GCL-DFIC",
        "name": "Finance numérique et innovation",
        "english_name": "Digital Finance & Innovation Challenge",
        "imports_text": "logiciels financiers, passerelles de paiement et solutions de sécurité importés par les banques et institutions.",
        "subjects_text": "paiement hors ligne ; portefeuilles numériques pour le crédit agricole ; intégration des PME "
        "dans la facturation des grands donneurs d'ordre ; identification numérique des clients ; "
        "audit financier automatisé.",
        "disciplines_text": "informatique, mathématiques appliquées, sciences économiques, gestion, droit des affaires.",
    },
    {
        "code": "GCL-ATRC",
        "name": "Assurance et résilience financière",
        "english_name": "AssurTech & Financial Resilience",
        "imports_text": "logiciels et services de gestion des sinistres et de distribution des assurances.",
        "subjects_text": "assurance indicielle agricole fondée sur les données satellitaires ; micro-assurance payable "
        "par Mobile Money ; constat d'accident numérique ; détection des fraudes ; vente d'assurances "
        "en langues nationales.",
        "disciplines_text": "actuariat, statistiques, mathématiques appliquées, informatique, droit des assurances, gestion des risques.",
    },
    {
        "code": "GCL-HCRC",
        "name": "Santé numérique, santé mentale et résilience communautaire",
        "english_name": "HealthTech, Mental Health & Communal Resilience",
        "imports_text": "intrants médicaux, solutions numériques de santé, équipements de chaîne du froid et de traitement de l'eau.",
        "subjects_text": "alerte précoce des épidémies par SMS ; télémédecine et écoute psychologique sans internet ; "
        "outils d'aide au diagnostic ; glacières solaires pour vaccins ; eau, hygiène et "
        "assainissement : stations mobiles de purification, contrôle de la potabilité.",
        "disciplines_text": "médecine, pharmacie, santé publique, psychologie clinique, informatique, génie électrique.",
    },
    {
        "code": "GCL-SMAP",
        "name": "Médecine du sport et performance physique",
        "english_name": "Sports Medicine, PhysioTech & Athletic Performance",
        "imports_text": "staffs médicaux, compléments nutritionnels, équipements de rééducation, programmes de santé au travail.",
        "subjects_text": "dispositifs de rééducation connectés ; compléments nutritionnels à base de produits du "
        "terroir ; dossiers médicaux des sportifs ; prévention du surentraînement ; ergonomie et santé "
        "au travail en entreprise.",
        "disciplines_text": "médecine, kinésithérapie, nutrition, sciences des aliments, électronique, informatique.",
    },
    {
        "code": "GCL-SECE",
        "name": "Ingénierie sociale, ESG et engagement communautaire",
        "english_name": "Social Engineering, ESG & Community Engagement",
        "imports_text": "audits sociaux, études d'impact, communication et médiation communautaire confiés à des cabinets étrangers.",
        "subjects_text": "cartographie des acteurs pour les négociations foncières ; baromètres des risques "
        "psychosociaux en milieu industriel ; communication pour l'adoption des gestes d'hygiène ; "
        "réinsertion des jeunes creuseurs ; inclusion des femmes dans la sous-traitance.",
        "disciplines_text": "sociologie, anthropologie, psychologie sociale, communication, sciences politiques, droit.",
    },
    {
        "code": "GCL-DSEC",
        "name": "Défense, sécurité et ingénierie tactique",
        "english_name": "Defense, Security & Tactical Engineering",
        "imports_text": "équipements et services non létaux des forces de défense et de sécurité : logistique, pièces "
        "de rechange, rations, logiciels, soutien médico-psychologique, casernement.",
        "subjects_text": "rations longue conservation à base de produits locaux ; fabrication de pièces de rechange par "
        "impression 3D ; logiciels de gestion logistique ; soutien psychologique sécurisé ; uniformes "
        "en fibres locales ; purification d'eau mobile.",
        "disciplines_text": "polytechnique, informatique, sciences des aliments, médecine et psychologie, design, gestion.",
        "special_provisions": "Les sujets de ce guichet sont soumis à des règles de confidentialité et de sécurité "
        "renforcées. Avant toute candidature, contactez l'Incubateur Génération Contenu Local ou "
        "le Ministère de la Défense nationale.",
        "is_sensitive": True,
    },
]

RENAMED_CODES = {"GCL-ACBA": "GCL-CEIDA", "GCL-MSPS": "GCL-SMAP", "GCL-SSGH": "GCL-SECE", "GCL-TREVT": "GCL-HGTT"}

MERGED_CODES = {"GCL-IHGE": "GCL-GIC", "GCL-WASH": "GCL-HCRC"}


def _public_fields(entry: dict, order: int) -> dict:
    return {
        "code": entry["code"],
        "slug": entry["code"].lower(),
        "name": entry["name"],
        "sector": entry["name"],
        "english_name": entry["english_name"],
        "description": f"Ce que les entreprises importent aujourd'hui : {entry['imports_text']}",
        "imports_text": entry["imports_text"],
        "subjects_text": entry["subjects_text"],
        "disciplines_text": entry["disciplines_text"],
        "special_provisions": entry.get("special_provisions", ""),
        "is_sensitive": entry.get("is_sensitive", False),
        "order": order,
        "status": "ACTIVE",
    }


def _move_dependents(apps, source, target, log) -> None:
    """Rattache a `target` tout ce qui pointe vers `source` (aucune ligne supprimee)."""
    moved = {}
    for app_label, model_name in (
        ("problems", "Problem"),
        ("applications", "Application"),
        ("projects", "Project"),
        ("guichets", "GuichetResource"),
        ("guichets", "SubGuichet"),
    ):
        model = apps.get_model(app_label, model_name)
        moved[model_name] = model.objects.filter(guichet_id=source.id).update(guichet_id=target.id)

    # Responsables et roles restreints : contrainte d'unicite, les doublons restent sur l'ancien guichet (archive).
    Responsible = apps.get_model("guichets", "GuichetResponsible")
    existing_users = set(Responsible.objects.filter(guichet_id=target.id).values_list("user_id", flat=True))
    moved["GuichetResponsible"] = (
        Responsible.objects.filter(guichet_id=source.id).exclude(user_id__in=existing_users).update(guichet_id=target.id)
    )
    Assignment = apps.get_model("accounts", "UserRoleAssignment")
    count = 0
    for assignment in Assignment.objects.filter(guichet_id=source.id):
        if not Assignment.objects.filter(user_id=assignment.user_id, role=assignment.role, guichet_id=target.id).exists():
            Assignment.objects.filter(id=assignment.id).update(guichet_id=target.id)
            count += 1
    moved["UserRoleAssignment"] = count
    log(f"  {source.code} -> {target.code} : " + ", ".join(f"{k} {v}" for k, v in moved.items()))


def apply_dossier_v18(apps, schema_editor):
    Guichet = apps.get_model("guichets", "Guichet")
    if not Guichet.objects.exists():
        return

    def log(message: str) -> None:
        print(message)  # noqa: T201 - trace de la migration dans la sortie de `migrate`

    log("\n  Guichets : application du dossier des contenus v1.8 (12 guichets).")

    # 1. Renommages : la ligne garde son identifiant ; si le nouveau sigle existe deja, fusion puis archivage.
    for old_code, new_code in RENAMED_CODES.items():
        old = Guichet.objects.filter(code=old_code).first()
        if not old:
            continue
        existing = Guichet.objects.filter(code=new_code).first()
        if existing:
            _move_dependents(apps, old, existing, log)
            Guichet.objects.filter(id=old.id).update(status="ARCHIVED")
            log(f"  {old_code} archive (le sigle {new_code} existait deja).")
        else:
            Guichet.objects.filter(id=old.id).update(code=new_code, slug=new_code.lower())
            log(f"  {old_code} renomme en {new_code} (identifiant conserve).")

    # 2. Les 12 guichets du dossier : textes de la fiche B14, ordre de la fiche, statut ACTIVE.
    by_code = {}
    for order, entry in enumerate(GUICHETS):
        fields = _public_fields(entry, order)
        guichet = Guichet.objects.filter(code=entry["code"]).first()
        clash = Guichet.objects.filter(slug=fields["slug"]).exclude(code=entry["code"]).first()
        if clash:
            # Slug deja pris par une autre ligne (cas improbable) : on lui rend un slug unique.
            Guichet.objects.filter(id=clash.id).update(slug=f"{clash.slug}-{str(clash.id)[:8]}")
        if guichet:
            Guichet.objects.filter(id=guichet.id).update(**fields)
        else:
            guichet = Guichet.objects.create(id=uuid.uuid4(), call_status="OPEN", **fields)
            log(f"  {entry['code']} cree.")
        by_code[entry["code"]] = Guichet.objects.get(id=guichet.id)

    # 3. IHGE et WASH : themes rattaches a GIC et HCRC, guichets archives (jamais supprimes).
    for old_code, target_code in MERGED_CODES.items():
        old = Guichet.objects.filter(code=old_code).first()
        if not old:
            continue
        _move_dependents(apps, old, by_code[target_code], log)
        Guichet.objects.filter(id=old.id).update(status="ARCHIVED")
        log(f"  {old_code} archive.")

    # 4. Tout autre guichet encore visible est archive : le site en presente 12 exactement.
    others = Guichet.objects.exclude(code__in=list(by_code)).exclude(status="ARCHIVED")
    for other in others:
        log(f"  {other.code} archive (hors des 12 guichets du dossier).")
    others.update(status="ARCHIVED")


class Migration(migrations.Migration):
    dependencies = [
        ("guichets", "0003_guichet_public_content"),
        ("accounts", "0002_initial"),
        ("problems", "0001_initial"),
        ("applications", "0001_initial"),
        ("projects", "0001_initial"),
    ]

    operations = [migrations.RunPython(apply_dossier_v18, migrations.RunPython.noop)]
