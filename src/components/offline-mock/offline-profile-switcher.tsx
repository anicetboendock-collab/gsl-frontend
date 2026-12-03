"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Users, WifiOff, ChevronDown, Check, ShieldAlert } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import { useInvalidateSession, useSession } from "@/hooks/use-session";
import { MOCK_PROFILES, type MockProfileEntry } from "@/lib/offline-mock/profiles";

export function OfflineProfileSwitcher() {
  const router = useRouter();
  const invalidateSession = useInvalidateSession();
  const { user } = useSession();
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState(false);

  // Verifie si on est en mode hors-ligne
  const { data: health } = useQuery({
    queryKey: ["health-probe"],
    queryFn: async () => {
      try {
        const res = await apiClient.get<{ mode?: string; status?: string }>("/health");
        return res as unknown as { mode?: string; status?: string };
      } catch {
        return { mode: "offline_mock" };
      }
    },
    staleTime: 5_000,
  });

  const isOffline = health?.mode === "offline_mock";

  // Ne s'affiche QUE si le backend n'est pas lance (mode hors-ligne actif)
  if (!isOffline) {
    return null;
  }

  const currentRole = user?.roles[0]?.role;
  const currentProfile =
    MOCK_PROFILES.find((p) => p.id === user?.id) ?? MOCK_PROFILES.find((p) => p.role === currentRole) ?? MOCK_PROFILES[0]!;

  async function handleSelectProfile(profile: MockProfileEntry) {
    setSwitching(true);
    try {
      // Identifiant du profil : plusieurs comptes de demonstration partagent le meme role.
      await apiClient.post("/auth/switch-profile", { id: profile.id });
      invalidateSession();
      setOpen(false);
      // Redirige vers le dashboard du profil selectionne
      router.push(profile.dashboardPath);
      router.refresh();
    } finally {
      setSwitching(false);
    }
  }

  // Grouper par categorie
  const categories = Array.from(new Set(MOCK_PROFILES.map((p) => p.category)));

  return (
    <div className="fixed bottom-4 right-4 z-[9999] [body:has([aria-modal=true])_&]:hidden">
      <div className="relative">
        <button
          onClick={() => setOpen((prev) => !prev)}
          className="flex items-center gap-2 rounded-full border border-amber-400 bg-amber-500/95 px-4 py-2.5 text-xs font-semibold text-white shadow-xl backdrop-blur-md transition-all hover:bg-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:ring-offset-2"
          title="Le backend Django est hors-ligne : cliquez pour tester n'importe quel profil avec données fictives"
        >
          <WifiOff className="h-4 w-4 animate-pulse text-amber-100" />
          <span className="hidden sm:inline">Backend hors-ligne :</span>
          <span className="font-bold underline decoration-white/50">
            {currentProfile.label}
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`}
          />
        </button>

        {open && (
          <>
            <div
              className="fixed inset-0 z-40 bg-black/20"
              onClick={() => setOpen(false)}
            />
            <div className="absolute bottom-12 right-0 z-50 flex max-h-[80vh] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-border bg-surface p-0 shadow-2xl">
              <div className="border-b border-border bg-amber-50/70 p-3.5">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                  <ShieldAlert className="h-4 w-4 text-amber-600" />
                  Mode Hors-Ligne (Backend non lancé)
                </div>
                <p className="mt-1 text-[11px] text-amber-700">
                  Sélectionnez un profil pour ouvrir son tableau de bord avec
                  des données fictives fidèles au backend GCL.
                </p>
              </div>

              <div className="flex-1 overflow-y-auto p-2">
                {categories.map((category) => (
                  <div key={category} className="mb-3">
                    <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      {category}
                    </div>
                    <div className="space-y-1">
                      {MOCK_PROFILES.filter((p) => p.category === category).map(
                        (profile) => {
                          const isSelected = profile.id === currentProfile.id;
                          return (
                            <button
                              key={profile.id}
                              disabled={switching}
                              onClick={() => handleSelectProfile(profile)}
                              className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition-colors ${
                                isSelected
                                  ? "bg-primary-50 font-semibold text-primary-700"
                                  : "text-foreground hover:bg-surface-muted"
                              }`}
                            >
                              <div className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center">
                                {isSelected ? (
                                  <Check className="h-4 w-4 text-primary" />
                                ) : (
                                  <Users className="h-3.5 w-3.5 text-muted-foreground/60" />
                                )}
                              </div>
                              <div className="flex-1">
                                <div className="flex items-center justify-between">
                                  <span className="font-medium text-foreground">
                                    {profile.label}
                                  </span>
                                  <span className="text-[10px] text-muted-foreground">
                                    {profile.role}
                                  </span>
                                </div>
                                <div className="text-[11px] text-muted-foreground">
                                  {profile.fullName}
                                </div>
                              </div>
                            </button>
                          );
                        },
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
