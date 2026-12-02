"""
Portage de `prisma/seed.ts` : guichets, categories, administrateur, puis le jeu
de demonstration (universites, hubs, comptes, ressources de guichet,
candidatures, problematiques, articles).

Comme l'original, les objets metier passent par les services (audit chaine,
notifications, controles de statut) et jamais par des mises a jour directes,
sauf la ou l'original ecrivait deja directement en base (guichets, categories,
comptes et profils, activation des hubs).

Idempotence : l'original sautait tout le jeu de demonstration des qu'une
universite existait. Ici chaque element est cle sur son identifiant naturel
(email, code, nom, titre, couple candidat/guichet) et cree dans sa propre
transaction : une execution interrompue reprend la ou elle s'est arretee.
"""
from django.db import transaction
from django.utils import timezone

from accounts.models import CompanyProfile, InvestorProfile, MentorProfile, PartnerProfile, StudentProfile, User
from applications import services as application_services
from applications.models import Application
from articles import services as article_services
from articles.models import Article, ArticleCategory
from core.crypto import hash_password
from core.demo import legacy_data as data
from core.demo import research_seed
from core.demo.runtime import admin_email, admin_password, demo_password, ensure_user, make_pdf, upload_scanned
from core.enums import GuichetStatus, HubStatus, UserStatus
from core.permissions import AuthContext
from guichets import services as guichet_services
from guichets.catalogue import public_fields
from guichets.models import Guichet, GuichetResource, Hub, University
from problems import services as problem_services
from problems.models import Problem


def slugify(value: str) -> str:
    return article_services.slugify(value)


def seed_reference_data(log) -> None:
    log("Seed: guichets sectoriels...")
    # Les 12 guichets du dossier des contenus v1.8 (fiche B14), tous actifs : DSEC est presente au
    # public avec ses dispositions particulieres (aucune candidature ni problematique en ligne).
    for index, g in enumerate(data.GUICHETS):
        fields = public_fields(g, index)
        Guichet.objects.get_or_create(code=fields.pop("code"), defaults={**fields, "status": GuichetStatus.ACTIVE})

    log("Seed: categories d'actualites...")
    for category in data.ARTICLE_CATEGORIES:
        ArticleCategory.objects.get_or_create(slug=category["slug"], defaults={"name": category["name"]})


def seed_admin(log) -> User:
    log("Seed: compte administrateur initial...")
    email = admin_email()
    existing = User.objects.filter(email=email).first()
    if existing:
        log("  -> Compte admin deja existant, ignore.")
        return existing
    admin = User.objects.create(
        email=email,
        password_hash=hash_password(admin_password()),
        full_name="Administrateur GCL",
        status=UserStatus.ACTIVE,
        email_verified_at=timezone.now(),
    )
    admin.roles.create(role="ADMIN")
    log(f"  -> Compte admin cree : {email} (mot de passe : voir SEED_ADMIN_PASSWORD ou valeur par defaut a changer immediatement).")
    return admin


def _seed_universities_and_hubs(admin: User, log) -> dict[str, University]:
    log("Seed: universites...")
    universities: dict[str, University] = {}
    for u in data.UNIVERSITIES:
        existing = University.objects.filter(name=u["name"]).first()
        if not existing:
            created = guichet_services.create_university({k: v for k, v in u.items()}, str(admin.id))
            existing = University.objects.get(id=created["id"])
        universities[u["name"]] = existing

    log("Seed: hubs...")
    for h in data.HUBS:
        if Hub.objects.filter(name=h["name"]).exists():
            continue
        with transaction.atomic():
            created = guichet_services.create_hub(
                {
                    "university_id": universities[h["university_name"]].id,
                    "name": h["name"],
                    "city": h["city"],
                    "province": h["province"],
                    "responsable": h["responsable"],
                    "latitude": h["latitude"],
                    "longitude": h["longitude"],
                },
                str(admin.id),
            )
            # create_hub cree toujours en DRAFT ; active directement, comme le seed d'origine.
            Hub.objects.filter(id=created["id"]).update(status=HubStatus.ACTIVE)
    return universities


