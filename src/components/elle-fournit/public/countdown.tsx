"use client";

import { useEffect, useState } from "react";
import type { EfLang } from "@/lib/elle-fournit-public";
import { EF_TEXTS } from "./texts";

/**
 * Compte à rebours jusqu'à la clôture des candidatures (vendredi 5 février 2027, 23 h 59, heure de Kinshasa).
 * Logique inchangée : même heure serveur au premier rendu, heure du navigateur après montage, mise à jour toutes les
 * 30 secondes, phrase complète pour les lecteurs d'écran. Seul l'habillage change.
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
      <p className="text-base font-medium text-[#a61e55]" data-testid="ef-countdown-closed">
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
        <p aria-hidden className="text-sm font-semibold text-[#a61e55]">
          {t.title}
        </p>
        <ol aria-hidden className="mt-3 grid grid-cols-3 gap-3">
          {units.map(([value, label]) => (
            <li
              key={label}
              className="rounded-2xl border border-[#f3c4d7] bg-white/85 px-3 py-3 text-center shadow-[0_4px_14px_rgba(214,51,108,0.10)]"
            >
              <span className="block font-display text-4xl font-bold leading-none tabular-nums text-[#d6336c]">
                {value}
              </span>
              <span className="mt-1.5 block text-xs font-medium text-[#7a4a64]">{label}</span>
            </li>
          ))}
        </ol>
      </div>
      <p className="mt-3 text-sm text-[#7a4a64]">
        <time dateTime={new Date(deadline).toISOString()}>{t.deadline}</time>
      </p>
    </div>
  );
}