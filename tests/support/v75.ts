/**
 * Comptes de demonstration du dossier v7.5 (backend/core/demo/v75_seed.py) : equipe d'ecoute et cellules du RUP
 * (double authentification, secrets TOTP connus), Particulier, Parrain, acheteur public.
 */
export const V75_ACCOUNTS = {
  ecoute: { email: "ecoute.equipe@gcl.demo.cd", secret: "GCLDEMOECOUTESOUTIENAAAAAAAAAAAA", home: "/espace-ecoute" },
  ethique: { email: "cellule.ethique@gcl.demo.cd", secret: "GCLDEMOCELLULEETHIQUEAAAAAAAAAAA", home: "/cellule-ethique" },
  anticorruption: { email: "cellule.anticorruption@gcl.demo.cd", secret: "GCLDEMOCELLULEANTICORRUPTIONAAAA", home: "/cellule-anticorruption" },
  particulier: { email: "particulier@gcl.demo.cd", home: "/particulier" },
  parrain: { email: "parrain@gcl.demo.cd", home: "/parrain" },
  acheteurPublic: { email: "acheteur.public@gcl.demo.cd", home: "/institution" },
} as const;

export const DEMO_STUDENT_EMAIL = "grace.kalala@etu.unikin.ac.cd";
