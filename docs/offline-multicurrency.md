# Carelis — offline-first et multi-devises

## État de la première livraison

- Application installable (manifest PWA) et shell web mis en cache par le service worker.
- Indicateur de connexion dans l'en-tête.
- Stockage local IndexedDB pour les instantanés de factures, règlements, devises et taux.
- File d'attente persistante des mutations hors ligne, synchronisée après reconnexion et authentification.
- Prévention de deux synchronisations simultanées.
- CRUD des factures et des taux de change utilisable en ligne et avec mise en attente hors ligne.
- Création, modification et suppression des règlements avec recalcul du statut de facture.
- Les autres modules existants doivent encore être raccordés à cette couche avant de pouvoir être qualifiés de complètement offline-first. Le service worker ne met pas en cache les réponses Supabase.

## Devises et conventions de taux

La devise de l'entreprise est la devise fonctionnelle (par défaut XAF au Cameroun). Un taux est stocké comme le nombre d'unités de devise fonctionnelle pour une unité de devise étrangère :

- base_currency = devise fonctionnelle de l'entreprise ;
- quote_currency = devise étrangère ;
- rate = montant en devise fonctionnelle pour 1 unité de quote_currency.

Exemple illustratif : 1 EUR = 655,957 XAF. La valeur effective doit être validée selon la date et la source retenues par l'entreprise.

La facture conserve sa devise, sa devise fonctionnelle, son taux et le montant original. Chaque règlement conserve séparément sa devise, son taux, son équivalent fonctionnel et le montant imputé dans la devise de facture.

Écart de change réalisé (convention Carelis, signe positif = gain) :
- Facture client : équivalent fonctionnel du règlement moins valeur historique imputée.
- Facture fournisseur : valeur historique imputée moins équivalent fonctionnel du règlement.

Le trigger serveur recalcule l'équivalent fonctionnel et l'écart de change, verrouille la facture pendant le contrôle et refuse les imputations cumulées supérieures au total de la facture.

## Tables ajoutées

- `currency_catalog` : référentiel de devises.
- `exchange_rates` : taux datés et typés par entreprise.
- `invoices` : factures client et fournisseur avec taux historique.
- `invoice_payments` : paiements multi-devises, imputations et écarts de change.

Les tables sont protégées par RLS et les politiques de rôles de l'entreprise. La fonction d'agrégation des règlements est SECURITY INVOKER et son exécution est réservée aux utilisateurs authentifiés.

## Synchronisation hors ligne

Les mutations en attente sont stockées dans IndexedDB sur l'appareil et appliquées dans l'ordre de création après reconnexion. Les erreurs restent en file pour permettre une reprise ; elles ne sont pas silencieusement supprimées. Les opérations restent propres au navigateur et à l'appareil tant qu'elles n'ont pas été synchronisées. Elles ne sont pas accessibles sur un autre appareil avant synchronisation.

## Prochaines étapes nécessaires

1. Étendre le cache local et la file de synchronisation à ventes, stocks, achats, dépenses, budgets, trésorerie, centres de coûts et KPI.
2. Ajouter une interface de résolution des conflits (édition simultanée, enregistrement supprimé côté serveur, droits révoqués).
3. Ajouter les pièces justificatives offline avec limites de taille et synchronisation Storage.
4. Ajouter les contrôles transactionnels serveur pour empêcher les règlements cumulés supérieurs au solde d'une facture.
5. Ajouter les rapports de gains/pertes de change par période et par devise.
6. Ajouter les règles d'arrondi par devise et les taux comptables/budgétaires validés.