def _seed_accounts(universities: dict[str, University], log) -> None:
    password = demo_password()

    log("Seed: etudiants...")
    for s in data.STUDENTS:
        with transaction.atomic():
            user, _ = ensure_user(s["email"], s["full_name"], "STUDENT", password)
            StudentProfile.objects.get_or_create(
                user=user,
                defaults={
                    "university": universities[s["university_name"]],
                    "faculty": s["faculty"],
                    "program": s["program"],
                    "level": s["level"],
                    "skills": s["skills"],
                    "bio": s["bio"],
                },
            )

    log("Seed: mentors (professeurs et experts)...")
    for m in data.MENTORS:
        with transaction.atomic():
            user, _ = ensure_user(m["email"], m["full_name"], m["role"], password)
            MentorProfile.objects.get_or_create(
                user=user,
                defaults={
                    "type": m["role"],
                    "organization": m["organization"],
                    "department": m["department"],
                    "title": m["title"],
                    "expertise_areas": m["expertise_areas"],
                },
            )

    log("Seed: entreprises...")
    for c in data.COMPANIES:
        with transaction.atomic():
            user, _ = ensure_user(c["email"], c["full_name"], "COMPANY", password)
            CompanyProfile.objects.get_or_create(
                user=user,
                defaults={k: c[k] for k in ("name", "rccm", "nif", "sector", "address", "website", "description")},
            )

    log("Seed: investisseurs...")
    for i in data.INVESTORS:
        with transaction.atomic():
            user, _ = ensure_user(i["email"], i["full_name"], "INVESTOR", password)
            InvestorProfile.objects.get_or_create(
                user=user,
                defaults={k: i[k] for k in ("name", "type", "focus_sectors", "ticket_min", "ticket_max")},
            )

    log("Seed: partenaires...")
    for p in data.PARTNERS:
        with transaction.atomic():
            user, _ = ensure_user(p["email"], p["full_name"], "PARTNER", password)
            PartnerProfile.objects.get_or_create(user=user, defaults={"organization_name": p["organization_name"], "type": p["type"]})


DEMO_RESOURCE_SUFFIX = " (document de démonstration)"


def legacy_resource_titles(guichet: Guichet) -> tuple[str, str]:
    """Titres d'avant le suffixe « (document de demonstration) » : servent a renommer et a nettoyer."""
    return f"Termes de reference - {guichet.name}", f"Guide du candidat - {guichet.name}"


def resource_titles(guichet: Guichet) -> tuple[str, str]:
    # Le suffixe evite de prendre ces PDF generes pour les termes de reference officiels du guichet.
    tdr, guide = legacy_resource_titles(guichet)
    return tdr + DEMO_RESOURCE_SUFFIX, guide + DEMO_RESOURCE_SUFFIX


def _seed_guichet_resources(admin: User, log) -> None:
    """Dossier v3.1 : les TDR officiels des 12 guichets sont publies (load_guichet_tdr) ; les anciens PDF
    generes « (document de demonstration) » (faux termes de reference, guides) sont retires des guichets."""
    log("Seed: retrait des ressources de demonstration des guichets...")
    for guichet in Guichet.objects.all():
        titles = [*resource_titles(guichet), *legacy_resource_titles(guichet)]
        GuichetResource.objects.filter(
            guichet=guichet,
            title__in=titles,
            document__original_name__in=[f"TDR-{guichet.code}.pdf", f"Guide-candidat-{guichet.code}.pdf"],
        ).exclude(kind="TDR").delete()
    # PDF du seed crees avant le renommage des guichets (titres aux anciens noms) : reperes par nom de fichier.
    GuichetResource.objects.filter(
        document__original_name__regex=r"^(TDR|Guide-candidat)-GCL-[A-Z]+\.pdf$",
        title__regex=r"^(Termes de reference|Guide du candidat) - ",
    ).exclude(kind="TDR").delete()


def _build_form_data(student: dict, experience: str | None = None) -> dict:
    return {
        "university": student["university_name"],
        "faculty": student["faculty"],
        "program": student["program"],
        "level": student["level"],
        "skills": ", ".join(student["skills"]),
        "experience": experience or "Stage academique et projets universitaires en lien direct avec la filiere.",
    }


