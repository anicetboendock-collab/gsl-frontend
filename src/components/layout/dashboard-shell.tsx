"use client";

import Link from "next/link";
import { GclLogo } from "@/components/layout/gcl-logo";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { LogOut, Menu, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { SkipLink, MAIN_ID } from "@/components/layout/skip-link";
import { pushModal } from "@/components/ui/modal-stack";
import { useInvalidateSession, useSession, type SessionRole } from "@/hooks/use-session";
import { dashboardPathForRole } from "@/lib/role-routes";
import { apiClient } from "@/lib/api-client";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { Spinner } from "@/components/ui/misc";
import { ReportButton } from "@/components/signalements/report-dialog";
import { PolicyGate } from "@/components/politiques/policy-gate";
import { TalkToSomeoneButton, TalkToSomeonePanel } from "@/components/ecoute/talk-to-someone";
import { isBeneficiarySpace } from "@/lib/ecoute";
import { SessionTimeoutWarning } from "@/components/auth/session-timeout-warning";

/** Pages ouvertes a un etudiant dont le dossier KYU n'est pas valide (KYU-INS-11). */
const isKyuApplicantPath = (pathname: string) => pathname === "/kyu" || pathname.startsWith("/kyu/");

export interface DashboardNavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
  /** Pastille a droite du libelle (nombre de messages non lus...). */
  badge?: ReactNode;
}

/**
- Coquille commune a tous les espaces prives (etudiant, professeur,
- entreprise, investisseur, partenaire, admin) : sidebar de navigation,
- barre superieure avec notifications et session, contenu de page.
- Chaque espace fournit sa propre liste de `navItems` et son `roleLabel`.
 */
