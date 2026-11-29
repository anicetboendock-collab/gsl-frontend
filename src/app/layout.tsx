import type { Metadata } from "next";
import { Lora, Public_Sans } from "next/font/google";
import { cookies, headers } from "next/headers";
import { AppProviders } from "@/components/providers/app-providers";
import { CookieBanner } from "@/components/cookies/cookie-banner";
import { COOKIE_CONSENT_NAME, isCookieConsentChoice } from "@/lib/cookie-consent";
import { OfflineProfileSwitcher } from "@/components/offline-mock/offline-profile-switcher";
import "./globals.css";

// next/font auto-heberge les fichiers de police au build (aucune requete
// runtime vers Google Fonts) - conforme a WEB-01 (auto-hebergement des
// ressources statiques).
// Texte courant et interface (navigation, boutons, sur-titres, libelles) : Public Sans ;
// titres : Lora (serif editoriale, police de titre commune aux sites du meme commanditaire),
// graisses 600 et 700 seulement, aucun italique charge.
const publicSans = Public_Sans({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const lora = Lora({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
  style: ["normal"],
  weight: ["600", "700"],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "http://localhost:3000"),
  title: {
    default: "Génération Contenu Local",
    template: "%s · Génération Contenu Local",
  },
  // Accroche de la page d'accueil (dossier des contenus v1.8, fiche B1) ; chaque page publique
  // fixe son propre titre et sa propre description a partir de son H1 et de son introduction.
  description:
    "Génération Contenu Local relie les besoins des grandes entreprises, la recherche des universités congolaises et l'énergie des jeunes entrepreneurs, pour que la RDC fabrique enfin ce qu'elle importe.",
  applicationName: "Génération Contenu Local",
  manifest: "/manifest.webmanifest",
  openGraph: {
    type: "website",
    locale: "fr_CD",
    siteName: "Génération Contenu Local",
  },
};

export const viewport = {
  themeColor: "#0050b8",
};

// Requis par la CSP a base de nonce (WEB-03, voir src/middleware.ts) : sans
// ce flag, le cache de route de Next.js peut figer un rendu (nonce inclus)
// qui ne correspond plus au nonce regenere par le middleware a la requete
// suivante, desynchronisant la CSP des balises <script> et bloquant
// silencieusement toute l'hydratation React.
export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Lire `headers()` ici est ce qui active le mecanisme de Next.js qui
  // applique automatiquement le nonce present dans l'en-tete de la requete
  // (pose par le middleware) a chaque <script> qu'il genere.
  await headers();
  // Bandeau cookies rendu par le serveur seulement si aucun choix n'est enregistre (pas de saut de mise en page).
  const cookieChoiceMade = isCookieConsentChoice((await cookies()).get(COOKIE_CONSENT_NAME)?.value);

  return (
    <html lang="fr" className={`${publicSans.variable} ${lora.variable}`}>
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">
        {/* En tete du document : premier element atteint au clavier, affiche en bas de l'ecran. */}
        <CookieBanner initiallyOpen={!cookieChoiceMade} />
        <AppProviders>
          {children}
          <OfflineProfileSwitcher />
        </AppProviders>
      </body>
    </html>
  );
}