def _seed_applications(admin: User, log) -> None:
    log("Seed: candidatures...")
    students = {s["email"]: s for s in data.STUDENTS}
    guichets = {g.code: g for g in Guichet.objects.filter(code__in=[g["code"] for g in data.GUICHETS])}
    users = {u.email: u for u in User.objects.filter(email__in=list(students))}
    admin_auth = AuthContext(user_id=str(admin.id), roles=["ADMIN"], guichet_scopes=[], mfa_verified=True)

    def exists(email: str, code: str) -> bool:
        return Application.objects.filter(user=users[email], guichet=guichets[code]).exists()

    for email, code, motivation in data.DRAFT_APPLICATIONS:
        if exists(email, code):
            continue
        application_services.create_draft_application(
            str(users[email].id),
            {"guichet_id": guichets[code].id, "motivation": motivation, "form_data": _build_form_data(students[email])},
        )

    for params in data.SUBMITTED_APPLICATIONS:
        email, code = params["student_email"], params["guichet_code"]
        if exists(email, code):
            continue
        student, user, guichet = students[email], users[email], guichets[code]
        with transaction.atomic():
            draft = application_services.create_draft_application(
                str(user.id),
                {
                    "guichet_id": guichet.id,
                    "motivation": params["motivation"],
                    "form_data": _build_form_data(student, params.get("experience")),
                },
            )
            cv = upload_scanned(
                make_pdf(
                    f"CV - {student['program']}",
                    [
                        f"Candidat : {email}",
                        f"Programme : {student['program']} ({student['level']})",
                        f"Universite : {student['university_name']}",
                        f"Guichet vise : {guichet.code}",
                    ],
                ),
                f"CV-{email}.pdf",
                user.id,
                "CONFIDENTIAL",
            )
            memoire = None
            if params.get("memoire"):
                memoire = upload_scanned(
                    make_pdf(
                        f"Memoire de fin d'etudes - {student['program']}",
                        [
                            f"Auteur : {email}",
                            f"Sujet en lien avec : {guichet.name}",
                            "Document de demonstration genere par le script de seed GCL.",
                        ],
                    ),
                    f"Memoire-{email}.pdf",
                    user.id,
                    "CONFIDENTIAL",
                )
            form_data = {"cv": str(cv.id), **({"memoire": str(memoire.id)} if memoire else {})}
            application_services.update_draft_application(draft["id"], str(user.id), {"form_data": form_data})
            document_ids = [str(cv.id)] + ([str(memoire.id)] if memoire else [])
            # Parcours 1 : l'encadreur et le centre de recherche acceptent avant la soumission.
            research_seed.endorse_for_submission(draft["id"], student)
            application_services.submit_application(draft["id"], str(user.id), document_ids)

            if params["final_status"] == "SUBMITTED":
                continue
            for step in params.get("review_steps", []):
                application_services.review_application(draft["id"], admin_auth, {"decision": step})
            decision = {"decision": params["final_status"]}
            # Comme `reviewApplication` en TS : un champ absent n'est pas ecrit.
            if "decision_comment" in params:
                decision["decision_comment"] = params["decision_comment"]
            if "score" in params:
                decision["score"] = params["score"]
            application_services.review_application(draft["id"], admin_auth, decision)

    research_seed.seed_pending_supervision(students, log)


def _seed_problems(admin: User, log) -> None:
    log("Seed: problematiques industrielles...")
    admin_auth = AuthContext(user_id=str(admin.id), roles=["ADMIN"], guichet_scopes=[], mfa_verified=True)
    guichets = {g.code: g for g in Guichet.objects.all()}
    companies = {u.email: u for u in User.objects.filter(email__in=[c["email"] for c in data.COMPANIES])}
    for params in data.PROBLEMS:
        company_user = companies[params["company_email"]]
        if Problem.objects.filter(company__user=company_user, title=params["title"]).exists():
            continue
        with transaction.atomic():
            problem = problem_services.create_problem(
                str(company_user.id),
                {
                    "guichet_id": guichets[params["guichet_code"]].id,
                    "title": params["title"],
                    "description": params["description"],
                    "challenge": params["challenge"],
                    "constraints": params.get("constraints"),
                    "required_skills": params["required_skills"],
                    "deliverables": params["deliverables"],
                    "location": params["location"],
                    "budget_indicative": params.get("budget_indicative"),
                    "confidentiality": params["confidentiality"],
                    "document_ids": [],
                },
            )
            for step in params.get("review_steps", []):
                problem_services.review_problem(str(problem["id"]), admin_auth, step, None)
            if params.get("final_decision"):
                problem_services.review_problem(str(problem["id"]), admin_auth, params["final_decision"], params.get("comment"))


def _link_applications_to_problems(log) -> None:
    """
    Rattache quelques candidatures de demonstration a la problematique publiee qui correspond a leur
    memoire (idempotent : seules les candidatures encore « libres » sont modifiees).
    """
    log("Seed: candidatures rattachees a une problematique...")
    published = {p.title: p for p in problem_services.published_problems_queryset().select_related("guichet")}
    for email, code, title in data.APPLICATION_PROBLEM_LINKS:
        problem = published.get(title)
        if problem is None or problem.guichet.code != code:
            continue
        Application.objects.filter(
            user__email=email, guichet__code=code, problem__isnull=True
        ).exclude(status="REJECTED").update(problem=problem)


def _seed_articles(admin: User, log) -> None:
    log("Seed: articles...")
    categories = {c.slug: c.id for c in ArticleCategory.objects.all()}
    for article in data.ARTICLES:
        if Article.objects.filter(slug=slugify(article["title"])).exists():
            continue
        with transaction.atomic():
            created = article_services.create_article(
                str(admin.id),
                {
                    "title": article["title"],
                    "excerpt": article["excerpt"],
                    "content": article["content"],
                    "category_id": categories.get(article["category_slug"]),
                    "tags": article["tags"],
                },
            )
            if article["status"] != "DRAFT":
                article_services.set_article_status(str(created["id"]), article["status"], str(admin.id))


def seed_legacy(log) -> User:
    seed_reference_data(log)
    admin = seed_admin(log)
    universities = _seed_universities_and_hubs(admin, log)
    _seed_accounts(universities, log)
    research_seed.seed_research(log)
    _seed_guichet_resources(admin, log)
    _seed_applications(admin, log)
    _seed_problems(admin, log)
    _link_applications_to_problems(log)
    research_seed.seed_researcher_application(admin, log)
    _seed_articles(admin, log)
    return admin
