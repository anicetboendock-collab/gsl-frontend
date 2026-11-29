import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { EcouteBar } from "@/components/layout/ecoute-bar";

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <EcouteBar />
      <Navbar />
      <main className="gcl-sections flex-1">{children}</main>
      <Footer />
    </div>
  );
}
