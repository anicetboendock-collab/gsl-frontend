"""Enumerations partagees, reprises a l'identique du schema Prisma (valeurs stockees en base et exposees par l'API)."""
from django.db import models


class RoleName(models.TextChoices):
    STUDENT = "STUDENT"
    PROFESSOR = "PROFESSOR"
    EXPERT = "EXPERT"
    COMPANY = "COMPANY"
    INVESTOR = "INVESTOR"
    PARTNER = "PARTNER"
    ADMIN = "ADMIN"
    # Moteur d'arbitrage (MoU §13.1)
    SME = "SME"
    PRINCIPAL = "PRINCIPAL"
    REGULATOR = "REGULATOR"
    FIELD_SURVEYOR = "FIELD_SURVEYOR"
    AUDITOR = "AUDITOR"
    # KYU Etudiant : verification humaine des dossiers (specification KYU, section 2)
    KYU_VERIFIER = "KYU_VERIFIER"
    KYU_SUPERVISOR = "KYU_SUPERVISOR"
    # Chercheur (distinct de l'etudiant : pas de KYU, informations d'affiliation propres)
    RESEARCHER = "RESEARCHER"
    # Responsable d'un centre de recherche : accepte d'accueillir un memoire
    RESEARCH_CENTER = "RESEARCH_CENTER"
    # Membre du Jury Special : examine les dossiers TCO et de viabilite
    JURY = "JURY"
    # Detenteur de technologie ou de brevet (Guichet international, transfert de technologie)
    TECH_HOLDER = "TECH_HOLDER"
    # Dossier v3.1, Partie C : institutions publiques (ministeres, regulateurs, organismes publics)
    INSTITUTION = "INSTITUTION"
    # Dossier v3.1, Partie C (fin) : tableaux de bord internes de suivi de l'Incubateur
    FOLLOWUP_OFFICER = "FOLLOWUP_OFFICER"  # responsable du suivi du Memoire-projet d'entreprise
    PME_OFFICER = "PME_OFFICER"  # responsable du suivi-evaluation du Parcours MPME
    JURY_OFFICER = "JURY_OFFICER"  # responsable du suivi-evaluation et de l'organisation des jurys
    # Dossier v3.1, Partie E : espace partenaire et transparence financiere (PTF-GCL-2026)
    FINANCE_MANAGER = "FINANCE_MANAGER"  # gestionnaire financier de l'Incubateur
    PROJECT_MANAGER = "PROJECT_MANAGER"  # chef de projet (un par projet)
    FINANCE_VALIDATOR = "FINANCE_VALIDATOR"  # validateur des depenses
    COORDINATOR = "COORDINATOR"  # Coordination Generale du Programme (note GCL-SITE-2026-11-COR, 2.1)
    FINANCE_AUDITOR = "FINANCE_AUDITOR"  # auditeur financier, acces en lecture limite dans le temps
    # Dossier v7.5, Partie C section 4 : equipe d'ecoute et de soutien (psychologues, assistants sociaux).
    LISTENING_TEAM = "LISTENING_TEAM"
    # Registre unique des plaintes et signalements (RUP) : organes competents cloisonnes.
    ETHICS_CELL = "ETHICS_CELL"  # Cellule Ethique et Equite (harcelement, tolerance zero)
    ANTICORRUPTION_CELL = "ANTICORRUPTION_CELL"  # Cellule anticorruption (corruption, prete-nom, fraude)
    # Profils Particuliers et Parrains (dossier v7.5, p. 139-140, 207-209).
    PARTICULIER = "PARTICULIER"
    PARRAIN = "PARRAIN"  # College des Parrains institutionnels : uniquement par invitation de l'administration
    # Institutions — acheteurs publics (type valide par l'Incubateur) : outils d'achat du donneur d'ordre.
    PUBLIC_BUYER = "PUBLIC_BUYER"
    # Module « Foi et Prospérité » (Dimanche, Vendredi et Sabbat du Contenu Local, pack v7.5).
    FIDELE = "FIDELE"  # fidele inscrit, communaute declaree (inscription libre)
    DCL_COMMUNITY = "DCL_COMMUNITY"  # role dans une communaute de foi partenaire (pasteur, Ambassadeur GCL, tresorier...)
    DCL_OFFICER = "DCL_OFFICER"  # equipe GCL du module : etude, validation, jalons, communautes, kit, suivi-evaluation
    DCL_RELIGIOUS_VALIDATOR = "DCL_RELIGIOUS_VALIDATOR"  # validateur religieux designe par GCL (guides du Vendredi)
    DCL_JURY = "DCL_JURY"  # jury independant de la conference : lecture seule du classement du Prix
    # Dossier v7.5, Partie F : Registre GCL de la propriete reelle des MPME (reglement GCL-RPR-2026-01).
    # Comptes internes crees par l'administration uniquement ; double authentification obligatoire.
    REGISTRY_AGENT = "REGISTRY_AGENT"  # agent de la Cellule de verification
    REGISTRY_MANAGER = "REGISTRY_MANAGER"  # Responsable du Registre
    APPEALS_COMMITTEE = "APPEALS_COMMITTEE"  # membre du Comite de recours (Art. 25)
    # Economiste en chef du projet : modele economique interne (classeur de simulation) ; compte interne, MFA obligatoire.
    CHIEF_ECONOMIST = "CHIEF_ECONOMIST"
    # Module Sujets (livrable du 7 novembre 2026, GCL-SPEC-VAL-2026-01 §7.4) : membre du comite technique (sujets sans
    # validation, decision sur preuves, plafond de 20 %). Compte interne cree par l'administration, double authentification.
    TECH_COMMITTEE = "TECH_COMMITTEE"
    # Index public LSO (specification GCL-LSO-2026-01-DEV, section 8) : membre du Comite d'evaluation LSO du Programme.
    LSO_COMMITTEE = "LSO_COMMITTEE"
    # Reserve des ingenieurs du transfert technologique (note GCL-SITE-2026-11-RIT) : profil « Ingenieur, Reserve du
    # transfert », inscription libre (bouton « Je candidate » de /reserve-ingenieurs), fiche FE-GCL-INGENIEUR-2026.
    RESERVE_ENGINEER = "RESERVE_ENGINEER"
    # Module « Documents » (note GCL-SITE-2026-11-DOC, chapitre 3) : comptes internes crees par l'administration,
    # double authentification obligatoire (core.internal_access).
    SECRETARIAT_GENERAL = "SECRETARIAT_GENERAL"  # Secretariat General, gestionnaire du back-office documentaire
    BOARD_MEMBER = "BOARD_MEMBER"  # Administrateur, membre du Conseil d'Administration (espace des administrateurs)
    IT_ADMIN = "IT_ADMIN"  # F4, administrateur technique : regle les droits, aucun acces au contenu strictement confidentiel
    DATA_PROTECTION_OFFICER = "DATA_PROTECTION_OFFICER"  # Referent protection des donnees (journaux)
    INTERNAL_AUDITOR = "INTERNAL_AUDITOR"  # Audit interne (journaux)


