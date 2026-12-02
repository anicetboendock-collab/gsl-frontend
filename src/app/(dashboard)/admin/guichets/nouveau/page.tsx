"use client";

import { GuichetsAdminList } from "@/components/admin-programme/guichets-list";

/** Ancienne URL du formulaire : elle reste valide et ouvre la modale de création au-dessus de la liste. */
export default function NouveauGuichetPage() {
  return <GuichetsAdminList autoOpenCreate />;
}
