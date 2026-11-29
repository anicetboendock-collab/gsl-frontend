import type { Metadata } from "next";
import { InternalDashboard } from "@/components/ownership-registry/internal";

export const metadata: Metadata = { title: "Registre GCL de la propriété réelle" };

export default function RegistrePage() {
  return <InternalDashboard />;
}
