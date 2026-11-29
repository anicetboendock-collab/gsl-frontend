import type { Metadata } from "next";
import { SettingsPage } from "@/components/ownership-registry/internal";

export const metadata: Metadata = { title: "Seuils et paramètres" };

export default function Page() {
  return <SettingsPage />;
}
