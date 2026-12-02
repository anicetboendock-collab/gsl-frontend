"""
Seed de demonstration de la messagerie d'encadrement et du matching (plan d'integration du 6 novembre 2026).

- Conversation de Grace Kalala (grace.kalala@etu.unikin.ac.cd) avec son professeur referent, le Prof. Albert
  Mbaya (encadrement accepte par le seed de la recherche) : quelques messages « (démonstration) », le dernier non
  lu par l'etudiante (badge « Messages » de son menu).
- Domaines de competence complementaires sur les fiches de demonstration deja enregistrees qui n'en ont pas
  (les nouvelles fiches les recoivent du seed des fiches d'enregistrement).

Idempotent : une conversation qui contient deja des messages n'est pas completee (historique en ajout seul).
"""

from django.db import transaction
from django.utils import timezone

from accounts.models import User
from core.crypto import encrypt_text
from messagerie import links
from messagerie.models import Message, ParticipantState
from registration.models import RegistrationFiche

STUDENT = "grace.kalala@etu.unikin.ac.cd"
PROFESSOR = "albert.mbaya@unikin.ac.cd"
SUFFIX = " (démonstration)"
MESSAGES = (
    (PROFESSOR, "Bonjour Grace, j'ai accepté d'encadrer votre mémoire. Pouvez-vous m'envoyer votre plan de travail d'ici vendredi ?"),
    (STUDENT, "Bonjour Professeur, merci beaucoup. Je vous l'envoie jeudi, avec la revue de littérature sur les réactifs de flottation."),
    (PROFESSOR, "Parfait. Pensez à préparer la grille TCO dès le cadrage (J2) : l'entreprise y sera attentive."),
    (STUDENT, "C'est noté. Je prépare la grille TCO pour notre réunion de la semaine prochaine."),
    (PROFESSOR, "Très bien. Je vous propose mardi à 10 h, au laboratoire de la Faculté Polytechnique."),
)
# Domaines complementaires des fiches de demonstration (codes du referentiel matching.domains).
DEMO_SECONDARY_DOMAINS = {
    STUDENT: ["ENVIRONNEMENT", "CHIMIE_ENVIRONNEMENT"],
    PROFESSOR: ["CHIMIE_ENVIRONNEMENT", "ENVIRONNEMENT", "ENERGIE"],
    "ruth.ngalula@kyu.demo.cd": ["TECHNOLOGIE", "AGRICULTURE"],
    "dr.kalombo@recherche.demo.cd": ["TECHNOLOGIE", "INGENIERIE_MINES"],
}


def _domains(log) -> int:
    updated = 0
    for email, codes in DEMO_SECONDARY_DOMAINS.items():
        fiche = RegistrationFiche.objects.filter(user__email=email).order_by("-created_at").first()
        if fiche is None or not isinstance(fiche.answers, dict) or fiche.answers.get("domaines_secondaires"):
            continue
        fiche.answers = {**fiche.answers, "domaines_secondaires": codes}
        fiche.save(update_fields=["answers", "updated_at"])
        updated += 1
    return updated


def seed_messagerie(admin, log) -> None:
    log("Seed: messagerie d'encadrement et domaines de competence (matching)...")
    updated = _domains(log)
    student = User.objects.filter(email=STUDENT).first()
    professor = User.objects.filter(email=PROFESSOR).first()
    if student is None or professor is None:
        log("  comptes de demonstration absents : conversation ignoree")
        return
    conversation = links.sync_pair(student.id, professor.id)
    if conversation is None:
        log("  aucun encadrement accepte entre Grace Kalala et le Prof. Albert Mbaya : conversation ignoree")
        return
    if Message.objects.filter(conversation=conversation).exists():
        log(f"  conversation deja alimentee ; {updated} fiche(s) completee(s)")
        return
    authors = {STUDENT: student, PROFESSOR: professor}
    with transaction.atomic():
        last = None
        for email, body in MESSAGES:
            last = Message.objects.create(conversation=conversation, author=authors[email], body_encrypted=encrypt_text(body + SUFFIX))
        conversation.last_message_at = last.created_at
        conversation.save(update_fields=["last_message_at", "updated_at"])
        before_last = Message.objects.filter(conversation=conversation).order_by("-created_at")[1]
        # Le professeur a tout lu ; l'etudiante n'a pas encore lu le dernier message.
        ParticipantState.objects.update_or_create(conversation=conversation, user=professor, defaults={"last_read_at": timezone.now()})
        ParticipantState.objects.update_or_create(conversation=conversation, user=student, defaults={"last_read_at": before_last.created_at})
    log(f"  conversation Grace Kalala / Prof. Albert Mbaya : {len(MESSAGES)} messages ; {updated} fiche(s) completee(s)")


def reset_messagerie(users) -> set:
    """
    Prepare `--reset-demo` : les conversations et leurs messages (en ajout seul) sont conserves, fermes a la
    prochaine synchronisation faute d'encadrement ; renvoie les pieces jointes qu'ils citent, protegees.
    """
    return set(Message.objects.exclude(attachment__isnull=True).values_list("attachment_id", flat=True))