class UserStatus(models.TextChoices):
    PENDING_VERIFICATION = "PENDING_VERIFICATION"
    ACTIVE = "ACTIVE"
    LOCKED = "LOCKED"
    DISABLED = "DISABLED"


class HubStatus(models.TextChoices):
    DRAFT = "DRAFT"
    ACTIVE = "ACTIVE"
    INACTIVE = "INACTIVE"


class UniversityStatus(models.TextChoices):
    """Statut d'une fiche du referentiel des universites (KYU-UNI-02 a 04)."""

    VERIFIED = "VERIFIED"
    PENDING = "PENDING"
    REJECTED = "REJECTED"


class StudyLevel(models.TextChoices):
    LICENCE = "LICENCE"
    MASTER = "MASTER"
    DOCTORAT = "DOCTORAT"


class MentorType(models.TextChoices):
    PROFESSOR = "PROFESSOR"
    EXPERT = "EXPERT"


class InvestorType(models.TextChoices):
    INDIVIDUAL = "INDIVIDUAL"
    FUND = "FUND"
    BANK = "BANK"
    DONOR = "DONOR"


class GuichetStatus(models.TextChoices):
    DRAFT = "DRAFT"
    ACTIVE = "ACTIVE"
    INACTIVE = "INACTIVE"
    ARCHIVED = "ARCHIVED"


class ApplicationStatus(models.TextChoices):
    DRAFT = "DRAFT"
    SUBMITTED = "SUBMITTED"
    UNDER_REVIEW = "UNDER_REVIEW"
    INCOMPLETE = "INCOMPLETE"
    VALIDATED = "VALIDATED"
    REJECTED = "REJECTED"


