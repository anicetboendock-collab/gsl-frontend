"use client";

import { useEffect, useState } from "react";
import type { EfLang } from "@/lib/elle-fournit-public";
import { EF_TEXTS } from "./texts";

/**
 * Compte à rebours jusqu'à la clôture des candidatures (vendredi 5 février 2027, 23 h 59, heure de Kinshasa).
 *
 * Pas d'erreur d'hydratation : le premier rendu, côté serveur PUIS côté navigateur, utilise la même heure (`serverNow`,
 * fixée par le serveur au moment de la requête) ; l'heure du navigateur ne prend le relais qu'après le montage. Mise à
 * jour toutes les 30 secondes (minutes affichées, pas de secondes : rien ne défile sous un lecteur d'écran). Les chiffres
 * sont décoratifs ; une phrase complète est lue par les lecteurs d'écran (`role="timer"`, annonces désactivées).
 */
export function ElleFournitCountdown({
  lang,
  deadline,
  serverNow,
}: {
  lang: EfLang;
  deadline: number;
  serverNow: number;
}) {
  const t = EF_TEXTS[lang].countdown;
  const [now, setNow] = useState(serverNow);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 30_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, []);

  const remaining = Math.max(0, deadline - now);
  if (remaining === 0) {
    return (
      <p
        className="text-base font-medium text-foreground"
        data-testid="ef-countdown-closed"
      >
        {t.closed}
      </p>
    );
  }
  const totalMinutes = Math.floor(remaining / 60_000);
  const days = Math.floor(totalMinutes / (24 * 60));
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
  const minutes = totalMinutes % 60;
  const units: [number, string][] = [
    [days, t.days(days)],
    [hours, t.hours(hours)],
    [minutes, t.minutes(minutes)],
  ];

  return (
    <div className="max-w-xl" data-testid="ef-countdown">
      <div role="timer" aria-live="off" aria-atomic="true">
        <p className="sr-only">{t.sentence(days, hours, minutes)}</p>
        <p
          aria-hidden
          className="text-xs font-semibold uppercase tracking-[0.14em] text-kicker"
        >
          {t.title}
        </p>
        <ol aria-hidden className="mt-3 grid grid-cols-3 gap-2 sm:gap-3">
          {units.map(([value, label]) => (
            <li
              key={label}
              className="rounded-lg border border-border bg-surface px-3 py-3 text-center"
            >
              <span className="block font-display text-3xl font-bold tabular-nums leading-none text-heading sm:text-4xl">
                {value}
              </span>
              <span className="mt-1.5 block text-xs font-medium text-muted-foreground">
                {label}
              </span>
            </li>
          ))}
        </ol>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        <time dateTime={new Date(deadline).toISOString()}>{t.deadline}</time>
      </p>
    </div>
  );
}
