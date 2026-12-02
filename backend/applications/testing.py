"""
Outils de test : accords d'encadrement acquis sans passer par les espaces de l'encadreur et du centre.

`grant_endorsements(application_id)` cree (une fois) un professeur et un centre de recherche
de test, puis des accords ACCEPTED pour la candidature : la soumission n'est alors plus
bloquee par l'encadrement. Les parcours complets sont couverts par applications/tests/test_endorsements.py.
"""
import uuid

from django.utils import timezone

from accounts.models import MentorProfile, User, UserRoleAssignment
from applications.models import ApplicationEndorsement, EndorsementKind, EndorsementStatus
from core.crypto import hash_password
from core.enums import UserStatus
from research.models import ResearchCenter, ResearchCenterMember, ResearchCenterStatus


def _test_professor() -> User:
    user = User.objects.filter(email="encadreur.test@test.cd").first()
    if user is None:
        user = User.objects.create(
            email="encadreur.test@test.cd",
            password_hash=hash_password(uuid.uuid4().hex),
            full_name="Prof. Encadreur Test",
            status=UserStatus.ACTIVE,
        )
        UserRoleAssignment.objects.create(user=user, role="PROFESSOR")
        MentorProfile.objects.create(user=user, type="PROFESSOR", organization="Universite de test")
    return user


def _test_center() -> ResearchCenter:
    center = ResearchCenter.objects.filter(name="Centre de recherche de test").first()
    if center is None:
        center = ResearchCenter.objects.create(name="Centre de recherche de test", status=ResearchCenterStatus.ACTIVE)
        ResearchCenterMember.objects.create(center=center, user=_test_professor())
    return center


def grant_endorsements(application_id, *, supervisor: bool = True, research_center: bool = True) -> None:
    now = timezone.now()
    professor = _test_professor()
    if supervisor:
        ApplicationEndorsement.objects.create(
            application_id=application_id,
            kind=EndorsementKind.SUPERVISOR,
            user=professor,
            status=EndorsementStatus.ACCEPTED,
            decided_by=professor,
            decided_at=now,
        )
    if research_center:
        ApplicationEndorsement.objects.create(
            application_id=application_id,
            kind=EndorsementKind.RESEARCH_CENTER,
            research_center=_test_center(),
            status=EndorsementStatus.ACCEPTED,
            decided_by=professor,
            decided_at=now,
        )