class ProjectStatus(models.TextChoices):
    DRAFT = "DRAFT"
    SUBMITTED = "SUBMITTED"
    UNDER_REVIEW = "UNDER_REVIEW"
    SHORTLISTED = "SHORTLISTED"
    IN_MENTORSHIP = "IN_MENTORSHIP"
    PROTOTYPE_IN_PROGRESS = "PROTOTYPE_IN_PROGRESS"
    PROTOTYPE_SUBMITTED = "PROTOTYPE_SUBMITTED"
    VALIDATED = "VALIDATED"
    IN_INCUBATION = "IN_INCUBATION"
    SME_FORMALIZING = "SME_FORMALIZING"
    SME_CREATED = "SME_CREATED"
    SEEKING_FUNDING = "SEEKING_FUNDING"
    FUNDED = "FUNDED"
    IN_OPERATION = "IN_OPERATION"
    ARCHIVED = "ARCHIVED"
    REJECTED = "REJECTED"


class ProjectDocumentType(models.TextChoices):
    MEMOIRE = "MEMOIRE"
    PROTOTYPE = "PROTOTYPE"
    PITCH_DECK = "PITCH_DECK"
    RAPPORT = "RAPPORT"
    AUTRE = "AUTRE"


class EvaluationDecision(models.TextChoices):
    APPROVE = "APPROVE"
    REQUEST_CHANGES = "REQUEST_CHANGES"
    REJECT = "REJECT"


class ProblemStatus(models.TextChoices):
    DRAFT = "DRAFT"
    SUBMITTED = "SUBMITTED"
    UNDER_REVIEW = "UNDER_REVIEW"
    PUBLISHED = "PUBLISHED"
    CLOSED = "CLOSED"
    REJECTED = "REJECTED"


class ProblemConfidentiality(models.TextChoices):
    PUBLIC = "PUBLIC"
    RESTRICTED = "RESTRICTED"
    CONFIDENTIAL = "CONFIDENTIAL"


class FundingRequestStatus(models.TextChoices):
    PENDING = "PENDING"
    UNDER_REVIEW = "UNDER_REVIEW"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"


class InvestmentInterestStatus(models.TextChoices):
    PENDING = "PENDING"
    CONTACTED = "CONTACTED"
    IN_DISCUSSION = "IN_DISCUSSION"
    CLOSED = "CLOSED"


class DonationStatus(models.TextChoices):
    PENDING = "PENDING"
    ACKNOWLEDGED = "ACKNOWLEDGED"
    CLOSED = "CLOSED"


class EventStatus(models.TextChoices):
    PLANNED = "PLANNED"
    ONGOING = "ONGOING"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


class ArticleStatus(models.TextChoices):
    DRAFT = "DRAFT"
    SUBMITTED = "SUBMITTED"
    MODERATION = "MODERATION"
    PUBLISHED = "PUBLISHED"
    ARCHIVED = "ARCHIVED"


class DocumentConfidentiality(models.TextChoices):
    PUBLIC = "PUBLIC"
    INTERNAL = "INTERNAL"
    CONFIDENTIAL = "CONFIDENTIAL"
    RESTRICTED = "RESTRICTED"


class ScanStatus(models.TextChoices):
    PENDING = "PENDING"
    CLEAN = "CLEAN"
    INFECTED = "INFECTED"
    NOT_SCANNED = "NOT_SCANNED"
    SCAN_ERROR = "SCAN_ERROR"


class NotificationChannel(models.TextChoices):
    EMAIL = "EMAIL"
    IN_APP = "IN_APP"
    PUSH = "PUSH"
    SMS = "SMS"


