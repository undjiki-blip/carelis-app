# Carelis — périmètre fonctionnel

Carelis est un SaaS de contrôle de gestion pour PME et grandes entreprises, multi-entreprises, multi-entités et multi-devises. Les données sont initialement alimentées par import Excel/CSV et saisies métier. L'agent IA est explicitement hors périmètre.

## Modules
1. Pilotage : dashboard et KPI.
2. Budgets : construction, versions, CAPEX/OPEX, validation.
3. Suivi budgétaire : budget initial/révisé, engagé, réalisé, écarts et commentaires.
4. Trésorerie : prévisions d'encaissements/décaissements et suivi des flux.
5. Comptabilité analytique : centres de coûts, coûts directs/indirects et allocations.
6. Rentabilité : marges, seuil de rentabilité et analyses par produit/client/projet.
7. Ventes : chiffre d'affaires, volumes, prix, remises et objectifs.
8. Stocks : valorisation, mouvements et rotation.
9. Projets : budgets, coûts réels, coût à terminaison et indicateurs de valeur acquise.
10. Reporting : rapports périodiques, commentaires et exports.
11. Imports : Excel/CSV, mapping, validation, journal des erreurs.
12. Dépenses et engagements : demandes, justificatifs, circuits d'approbation.
13. Risques et contrôle interne : cartographie, contrôles, anomalies et actions.
14. Référentiel : comptes, exercices et périodes.
15. Organisation : entreprises, filiales, établissements, départements et centres.
16. Utilisateurs : invitations, rôles et périmètres.
17. Paramètres : devise, calendrier, identité et préférences.

## Règles transversales
- Filtre temporel et périmètre organisationnel.
- Traçabilité des créations, modifications et validations.
- Import avec prévisualisation et validation explicite.
- Exports PDF/XLSX, pièces jointes et commentaires.
- RLS sur chaque table métier via company_id.
- Les montants sont stockés en numeric, jamais en float.
- Les exemples affichés dans le dashboard sont des données de démonstration et ne doivent pas être interprétés comme des résultats réels.
