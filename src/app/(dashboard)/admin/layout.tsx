"use client";

import type { ReactNode } from "react";
import {
  LayoutDashboard,
  Grid3x3,
  FileText,
  Lightbulb,
  Users,
  Newspaper,
  ShieldCheck,
  Scale,
  Table2,
  SlidersHorizontal,
  MapPinned,
  BadgeCheck,
  FlaskConical,
  Calculator,
  Settings2,
  Coins,
  CalendarDays,
  Inbox,
  ClipboardList,
  MailCheck,
  Ticket,
  Route,
  FolderInput,
  Stamp,
  Library,
  Cpu,
  HardHat,
  FileSignature,
  GraduationCap,
  ClipboardCheck,
  Factory,
  Gavel,
  KeyRound,
  Landmark,
  HeartPulse,
  HeartHandshake,
} from "lucide-react";
import { Handshake } from "lucide-react";
import { IdCard } from "lucide-react";
import { Megaphone } from "lucide-react";
import { Flag, Crown, UserRound } from "lucide-react";
import { PenLine } from "lucide-react";
import { FileSpreadsheet } from "lucide-react";
import { Briefcase } from "lucide-react";
import { UsersRound } from "lucide-react";
import { DashboardShell, type DashboardNavItem } from "@/components/layout/dashboard-shell";
import { useSession } from "@/hooks/use-session";
import { canAccessPath } from "@/lib/role-routes";
// Lot 1 (Sujets) : rubriques ajoutees seulement si le module est ouvert (SUJETS_ENABLED).
import { useWithSujetsNav } from "@/components/sujets/use-sujets";
// Lot 3b (Sujets) : tableau de suivi et campagnes d'invitation, ajoutes seulement si le module est ouvert.
import { useWithSujetsSuiviNav } from "@/components/sujets-suivi/nav";

