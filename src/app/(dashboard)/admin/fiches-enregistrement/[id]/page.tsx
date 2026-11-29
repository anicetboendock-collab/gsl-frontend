"use client";

import { useParams } from "next/navigation";
import { AdminFicheDetailPage } from "@/components/registration/admin-fiches";

export default function AdminFicheEnregistrementDetailPage() {
  const { id } = useParams<{ id: string }>();
  return <AdminFicheDetailPage id={id} />;
}
