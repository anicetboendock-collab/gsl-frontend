import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { EcouteBar } from "@/components/layout/ecoute-bar";
import { SkipLink, MAIN_ID } from "@/components/layout/skip-link";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <SkipLink />
      <EcouteBar />
      <Navbar />
      <main id={MAIN_ID} tabIndex={-1} className="gcl-sections flex-1 outline-none">{children}</main>
      <Footer />
    </div>
  );
}
