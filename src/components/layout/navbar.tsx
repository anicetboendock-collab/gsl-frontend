"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ChevronDown, LayoutDashboard, LogOut, Menu, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { useSession, useInvalidateSession } from "@/hooks/use-session";
import { apiClient } from "@/lib/api-client";
import { dashboardPathForRole } from "@/lib/role-routes";
import { NotificationBell } from "@/components/notifications/notification-bell";
import { GclLogo } from "@/components/layout/gcl-logo";
import { ECOUTE_PAGE_PATH } from "@/lib/ecoute";
// Lot 1 (Sujets)
import { useWithSujetsPublicNav } from "@/components/sujets/use-sujets";

/**
 * Menu principal (dossier des contenus v3.1, Partie A, section 3) : trois menus deroulants
 * (Le Programme, Participer, Evenements, ce dernier relie aussi a /agenda), les liens Appels d'offres et Ressources, et les boutons Connexion /
 * Rejoindre le Programme. Accessible au clavier : chaque menu est un bouton `aria-expanded`
 * qui commande sa liste ; Echap ferme le menu ouvert et rend le focus a son bouton.
 */
interface NavLink {
  href: string;
  label: string;
  /** Sous-page (affichee en retrait sous la precedente). */
  nested?: boolean;
}

interface NavGroup {
  label: string;
  /** Page du menu lui-même (demande du 19 novembre 2026 : « Événements » mène à /agenda, en plus de son sous-menu). */
  href?: string;
  links: NavLink[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: "Le Programme",
    links: [
      { href: "/a-propos", label: "À propos" },
      { href: "/guichets", label: "Guichets sectoriels" },
      { href: "/guichet-international", label: "Guichet international" },
      // Note GCL-SITE-2026-11-RIT : Guichet Brevets Clé en Main (la Réserve des ingénieurs en est une sous-page).
      { href: "/guichet-brevets", label: "Guichet Brevets Clé en Main", nested: true },
      { href: "/bootcamps", label: "Bootcamps" },
      { href: "/piliers", label: "Nos piliers" },
      { href: "/commande-ferme", label: "Commande ferme", nested: true },
      { href: "/cash-flow-direct", label: "Cash-Flow Direct", nested: true },
      { href: "/is-sante", label: "IS-Santé GCL", nested: true },
      { href: "/gouvernance", label: "Gouvernance" },
      { href: "/transparence", label: "Transparence et équité" },
      // Note GCL-SITE-2026-11-COR, section 7 : Index public des Licences Sociales d'Opérer, sous « Transparence ».
      { href: "/index-lso", label: "Index public des Licences Sociales d'Opérer", nested: true },
      { href: "/methode-contenu-local", label: "Méthode du contenu local" },
      // Foi et Prospérité et ses trois sous-entrées (pack v7.5, 05_Contenus_page_site_DCL).
      { href: "/foi-et-prosperite", label: "Foi et Prospérité" },
      { href: "/foi-et-prosperite/dimanche-du-contenu-local", label: "1. Dimanche du Contenu Local", nested: true },
      { href: "/foi-et-prosperite/vendredi-du-contenu-local", label: "2. Vendredi du Contenu Local", nested: true },
      { href: "/foi-et-prosperite/sabbat-du-contenu-local", label: "3. Sabbat du Contenu Local", nested: true },
    ],
  },
  {
    label: "Participer",
    links: [
      { href: "/etudiants-chercheurs", label: "Étudiants et chercheurs" },
      { href: "/pme", label: "MPME" },
      // Note GCL-SITE-2026-11-EF : parcours Elle Fournit 2027 (entreprises de femmes, acheteurs, partenaires).
      { href: "/elle-fournit", label: "Elle Fournit" },
      { href: "/entreprises", label: "Entreprises donneuses d'ordre" },
      { href: "/universites-laboratoires", label: "Universités, encadreurs et laboratoires" },
      { href: "/guichet-international", label: "Détenteurs de technologies" },
      { href: "/investisseurs", label: "Investisseurs" },
      // Manifeste des Transformateurs et Pionniers Industriels du Congo : texte, signataires et signature en ligne.
      { href: "/manifeste", label: "Signer le Manifeste" },
      // Note GCL-SITE-2026-11-BAR : rubrique « Baromètre citoyen de l'acceptabilité » et ses trois entrées.
      { href: "/barometre", label: "Baromètre citoyen de l'acceptabilité" },
      { href: "/barometre/faire-entendre-votre-voix", label: "Faire entendre votre voix", nested: true },
      { href: "/barometre/donner-votre-avis", label: "Donner votre avis", nested: true },
      { href: "/barometre/resultats", label: "Les résultats", nested: true },
      // Note GCL-SITE-2026-11-SM : page de la cellule d'écoute (/ecoute).
      { href: ECOUTE_PAGE_PATH, label: "Santé mentale et bien-être" },
      // Note GCL-SITE-2026-11-CAR : page « Carrières et engagement » (emplois, stages, volontariat).
      { href: "/carrieres", label: "Carrières et engagement" },
    ],
  },
  {
    label: "Événements",
    href: "/agenda",
    links: [
      { href: "/campus-tour", label: "Campus Tour" },
      { href: "/agenda", label: "Agenda" },
    ],
  },
];