class NotificationType(models.TextChoices):
    ACCOUNT_CREATED = "ACCOUNT_CREATED"
    EMAIL_VERIFIED = "EMAIL_VERIFIED"
    APPLICATION_SUBMITTED = "APPLICATION_SUBMITTED"
    APPLICATION_INCOMPLETE = "APPLICATION_INCOMPLETE"
    APPLICATION_VALIDATED = "APPLICATION_VALIDATED"
    APPLICATION_REJECTED = "APPLICATION_REJECTED"
    PROJECT_SUBMITTED = "PROJECT_SUBMITTED"
    PROJECT_EVALUATED = "PROJECT_EVALUATED"
    PROJECT_VALIDATED = "PROJECT_VALIDATED"
    NEW_PROBLEM = "NEW_PROBLEM"
    PROBLEM_CANDIDATE_RETAINED = "PROBLEM_CANDIDATE_RETAINED"
    DEADLINE_REMINDER = "DEADLINE_REMINDER"
    CAMPUS_TOUR_EVENT = "CAMPUS_TOUR_EVENT"
    NEW_OPPORTUNITY = "NEW_OPPORTUNITY"
    STATUS_CHANGED = "STATUS_CHANGED"
    SECURITY_NEW_DEVICE = "SECURITY_NEW_DEVICE"
    SECURITY_ACCOUNT_LOCKED = "SECURITY_ACCOUNT_LOCKED"
    # Moteur d'arbitrage
    EVALUATION_SUBMITTED = "EVALUATION_SUBMITTED"
    EVALUATION_VALIDATED = "EVALUATION_VALIDATED"
    LOCK_TRIGGERED = "LOCK_TRIGGERED"
    LSO_DECISION = "LSO_DECISION"
    AUDIT_REQUESTED = "AUDIT_REQUESTED"
    AUDITOR_INVITED = "AUDITOR_INVITED"
    # KYU Etudiant (section 10)
    KYU_SUBMITTED = "KYU_SUBMITTED"
    KYU_COMPLEMENT_REQUESTED = "KYU_COMPLEMENT_REQUESTED"
    KYU_COMPLEMENT_REMINDER = "KYU_COMPLEMENT_REMINDER"
    KYU_VALIDATED = "KYU_VALIDATED"
    KYU_REJECTED = "KYU_REJECTED"
    KYU_CLOSED = "KYU_CLOSED"
    KYU_DRAFT_REMINDER = "KYU_DRAFT_REMINDER"
    KYU_APPEAL_DECIDED = "KYU_APPEAL_DECIDED"
    KYU_ESCALATION = "KYU_ESCALATION"
    # Encadrement des memoires (encadreur et centre de recherche)
    SUPERVISION_REQUESTED = "SUPERVISION_REQUESTED"
    SUPERVISION_ACCEPTED = "SUPERVISION_ACCEPTED"
    SUPERVISION_DECLINED = "SUPERVISION_DECLINED"
    PLATFORM_INVITATION = "PLATFORM_INVITATION"
    # Calculateurs TCO
    TCO_SUBMITTED = "TCO_SUBMITTED"
    TCO_COMMENTED = "TCO_COMMENTED"
    TCO_CHANGES_REQUESTED = "TCO_CHANGES_REQUESTED"
    TCO_ACCEPTED = "TCO_ACCEPTED"
    # Suivi des boursiers et versements par livrable
    FOLLOWUP_STATUS_CHANGED = "FOLLOWUP_STATUS_CHANGED"
    DELIVERABLE_DEPOSITED = "DELIVERABLE_DEPOSITED"
    DELIVERABLE_OPINION = "DELIVERABLE_OPINION"
    DELIVERABLE_DECISION = "DELIVERABLE_DECISION"
    DELIVERABLE_REMINDER = "DELIVERABLE_REMINDER"
    DELIVERABLE_LATE = "DELIVERABLE_LATE"
    TRANCHE_PAID = "TRANCHE_PAID"
    # Module Sujets (GCL-SPEC-VAL-2026-01 §8) : annonce groupee de publication (une par tableau de bord, decision Q11),
    # puis les evenements du circuit de validation, d'ouverture et de mise en relation (32 caracteres au plus).
    SUJETS_PUBLIES = "SUJETS_PUBLIES"
    SUJET_NOUVEAU_SECTEUR = "SUJET_NOUVEAU_SECTEUR"
    SUJET_INVITATION = "SUJET_INVITATION"
    SUJET_VALIDATION_RECUE = "SUJET_VALIDATION_RECUE"
    SUJET_VALIDATION_VERIFIEE = "SUJET_VALIDATION_VERIFIEE"
    SUJET_PROPOSITION = "SUJET_PROPOSITION"
    SUJET_VERSION_A_CONFIRMER = "SUJET_VERSION_A_CONFIRMER"
    SUJET_OUVERT = "SUJET_OUVERT"
    SUJET_OUVERTURE_PROGRAMMEE = "SUJET_OUVERTURE_PROGRAMMEE"
    SUJET_INVITATION_BINOME = "SUJET_INVITATION_BINOME"
    SUJET_SANS_REPONSE = "SUJET_SANS_REPONSE"
    SUJET_PLAFOND_PROGRAMME = "SUJET_PLAFOND_PROGRAMME"