const NAV_ITEMS: DashboardNavItem[] = [
  { href: "/admin", label: "Tableau de bord", icon: LayoutDashboard, exact: true },
  { href: "/admin/guichets", label: "Guichets", icon: Grid3x3 },
  { href: "/admin/candidatures", label: "Candidatures", icon: FileText },
  // Suivi et evaluation des boursiers : livrables, avis, decisions et versements par livrable.
  { href: "/admin/suivi", label: "Suivi des boursiers", icon: GraduationCap },
  // Tableaux de bord internes de l'Incubateur (dossier v3.1) : acces complet de l'administration.
  { href: "/suivi-memoire", label: "Suivi du Mémoire-projet", icon: ClipboardCheck },
  { href: "/suivi-pme", label: "Suivi du Parcours MPME", icon: Factory },
  { href: "/suivi-jurys", label: "Jurys et suivi-évaluation", icon: Gavel },
  { href: "/admin/problematiques", label: "Problématiques", icon: Lightbulb },
  { href: "/admin/utilisateurs", label: "Utilisateurs", icon: Users },
  // Transparence financiere (Partie E) : comptes et droits seulement, aucun droit de saisie financiere.
  { href: "/admin/acces-financiers", label: "Accès financiers", icon: KeyRound },
  // Fiches d'enregistrement des profils (FE-GCL-*-2026) : examen et Cadre reserve a GCL.
  { href: "/admin/fiches-enregistrement", label: "Fiches d'enregistrement", icon: IdCard },
  { href: "/admin/centres-recherche", label: "Centres de recherche", icon: FlaskConical },
  { href: "/admin/institutions", label: "Institutions", icon: Landmark },
  // Dossier v7.5 : RUP (signalements hors cellules Ethique et anticorruption), Parrains, Particuliers.
  { href: "/admin/signalements", label: "Signalements (RUP)", icon: Flag },
  { href: "/admin/parrains", label: "Collège des Parrains", icon: Crown },
  // Page Gouvernance (19 novembre 2026) : fiches « Le Conseil d'Administration » et « Rencontrer notre équipe ».
  { href: "/admin/equipe", label: "Gouvernance : Conseil et équipe", icon: UsersRound },
  { href: "/admin/particuliers", label: "Particuliers", icon: UserRound },
  { href: "/admin/actualites", label: "Actualités", icon: Newspaper },
  // Note GCL-SITE-2026-11-AO : publications de la page « Appels d'offres » (offres d'emploi et appels d'offres).
  { href: "/admin/appels-d-offres", label: "Appels d'offres et emplois", icon: Briefcase },
  // Note GCL-SITE-2026-11-CAR : candidatures de la page « Carrières et engagement » (équipe de recrutement).
  { href: "/admin/carrieres", label: "Candidatures carrières", icon: Briefcase },
  // Note GCL-SITE-2026-11-RIT : dossiers de la Réserve des ingénieurs, fiches PME et PME exclues (écran minimal).
  { href: "/admin/reserve-ingenieurs", label: "Réserve des ingénieurs", icon: HardHat },
  // Agenda public des evenements (fiche B10).
  { href: "/admin/evenements", label: "Agenda des événements", icon: CalendarDays },
  { href: "/admin/audit", label: "Journal d'audit", icon: ShieldCheck },
  { href: "/admin/securite", label: "Sécurité du compte", icon: KeyRound },
  // Moteur d'arbitrage (MoU Partie III)
  { href: "/admin/arbitrage", label: "Moteur d'arbitrage", icon: Scale, exact: true },
  { href: "/admin/arbitrage/grilles", label: "Grilles d'évaluation", icon: Table2 },
  { href: "/admin/arbitrage/seuils", label: "Seuils du moteur", icon: SlidersHorizontal },
  { href: "/admin/arbitrage/campagnes", label: "Campagnes IAC", icon: MapPinned },
  // Calculateurs TCO : dossiers soumis, parametres de reference versionnes, taux BCC.
  { href: "/admin/tco", label: "Calculateurs TCO", icon: Calculator, exact: true },
  { href: "/admin/tco/parametres", label: "Paramètres TCO", icon: Settings2 },
  { href: "/admin/tco/taux-change", label: "Taux de change BCC", icon: Coins },
  // KYU Etudiant : parametres, referentiels et agents (aucune piece, aucune decision).
  { href: "/admin/kyu", label: "Vérification KYU", icon: BadgeCheck },
  // Guichet international : fiches des detenteurs de technologies, appariement, accord de confidentialite.
  { href: "/admin/technologies", label: "Technologies (Guichet international)", icon: Cpu },
  // Guichet Co-Research & Tech Transfer : binomes d'innovation (detenteur + jeune chercheur congolais).
  { href: "/admin/technologies/binomes", label: "Binômes Co-Research", icon: Handshake },
  { href: "/admin/accords-confidentialite", label: "Accord de confidentialité", icon: FileSignature },
  // Espace « Mes documents » des tableaux de bord (Partie C) : pieces deposees, documents officiels, bibliotheque.
  { href: "/admin/documents-deposes", label: "Pièces déposées", icon: FolderInput },
  { href: "/admin/documents-officiels", label: "Documents officiels", icon: Stamp },
  { href: "/admin/bibliotheque", label: "Bibliothèque du Programme", icon: Library },
  // Manifeste GCL-MAN-2026-01 : validation des signatures ; modele economique interne (Economiste en chef du projet).
  { href: "/admin/manifeste", label: "Signatures du Manifeste", icon: PenLine },
  // Specification GCL-CLS-2026-01-DEV : versions de modele, registre des exemplaires numerotes, revocation.
  { href: "/admin/classeurs", label: "Classeurs du Programme", icon: FileSpreadsheet },
  { href: "/economiste-en-chef", label: "Économiste en chef du projet", icon: Calculator },
  // Formulaires publics du site (contact, demandes, abonnements, invitations, routage).
  { href: "/admin/messages", label: "Messages de contact", icon: Inbox },
  { href: "/admin/formulaires", label: "Formulaires publics", icon: ClipboardList },
  // Note GCL-SITE-2026-11-TRA : signalements « Signaler une sollicitation suspecte » (Coordination Générale).
  { href: "/admin/sollicitations", label: "Sollicitations suspectes", icon: Flag },
  // Note GCL-SITE-2026-11-BAR : signalements du Baromètre citoyen, traités par le Programme.
  { href: "/admin/barometre", label: "Baromètre citoyen", icon: Megaphone },
  { href: "/admin/abonnements", label: "Abonnements", icon: MailCheck },
  { href: "/admin/invitations", label: "Demandes d'invitation", icon: Ticket },
  { href: "/admin/routage", label: "Routage des messages", icon: Route },
  // Analyse du 9 novembre 2026 (§7) : signalements de fiches obsoletes ou erronees.
  { href: "/admin/signalements-fiches", label: "Signalements de fiches", icon: Flag },
  // Fiches Contributeur santé (FE-GCL-CONTRIBUTEUR-SANTE-2026) et Partenaire/Sponsor (FE-GCL-PARTENAIRE-2026).
  { href: "/admin/contributeurs-sante", label: "Contributeurs santé", icon: HeartPulse },
  { href: "/admin/partenaires-sponsors", label: "Partenaires et sponsors", icon: HeartHandshake },
  // Note GCL-SITE-2026-11-EF : demandes partenaires et acheteurs Elle Fournit, statistiques par canal (?canal=).
  { href: "/admin/elle-fournit", label: "Elle Fournit : partenaires et acheteurs", icon: Handshake },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  const navItems = useWithSujetsNav(NAV_ITEMS, "admin"); // Lot 1
  useWithSujetsSuiviNav(navItems, NAV_ITEMS); // Lot 3b
  // /admin/sujets/suivi est ouvert a d'autres roles internes : leur menu ne propose que ce qu'ils peuvent ouvrir.
  const { roles } = useSession();
  const visibleItems = navItems.filter((item) => canAccessPath(item.href.split("?")[0]!, roles));
  return (
    <DashboardShell roleLabel="Administration" navItems={visibleItems}>
      {children}
    </DashboardShell>
  );
}
