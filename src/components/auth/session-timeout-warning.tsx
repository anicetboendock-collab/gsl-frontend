"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Clock, LogOut, RefreshCw } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useInvalidateSession, useSession } from "@/hooks/use-session";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

const SESSION_DURATION_MS = 15 * 60_000;
const WARNING_BEFORE_MS = 2 * 60_000;

/**
 * B-10 : avertissement de fin de session (fenetre d'inactivite cote front,
 * alignee sur les 15 min du jeton d'acces) + redirection vers /admin/securite
 * lorsqu'une action back-office recoit 403 MFA_REQUIRED.
 */
export function SessionTimeoutWarning() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, roles } = useSession();
  const invalidateSession = useInvalidateSession();
  const { push } = useToast();
  const [warningOpen, setWarningOpen] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(Math.round(WARNING_BEFORE_MS / 1000));
  const [refreshing, setRefreshing] = useState(false);
  const lastActivityRef = useRef<number>(Date.now());

  const resetTimer = useCallback(() => {
    lastActivityRef.current = Date.now();
    setWarningOpen(false);
  }, []);

  useEffect(() => {
    if (!user) return;
    const events: (keyof WindowEventMap)[] = ["mousemove", "keydown", "click", "scroll"];
    const onActivity = () => {
      if (!warningOpen) lastActivityRef.current = Date.now();
    };
    for (const ev of events) window.addEventListener(ev, onActivity, { passive: true });

    const interval = window.setInterval(() => {
      const elapsed = Date.now() - lastActivityRef.current;
      const remaining = SESSION_DURATION_MS - elapsed;
      if (remaining <= 0) {
        setWarningOpen(false);
        window.clearInterval(interval);
      } else if (remaining <= WARNING_BEFORE_MS) {
        setSecondsLeft(Math.max(1, Math.ceil(remaining / 1000)));
        setWarningOpen(true);
      }
    }, 5_000);

    return () => {
      for (const ev of events) window.removeEventListener(ev, onActivity);
      window.clearInterval(interval);
    };
  }, [user, warningOpen]);

  useEffect(() => {
    function onMfaRequired() {
      if (roles.includes("ADMIN") && pathname.startsWith("/admin") && pathname !== "/admin/securite") {
        push({
          title: "Double authentification requise",
          description: "Activez la double authentification pour accéder à cette fonction d'administration.",
          variant: "warning",
        });
        router.replace("/admin/securite");
      }
    }
    window.addEventListener("gcl:mfa-required", onMfaRequired);
    return () => window.removeEventListener("gcl:mfa-required", onMfaRequired);
  }, [pathname, push, roles, router]);

  async function extendSession() {
    setRefreshing(true);
    try {
      await apiClient.post("/auth/refresh");
      invalidateSession();
      resetTimer();
      push({ title: "Session prolongée", variant: "success" });
    } catch {
      push({ title: "Session expirée", description: "Veuillez vous reconnecter.", variant: "warning" });
      router.replace(`/connexion?next=${encodeURIComponent(pathname)}`);
    } finally {
      setRefreshing(false);
    }
  }

  async function logout() {
    await apiClient.post("/auth/logout").catch(() => undefined);
    invalidateSession();
    window.location.href = "/connexion";
  }

  if (!user) return null;

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;

  return (
    <Modal
      open={warningOpen}
      onClose={extendSession}
      title="Votre session va bientôt expirer"
      description="Par sécurité, votre session se ferme après une période d'inactivité."
      icon={<Clock aria-hidden />}
      size="sm"
      locked={refreshing}
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => void logout()} disabled={refreshing}>
            <LogOut className="h-4 w-4" aria-hidden /> Se déconnecter
          </Button>
          <Button type="button" onClick={() => void extendSession()} loading={refreshing}>
            <RefreshCw className="h-4 w-4" aria-hidden /> Prolonger la session
          </Button>
        </>
      }
    >
      <p className="text-sm text-muted-foreground">
        Temps restant estimé :{" "}
        <span className="font-semibold tabular-nums text-foreground">
          {String(mins).padStart(2, "0")}:{String(secs).padStart(2, "0")}
        </span>
        . Cliquez sur « Prolonger la session » pour rester connecté.
      </p>
    </Modal>
  );
}
