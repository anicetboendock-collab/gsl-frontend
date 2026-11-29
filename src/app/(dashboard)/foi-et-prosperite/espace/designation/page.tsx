import type { Metadata } from "next";
import { DesignationForm } from "@/components/dcl/designation";

export const metadata: Metadata = { title: "Désigner mon responsable religieux · Foi et Prospérité" };

export default function DesignationPage() {
  return <DesignationForm />;
}
