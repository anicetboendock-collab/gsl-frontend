"""Donnees de test partagees par les tests guichets et reporting."""

import uuid

from accounts.models import CompanyProfile, StudentProfile
from applications.models import Application
from documents.models import Document
from guichets.models import Guichet, Hub, University
from problems.models import Problem
from projects.models import Project


def make_guichet(code: str, *, status="ACTIVE", is_sensitive=False, order=0, name=None) -> Guichet:
    return Guichet.objects.create(
        code=code,
        name=name or f"Guichet {code}",
        slug=code.lower(),
        description="Description du guichet de test.",
        sector="Secteur",
        status=status,
        order=order,
        is_sensitive=is_sensitive,
    )


def make_dsec() -> Guichet:
    return make_guichet("GCL-DSEC", status="DRAFT", is_sensitive=True, name="Defense")


def make_university(name="Universite de Kinshasa") -> University:
    return University.objects.create(name=name, city="Kinshasa", province="Kinshasa")


def make_hub(university: University, *, status="ACTIVE", name="Hub Kinshasa") -> Hub:
    return Hub.objects.create(university=university, name=name, city="Kinshasa", province="Kinshasa", status=status)


def make_document(owner) -> Document:
    return Document.objects.create(
        owner=owner,
        original_name="tdr.pdf",
        mime_type="application/pdf",
        size_bytes=1024,
        storage_key=f"{owner.id}/{uuid.uuid4()}",
        checksum_sha256="0" * 64,
        encryption_iv_base64="aXZpdml2aXZpdml2",
        confidentiality="PUBLIC",
    )


def make_application(user, guichet, status="DRAFT") -> Application:
    return Application.objects.create(user=user, guichet=guichet, status=status)


def make_project(user, guichet, status="DRAFT") -> Project:
    profile, _ = StudentProfile.objects.get_or_create(user=user)
    return Project.objects.create(title="Projet", description="Desc", student=profile, guichet=guichet, status=status)


def make_problem(user, guichet, status="DRAFT") -> Problem:
    company, _ = CompanyProfile.objects.get_or_create(user=user, defaults={"name": "Entreprise"})
    return Problem.objects.create(company=company, guichet=guichet, title="Probleme", description="Desc", challenge="Defi", status=status)
