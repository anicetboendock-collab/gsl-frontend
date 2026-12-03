"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, XCircle, Loader2 } from "lucide-react";
import { apiClient, ApiClientError } from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { COURRIEL_BRANCHE, LienContact } from "@/components/public/service-notices";

export default function VerifyEmailPage() {
  const { token } = useParams<{ token: string }>();
  const [status, setStatus] = useState<"loading" | "success" | "error">("loading");
  const [message, setMessage] = useState("");

  useEffect(() => {
    apiClient
      .post("/auth/verify-email", { token })
      .then(() => setStatus("success"))
      .catch((error) => {
        setStatus("error");
        setMessage(error instanceof ApiClientError ? error.message : "Lien invalide.");
      });
  }, [token]);

  return (
    <div className="text-center">
      {status === "loading" && <Loader2 className="mx-auto h-12 w-12 animate-spin text-primary" />}
      {status === "success" && (
        <>
          <CheckCircle2 className="mx-auto h-12 w-12 text-success" />
          <h1 className="mt-4 font-display text-2xl font-bold text-foreground">Email vérifié</h1>
          <p className="mt-2 text-sm text-muted-foreground">Votre adresse e-mail est confirmée. Connectez-vous pour continuer.</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Étudiant ou chercheur : après la connexion, vous poursuivrez votre dossier de vérification (téléphone, application
            d&apos;authentification, identité, pièces et vidéo). Votre compte ne sera actif qu&apos;après sa validation.
          </p>
          <Link href="/connexion">
            <Button className="mt-8 w-full justify-center">Se connecter</Button>
          </Link>
        </>
      )}
      {status === "error" && (
        <>
          <XCircle className="mx-auto h-12 w-12 text-danger" />
          <h1 className="mt-4 font-display text-2xl font-bold text-foreground">Lien invalide</h1>
          <p className="mt-2 text-sm text-muted-foreground">{message}</p>
          {!COURRIEL_BRANCHE && (
            <p className="mt-2 text-sm text-muted-foreground">
              L&apos;envoi de courriels n&apos;est pas encore actif : un nouveau lien ne peut pas vous parvenir.{" "}
              <LienContact />.
            </p>
          )}
        </>
      )}
    </div>
  );
}
