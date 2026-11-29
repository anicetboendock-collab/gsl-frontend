"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errorMessage } from "@/lib/api-client";
import { formatDate } from "@/lib/ecoute";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Label } from "@/components/ui/form-fields";
import { Spinner } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";

interface Authorization {
  id: string;
  childName: string;
  childAgeSchool: string;
  childRelationship: string;
  signedAt: string;
  status: "SUBMITTED" | "VALIDATED" | "CORRECTION";
  decisionNote: string;
}
const STATUS: Record<string, string> = { SUBMITTED: "En vérification", VALIDATED: "Validée", CORRECTION: "À corriger" };

/** « Mon enfant » : autorisation écrite de participation au Guichet Adolescent « Imagine Ton Congo 2035 ». */
export default function ParticulierEnfantPage() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ childName: "", childAgeSchool: "", childRelationship: "", authorize: false });
  const query = useQuery({ queryKey: ["particulier-enfant"], queryFn: async () => (await apiClient.get<Authorization[]>("/particulier/enfant")).data ?? [] });
  const submit = useMutation({
    mutationFn: () => apiClient.post("/particulier/enfant", form),
    onSuccess: () => {
      setForm({ childName: "", childAgeSchool: "", childRelationship: "", authorize: false });
      push({ title: "Autorisation transmise", variant: "success" });
      void queryClient.invalidateQueries({ queryKey: ["particulier-enfant"] });
    },
    onError: (error) => push({ title: "Envoi impossible", description: errorMessage(error), variant: "error" }),
  });
  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-2xl font-bold">Mon enfant : Guichet Adolescent</h1>
        <p className="text-sm text-muted-foreground">
          Aucun compte au nom d&apos;un mineur : le Guichet Adolescent « Imagine Ton Congo 2035 » passe par votre compte, et vous signez
          l&apos;autorisation écrite ; l&apos;enfant n&apos;a pas d&apos;identifiant propre.
        </p>
      </header>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Autoriser la participation de mon enfant</CardTitle>
        </CardHeader>
        <CardContent>
          <form
            className="grid gap-4 sm:grid-cols-3"
            onSubmit={(e) => {
              e.preventDefault();
              submit.mutate();
            }}
          >
            <div>
              <Label htmlFor="child-name">Nom et prénom de l&apos;enfant</Label>
              <Input id="child-name" required value={form.childName} onChange={(e) => setForm({ ...form, childName: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="child-age">Âge et établissement scolaire</Label>
              <Input id="child-age" required value={form.childAgeSchool} onChange={(e) => setForm({ ...form, childAgeSchool: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="child-relationship">Lien de parenté</Label>
              <Input id="child-relationship" required value={form.childRelationship} onChange={(e) => setForm({ ...form, childRelationship: e.target.value })} />
            </div>
            <label className="flex items-start gap-2 text-sm sm:col-span-3">
              <input type="checkbox" className="mt-1 accent-primary" checked={form.authorize} onChange={(e) => setForm({ ...form, authorize: e.target.checked })} />
              J&apos;autorise par écrit la participation de mon enfant au Guichet Adolescent « Imagine Ton Congo 2035 » (signature en ligne horodatée).
            </label>
            <div>
              <Button type="submit" loading={submit.isPending} disabled={!form.authorize}>
                Signer et transmettre
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
      {!query.data ? (
        <Spinner />
      ) : (
        query.data.map((a) => (
          <Card key={a.id}>
            <CardContent className="pt-6 text-sm">
              {a.childName} · {a.childAgeSchool} · {a.childRelationship} · signée le {formatDate(a.signedAt)}{" "}
              <Badge tone={a.status === "VALIDATED" ? "success" : a.status === "CORRECTION" ? "warning" : "muted"}>{STATUS[a.status]}</Badge>
              {a.decisionNote && <p className="mt-1 text-muted-foreground">{a.decisionNote}</p>}
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}