/**
 * Liens directs du menu principal (Partie A, section 3 du dossier v3.1) : Appels d'offres, Ressources.
 * Note GCL-SITE-2026-11-AO : « Appels d'offres » remplace « Actualités » au même emplacement.
 */
const TOP_LINKS: (NavLink & { highlight?: boolean })[] = [
  // Demande du client du 19 novembre 2026 : Elle Fournit mis en avant dans le menu principal.
  { href: "/elle-fournit", label: "Elle Fournit", highlight: true },
  { href: "/appels-d-offres", label: "Appels d'offres" },
  { href: "/ressources", label: "Ressources" },
];

function isCurrent(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Navbar() {
  // Lot 1 (Sujets) : lien « Catalogue des sujets » seulement si le module est ouvert (SUJETS_ENABLED).
  const navGroups = useWithSujetsPublicNav(NAV_GROUPS);
  const pathname = usePathname() ?? "/";
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const hoverCloseRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // N'active le survol que sur les peripheriques a pointeur fin (souris/trackpad).
  const [canHover, setCanHover] = useState(false);
  const baseId = useId();
  const { user, isAuthenticated, primaryRole } = useSession();
  const invalidateSession = useInvalidateSession();

  // Detection du type de pointeur : pas de hover sur tactile.
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const update = () => setCanHover(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const cancelHoverClose = () => {
    if (hoverCloseRef.current !== null) {
      clearTimeout(hoverCloseRef.current);
      hoverCloseRef.current = null;
    }
  };

  // Ouvre ce menu (ferme donc celui qui etait ouvert).
  const openGroupMenu = (label: string) => {
    cancelHoverClose();
    setOpenGroup(label);
  };

  // Bascule ce menu (clic / clavier).
  const toggleGroupMenu = (label: string) => {
    cancelHoverClose();
    setOpenGroup((current) => (current === label ? null : label));
  };

  // Delai court : laisse le temps de traverser l'espace bouton -> panneau.
  const scheduleGroupClose = () => {
    cancelHoverClose();
    hoverCloseRef.current = setTimeout(() => {
      hoverCloseRef.current = null;
      setOpenGroup(null);
    }, 180);
  };

  // Nettoyage du timer de survol au demontage.
  useEffect(() => {
    return () => {
      if (hoverCloseRef.current !== null) clearTimeout(hoverCloseRef.current);
    };
  }, []);

  // Fermeture des menus a chaque changement de page.
  useEffect(() => {
    setOpenGroup(null);
    setMobileOpen(false);
  }, [pathname]);

  // Clic en dehors et touche Echap : ferment le menu deroulant ouvert.
  useEffect(() => {
    if (!openGroup) return;
    function onPointerDown(event: PointerEvent) {
      if (navRef.current && !navRef.current.contains(event.target as Node)) setOpenGroup(null);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && openGroup) {
        triggerRefs.current[openGroup]?.focus();
        setOpenGroup(null);
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openGroup]);

  useEffect(() => {
    if (!mobileOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setMobileOpen(false);
      menuButtonRef.current?.focus();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  async function handleLogout() {
    await apiClient.post("/auth/logout").catch(() => undefined);
    invalidateSession();
    window.location.href = "/";
  }

  const groupId = (label: string) => `${baseId}-${label.replace(/\W+/g, "-")}`;

  return (
    <header className="sticky top-0 z-50 border-b border-border/80 bg-background/90 backdrop-blur-md supports-[backdrop-filter]:bg-background/75">
      <div className="container flex h-[4.5rem] items-center justify-between gap-3">
        <Link href="/" className="focus-ring flex min-w-0 items-center gap-2.5 rounded-md font-display text-lg font-bold tracking-tight">
          {/* Le logo officiel porte deja le nom « Génération Contenu Local » : pas de texte en double. */}
          <GclLogo height={60} priority adaptive />
        </Link>

        <nav ref={navRef} aria-label="Menu principal" className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {navGroups.map((group) => {
              const open = openGroup === group.label;
              const active = group.links.some((link) => isCurrent(pathname, link.href));
              return (
                <li
                  key={group.label}
                  className="relative"
                  onPointerEnter={canHover ? () => openGroupMenu(group.label) : undefined}
                  onPointerLeave={canHover ? scheduleGroupClose : undefined}
                >
                  {group.href ? (
                    // Menu avec sa propre page (« Événements » -> /agenda) : l'intitulé est un lien, la flèche ouvre le sous-menu.
                    <div className="inline-flex items-center">
                      <Link
                        href={group.href}
                        aria-current={pathname === group.href ? "page" : undefined}
                        data-active={active || undefined}
                        className={cn(
                          "focus-ring nav-underline inline-flex min-h-11 items-center rounded-md py-2 pl-3 pr-1 text-[0.9375rem] font-medium text-foreground/75 transition-colors hover:text-foreground",
                          (open || active) && "text-foreground",
                        )}
                      >
                        {group.label}
                      </Link>
                      <button
                        type="button"
                        ref={(el) => {
                          triggerRefs.current[group.label] = el;
                        }}
                        aria-expanded={open}
                        aria-controls={groupId(group.label)}
                        aria-label={`Sous-menu ${group.label}`}
                        onClick={() => toggleGroupMenu(group.label)}
                        className={cn(
                          "focus-ring inline-flex min-h-11 items-center rounded-md px-1.5 py-2 text-foreground/75 transition-colors hover:text-foreground",
                          (open || active) && "text-foreground",
                        )}
                      >
                        <ChevronDown aria-hidden className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      ref={(el) => {
                        triggerRefs.current[group.label] = el;
                      }}
                      aria-expanded={open}
                      aria-controls={groupId(group.label)}
                      onClick={() => toggleGroupMenu(group.label)}
                      className={cn(
                        "focus-ring nav-underline inline-flex min-h-11 items-center gap-1 rounded-md px-3 py-2 text-[0.9375rem] font-medium text-foreground/75 transition-colors hover:text-foreground",
                        (open || active) && "text-foreground",
                      )}
                      data-active={active || undefined}
                    >
                      {group.label}
                      <ChevronDown aria-hidden className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
                    </button>
                  )}
                  <ul
                    id={groupId(group.label)}
                    hidden={!open}
                    className={cn(
                      "absolute left-0 top-full z-50 mt-2 w-80 rounded-lg border border-border bg-surface p-2 pt-3 shadow-[0_24px_48px_-16px_rgba(28,28,28,0.28)]",
                      // Les menus longs (« Participer ») sont plafonnes et defilent au lieu de deborder de l'ecran.
                      "max-h-[min(70vh,32rem)] overflow-y-auto overscroll-contain [scrollbar-width:thin]",
                    )}
                  >
                    {group.links.map((link) => (
                      <li key={`${group.label}-${link.href}-${link.label}`}>
                        <Link
                          href={link.href}
                          aria-current={pathname === link.href ? "page" : undefined}
                          onClick={() => setOpenGroup(null)}
                          className={cn(
                            "focus-ring group/item flex items-center justify-between gap-3 rounded-md px-3 py-2.5 text-sm text-foreground transition-colors hover:bg-surface-muted",
                            link.nested && "ml-4 rounded-l-none border-l border-border pl-3 text-muted-foreground",
                            pathname === link.href && "font-semibold text-heading",
                          )}
                        >
                          {link.label}
                          <span
                            aria-hidden
                            className={cn(
                              "h-1.5 w-1.5 shrink-0 rotate-45 bg-dot opacity-0 transition-opacity duration-200 group-hover/item:opacity-100",
                              pathname === link.href && "opacity-100",
                            )}
                          />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
            {TOP_LINKS.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  aria-current={isCurrent(pathname, link.href) ? "page" : undefined}
                  data-active={isCurrent(pathname, link.href) || undefined}
                  className={cn(
                    "focus-ring nav-underline flex min-h-11 items-center rounded-md px-3 py-2 text-[0.9375rem] font-medium text-foreground/75 transition-colors hover:text-foreground",
                    isCurrent(pathname, link.href) && "text-foreground",
                  )}
                >
                  {"highlight" in link && link.highlight && (
                    <span aria-hidden className="mr-1.5 inline-block h-2 w-2 rotate-45 rounded-[1px] bg-accent" />
                  )}
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="hidden items-center gap-2 lg:flex">
          {isAuthenticated ? (
            <>
              <NotificationBell />
              <Link
                href={dashboardPathForRole(primaryRole)}
                className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg bg-surface-muted px-3 text-sm font-medium hover:bg-muted"
              >
                <LayoutDashboard aria-hidden className="h-4 w-4" />
                {user?.fullName?.split(" ")[0] ?? "Mon espace"}
              </Link>
              <Button variant="ghost" size="sm" onClick={handleLogout}>
                <LogOut className="h-4 w-4" />
                Déconnexion
              </Button>
            </>
          ) : (
            <>
              <Link
                href="/connexion"
                className="focus-ring nav-underline inline-flex h-11 items-center rounded-md px-3 text-[0.9375rem] font-medium text-foreground/80 hover:text-foreground"
              >
                Connexion
              </Link>
              <Link
                href="/inscription"
                className="focus-ring inline-flex h-11 items-center rounded-md bg-cta px-4 text-[0.9375rem] font-semibold text-cta-foreground shadow-sm transition-colors duration-200 hover:bg-cta-hover"
              >
                Rejoindre le Programme
              </Link>
            </>
          )}
        </div>

        <button
          ref={menuButtonRef}
          type="button"
          className="focus-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-md lg:hidden"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label={mobileOpen ? "Fermer le menu" : "Ouvrir le menu"}
          aria-expanded={mobileOpen}
          aria-controls={`${baseId}-mobile`}
        >
          {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      <div
        id={`${baseId}-mobile`}
        hidden={!mobileOpen}
        className="max-h-[calc(100dvh-4.5rem)] overflow-y-auto border-t border-border bg-background lg:hidden"
      >
        <nav aria-label="Menu principal (mobile)" className="container flex flex-col gap-1 py-3">
          {navGroups.map((group) => (
            <MobileGroup key={group.label} group={group} pathname={pathname} id={`${groupId(group.label)}-m`} />
          ))}
          {TOP_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={isCurrent(pathname, link.href) ? "page" : undefined}
              className="focus-ring rounded-md px-3 py-3 font-display text-lg font-semibold hover:bg-surface-muted"
            >
              {link.label}
            </Link>
          ))}
          <div className="mt-2 flex flex-col gap-2 border-t border-border pt-3">
            {isAuthenticated ? (
              <>
                <Link
                  href={dashboardPathForRole(primaryRole)}
                  className="focus-ring inline-flex h-11 items-center justify-center rounded-lg bg-surface-muted text-sm font-medium"
                >
                  Mon espace
                </Link>
                <Button variant="ghost" className="w-full justify-center" onClick={handleLogout}>
                  Déconnexion
                </Button>
              </>
            ) : (
              <>
                <Link
                  href="/connexion"
                  className="focus-ring inline-flex h-11 items-center justify-center rounded-md border border-foreground/25 text-sm font-medium"
                >
                  Connexion
                </Link>
                <Link
                  href="/inscription"
                  className="focus-ring inline-flex h-11 items-center justify-center rounded-md bg-cta text-sm font-semibold text-cta-foreground"
                >
                  Rejoindre le Programme
                </Link>
              </>
            )}
          </div>
        </nav>
      </div>
    </header>
  );
}

function MobileGroup({ group, pathname, id }: { group: NavGroup; pathname: string; id: string }) {
  const [open, setOpen] = useState(() => group.links.some((link) => isCurrent(pathname, link.href)));
  return (
    <div>
      {group.href ? (
        <div className="flex items-center">
          <Link
            href={group.href}
            aria-current={pathname === group.href ? "page" : undefined}
            className="focus-ring flex-1 rounded-md px-3 py-3 font-display text-lg font-semibold hover:bg-surface-muted"
          >
            {group.label}
          </Link>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={id}
            aria-label={`Sous-menu ${group.label}`}
            onClick={() => setOpen((v) => !v)}
            className="focus-ring flex h-12 w-12 shrink-0 items-center justify-center rounded-md hover:bg-surface-muted"
          >
            <ChevronDown aria-hidden className={cn("h-5 w-5 transition-transform", open && "rotate-180")} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((v) => !v)}
          className="focus-ring flex w-full items-center justify-between rounded-md px-3 py-3 text-left font-display text-lg font-semibold hover:bg-surface-muted"
        >
          {group.label}
          <ChevronDown aria-hidden className={cn("h-5 w-5 transition-transform", open && "rotate-180")} />
        </button>
      )}
      <ul id={id} hidden={!open} className="mb-2 ml-3 border-l border-border pl-2">
        {group.links.map((link) => (
          <li key={`${link.href}-${link.label}`}>
            <Link
              href={link.href}
              aria-current={pathname === link.href ? "page" : undefined}
              className={cn(
                "focus-ring block rounded-md px-3 py-3 text-[0.9375rem] hover:bg-surface-muted",
                link.nested && "ml-4 text-muted-foreground",
                pathname === link.href && "font-semibold text-heading",
              )}
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}