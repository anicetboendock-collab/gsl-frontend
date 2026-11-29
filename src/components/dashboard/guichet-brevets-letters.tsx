"use client";

import Link from "next/link";
import { ProgrammeDocumentsPage } from "@/components/dashboard/programme-documents";

/**
 * Lettres d'accompagnement du Pack Bienvenue (GCL-GBC-2026-03) : demande du 23 novembre 2026, rubrique des tableaux de
 * bord des donneurs d'ordre et des institutions, qui signent ou relaient ces lettres. Fichier servi par la bibliothèque
 * protégée ; les packs eux-mêmes sont publics, sur la page du guichet.
 */
export function GuichetBrevetsLettersPage({ audience }: { audience: "donneur-ordre" | "institution" }) {
  return (
    <ProgrammeDocumentsPage
      title="Guichet Brevets : lettres d'accompagnement"
      endpoint="/guichet-brevets/lettres"
      intro={
        <>
          {audience === "donneur-ordre" ? (
            <p>
              Lettre 1 et lettre 1 bis : invitez vos fournisseurs étrangers à produire au Congo par le Guichet Brevets Clé en
              Main. Le message type (en anglais) s&apos;adapte et s&apos;envoie sur votre papier ou par courriel, avec la version
              courte du Pack Bienvenue.
            </p>
          ) : (
            <p>
              Modèles de lettres pour relayer le Pack Bienvenue du Guichet Brevets Clé en Main auprès des ambassades, des
              chambres de commerce, des agences de promotion des investissements et des partenaires de coopération.
            </p>
          )}
          <p className="mt-2">
            Les mentions entre crochets sont à compléter. Les Packs Bienvenue (français, anglais, arabe, chinois) se
            téléchargent sur la page{" "}
            <Link href="/guichet-brevets" className="font-semibold text-primary underline-offset-2 hover:underline">
              Guichet Brevets Clé en Main
            </Link>
            .
          </p>
        </>
      }
    />
  );
}
