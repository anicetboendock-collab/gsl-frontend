"use client";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { apiClient, ApiClientError } from "@/lib/api-client";
import { canonical, type Currency, type Finances, type Hypotheses, type TcoCalculation, type TcoTab, type TcoTool } from "@/lib/tco";

export interface LiveCalcError {
  kind: "offline" | "error";
  message: string;
}

interface Options {
  enabled: boolean;
  tool: TcoTool;
  tab: TcoTab;
  hypotheses: Hypotheses | null;
  finances: Finances | null;
  currency: Currency;
  exchangeRateId?: string | null;
  /** Version des parametres du schema affiche : un calcul qui en revele une autre fait relire le schema. */
  formParamsVersion?: number;
  delay?: number;
}

function isNetworkFailure(error: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  if (error instanceof TypeError) return true; // fetch : reseau coupe, DNS, CORS
  return error instanceof ApiClientError && (error.status === 502 || error.status === 503 || error.status === 504);
}

/**
 * Apercu en direct : `POST /tco/calcul` apres ~600 ms sans frappe. Une requete en cours est
 * annulee des qu'une nouvelle saisie arrive ; le dernier resultat reste affiche pendant le calcul
 * et en cas d'erreur. Hors connexion, un nouvel essai part au retour du reseau.
 */
export function useLiveCalculation({
  enabled,
  tool,
  tab,
  hypotheses,
  finances,
  currency,
  exchangeRateId,
  formParamsVersion,
  delay = 600,
}: Options) {
  const queryClient = useQueryClient();
  const [data, setData] = useState<TcoCalculation | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);
  const [error, setError] = useState<LiveCalcError | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const firstRun = useRef(true);
  const key = enabled && hypotheses && finances ? canonical({ tool, tab, hypotheses, finances, currency, exchangeRateId }) : null;

  useEffect(() => {
    const onOnline = () => setRetryTick((n) => n + 1);
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, []);

  useEffect(() => {
    if (!key || !hypotheses || !finances) return;
    const controller = new AbortController();
    const wait = firstRun.current ? 0 : delay;
    firstRun.current = false;
    setIsCalculating(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await apiClient.post<TcoCalculation>(
          "/tco/calcul",
          { tool, tab, hypotheses, finances, currency, ...(exchangeRateId ? { exchangeRateId } : {}) },
          controller.signal,
        );
        if (controller.signal.aborted || !res.data) return;
        setData(res.data);
        setError(null);
        if (formParamsVersion !== undefined && res.data.paramsVersion !== formParamsVersion) {
          void queryClient.invalidateQueries({ queryKey: ["tco", "formulaire", tool, tab] });
        }
      } catch (err) {
        if (controller.signal.aborted || (err instanceof DOMException && err.name === "AbortError")) return;
        if (isNetworkFailure(err)) {
          setError({
            kind: "offline",
            message:
              "Hors connexion : vos saisies sont conservées sur cet appareil, les résultats reviendront avec la connexion.",
          });
        } else if (err instanceof ApiClientError && err.status === 429) {
          setError({ kind: "error", message: "Trop de calculs en peu de temps : patientez quelques secondes." });
        } else {
          setError({ kind: "error", message: err instanceof Error ? err.message : "Calcul impossible." });
        }
      } finally {
        if (!controller.signal.aborted) setIsCalculating(false);
      }
    }, wait);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
    // `key` resume la saisie : les objets eux-memes changent d'identite a chaque rendu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, retryTick]);

  return { data, isCalculating: isCalculating && !!key, error };
}