export function DashboardShell({
  navItems,
  roleLabel,
  allowedRoles,
  children,
}: {
  navItems: DashboardNavItem[];
  roleLabel: string;
  /**
- Roles admis dans l'espace (garde d'affichage, doublee par `src/middleware.ts` ; le RBAC reste
- applique par l'API). Un compte sans aucun de ces roles est renvoye vers son propre espace.
- Confort d'interface seulement (audit F2) : roles issus de /auth/me, reinscriptibles ; la garde
- qui compte est celle du middleware, sur le jeton signe (`SPACE_ACCESS`, lib/role-routes.ts).
   */
  allowedRoles?: SessionRole["role"][];
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, kyuRequired, roles, primaryRole } = useSession();

  // Verrouille le scroll global (html + body) au profit de `<main>` uniquement dans les espaces tableau de bord.
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;

    const prevHtmlOverflow = html.style.overflow;
    const prevHtmlHeight = html.style.height;
    const prevBodyOverflow = body.style.overflow;
    const prevBodyHeight = body.style.height;

    html.style.overflow = "hidden";
    html.style.height = "100dvh";
    body.style.overflow = "hidden";
    body.style.height = "100dvh";

    return () => {
      html.style.overflow = prevHtmlOverflow;
      html.style.height = prevHtmlHeight;
      body.style.overflow = prevBodyOverflow;
      body.style.height = prevBodyHeight;
    };
  }, []);

  // KYU-INS-11 : un compte etudiant en attente de validation n'atteint que le parcours et le statut.
  const kyuBlocked = kyuRequired && !isKyuApplicantPath(pathname);
  useEffect(() => {
    if (kyuBlocked) router.replace("/kyu");
  }, [kyuBlocked, router]);
  // Tant que la session n'est pas chargee, rien n'est affiche ; ensuite, seul un role admis entre.
  const roleDenied = !!allowedRoles && !!user && !roles.some((role) => allowedRoles.includes(role));
  const roleBlocked = !!allowedRoles && (!user || roleDenied);
  useEffect(() => {
    if (roleDenied) router.replace(dashboardPathForRole(primaryRole));
  }, [roleDenied, primaryRole, router]);
  const invalidateSession = useInvalidateSession();
  const [mobileOpen, setMobileOpen] = useState(false);
  // Menu latéral sur petit écran : focus dedans et piégé, Échap le ferme, retour au bouton « Ouvrir le menu ».
  const drawerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const panel = drawerRef.current;
    if (!mobileOpen || !panel) return;
    const release = pushModal({
      panel,
      trigger: document.activeElement as HTMLElement | null,
      onEscape: () => setMobileOpen(false),
    });
    panel.focus();
    // Passage en grand écran : le menu disparaît, le piège de focus ne doit pas lui survivre.
    const wide = window.matchMedia("(min-width: 1024px)");
    const onWide = () => wide.matches && setMobileOpen(false);
    wide.addEventListener("change", onWide);
    return () => {
      wide.removeEventListener("change", onWide);
      release();
    };
  }, [mobileOpen]);
  // Note GCL-SITE-2026-11-SM : « Parler à quelqu'un » dans les espaces des bénéficiaires (état local seulement).
  const beneficiary = isBeneficiarySpace(pathname);
  const [talkOpen, setTalkOpen] = useState(false);

  async function handleLogout() {
    await apiClient.post("/auth/logout").catch(() => undefined);
    invalidateSession();
    window.location.href = "/";
  }

  const matches = (item: DashboardNavItem) => (item.exact ? pathname === item.href : pathname.startsWith(item.href));
  // Plusieurs entrees correspondent par prefixe (« Problématiques » et « Nouvelle problématique ») :
  // seule la plus precise (adresse la plus longue) est active.
  const activeHref = navItems.filter(matches).reduce<string | null>(
    (best, item) => (best === null || item.href.length > best.length ? item.href : best),
    null,
  );
  const isActive = (item: DashboardNavItem) => item.href === activeHref;

  const sidebarContent = (
    <>
      <Link href="/" className="flex shrink-0 items-center gap-2.5 px-2 font-display text-[0.95rem] font-bold leading-tight">
        <GclLogo height={72} adaptive />
      </Link>
      <p className="mt-1 shrink-0 px-2 text-xs uppercase tracking-wide text-muted-foreground">{roleLabel}</p>

      <nav className="mt-6 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pr-1">
        {navItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMobileOpen(false)}
            aria-current={isActive(item) ? "page" : undefined}
            className={cn(
              "focus-ring flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-surface-muted hover:text-foreground",
              isActive(item) && "bg-primary-50 text-primary-700",
            )}
          >
            <item.icon className="h-4 w-4 shrink-0" />
            {item.label}
            {item.badge}
          </Link>
        ))}
      </nav>

      <div className="mt-auto shrink-0 border-t border-border pt-4">
        <div className="flex items-center gap-2 px-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-100 text-xs font-semibold text-primary-700">
            {user?.fullName?.slice(0, 1).toUpperCase() ?? "?"}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-foreground">{user?.fullName ?? "..."}</p>
            <p className="truncate text-xs text-muted-foreground">{user?.email ?? ""}</p>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="focus-ring mt-3 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-surface-muted hover:text-foreground"
        >
          <LogOut className="h-4 w-4" />
          Déconnexion
        </button>
      </div>
    </>
  );

  return (
    <div className="dashboard-type flex h-full overflow-hidden bg-surface-muted/40">
      <SkipLink />
      <aside className="hidden h-full w-64 shrink-0 flex-col border-r border-border bg-surface p-4 lg:flex">
        {sidebarContent}
      </aside>

      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40 bg-foreground/30 lg:hidden"
              onClick={() => setMobileOpen(false)}
            />
            <motion.aside
              ref={drawerRef}
              role="dialog"
              aria-modal="true"
              aria-label="Menu"
              tabIndex={-1}
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-y-0 left-0 z-50 flex w-64 flex-col overflow-y-auto border-r border-border bg-surface p-4 lg:hidden"
            >
              {sidebarContent}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-border bg-surface px-4 lg:px-8">
          <button
            className="focus-ring rounded-lg p-2 lg:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Ouvrir le menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="hidden lg:block" />
          <div className="flex items-center gap-2">
            {beneficiary && <TalkToSomeoneButton open={talkOpen} onToggle={() => setTalkOpen((v) => !v)} />}
            {/* Dossier v7.5 : rubrique « Signaler » (RUP), en un clic depuis chaque tableau de bord. */}
            <ReportButton />
            <NotificationBell />
          </div>
        </header>
        {beneficiary && <TalkToSomeonePanel open={talkOpen} onClose={() => setTalkOpen(false)} />}
        <main id={MAIN_ID} tabIndex={-1} className="min-h-0 min-w-0 flex-1 overflow-y-auto p-4 outline-none lg:p-8">
          {kyuBlocked || roleBlocked ? (
            <div className="flex justify-center py-16">
              <Spinner />
            </div>
          ) : (
            <PolicyGate>{children}</PolicyGate>
          )}
        </main>
        <SessionTimeoutWarning />
      </div>
    </div>
  );
}