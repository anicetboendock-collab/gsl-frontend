## Description

<!-- Quoi, et surtout pourquoi. -->

## Checklist de sécurité (GEN-07)

Cette fonctionnalité a-t-elle été évaluée contre chacune de ces propriétés ?
Cocher uniquement ce qui a été réellement vérifié — une case non pertinente
pour cette PR peut être cochée avec une note "N/A : <raison>".

- [ ] **Confidentialité** — les données sensibles restent accessibles uniquement à qui de droit
- [ ] **Intégrité** — aucune donnée ne peut être altérée par un acteur non autorisé
- [ ] **Disponibilité** — pas de nouveau risque de déni de service (requête non bornée, boucle, etc.)
- [ ] **Non-répudiation** — les actions sensibles sont journalisées (`writeAuditLog`, GEN-08)
- [ ] **Vie privée** — pas de collecte/exposition de données personnelles au-delà du nécessaire
- [ ] **Sécurité fonctionnelle** — la logique métier ne peut pas être contournée (ex : validation dupliquée côté client uniquement)
- [ ] **Séparation des tâches** — aucun rôle ne cumule des permissions incompatibles sans justification
- [ ] **Moindre privilège** — la permission demandée est la plus restrictive possible (voir `src/modules/auth/permissions-matrix.ts`)

## Si cette PR ajoute une route API

- [ ] La route est documentée dans `src/modules/auth/permissions-matrix.ts` (GEN-06)
- [ ] La route est enregistrée dans le schéma OpenAPI (`src/lib/openapi.ts`) si elle fait partie de l'API publique documentée (API-01)
- [ ] Toute entrée utilisateur est validée par un schéma Zod (GEN-02)

## Tests

- [ ] `npm run typecheck` passe
- [ ] `npm run lint` passe
- [ ] Tests ajoutés/mis à jour si applicable
