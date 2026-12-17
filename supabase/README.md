# Mise en route Supabase

1. Créez un projet Supabase.
2. Exécutez `migrations/0001_carelis_schema.sql` dans SQL Editor.
3. Ajoutez `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` aux variables d'environnement.
4. Configurez les URL de redirection Auth de vos environnements.

À l'inscription, le profil est créé par trigger. Appelez ensuite la RPC authentifiée `create_company_workspace(company_name, fiscal_year)` pour créer atomiquement l'entreprise, son propriétaire, l'entité initiale et le premier exercice. Ne jamais exposer la clé service_role dans le navigateur.

La politique RLS actuelle isole les lignes par entreprise. Avant production, affiner les permissions par module et vérifier les politiques de Storage, invitations et suppression logique.
