# Carelis

Application web de contrôle de gestion. L'agent IA est exclu de cette version.

## Stack technique

- React 18 + TypeScript
- Vite
- Supabase (authentification, base de données et persistance)
- Recharts pour les visualisations

## Développement local

1. Installer Node.js (version LTS recommandée).
2. Installer les dépendances :

```bash
npm install
```

3. Copier `.env.example` vers `.env.local`.
4. Renseigner la clé publique Supabase dans `.env.local`.
5. Démarrer le serveur :

```bash
npm run dev
```

Pour vérifier la compilation de production :

```bash
npm run build
```

## Déploiement sur un nouveau compte Vercel

Importer le dépôt GitHub `undjiki-blip/carelis` dans le nouveau compte Vercel.

Paramètres de build :

- Framework Preset : **Vite**
- Build Command : `npm run build`
- Output Directory : `dist`
- Install Command : `npm install`

Ajouter les variables suivantes dans **Vercel → Project → Settings → Environment Variables** :

| Variable | Valeur |
|---|---|
| `VITE_SUPABASE_URL` | `https://bsstzgpugqsxcojhwala.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | Clé **Publishable** du projet Supabase (ou ancienne clé **anon** si le projet utilise le format legacy) |

Appliquer les variables aux environnements Production, Preview et Development selon les besoins, puis lancer un nouveau déploiement.

La clé publique se trouve dans Supabase → **Project Settings → API Keys**.

## Sécurité

- La clé Publishable/anon est destinée à être utilisée dans le navigateur. Elle n'est pas un secret.
- Ne jamais mettre une clé `service_role` ou une clé secrète Supabase dans une variable `VITE_*` : Vite expose ces valeurs au navigateur.
- Ne jamais committer `.env.local`, `.env.production` ou un fichier contenant une clé secrète.
- La protection des données repose notamment sur les politiques RLS Supabase : elles doivent rester activées et correctement configurées.

## Base de données

Le projet Supabase actuellement configuré est :

- Project ID : `bsstzgpugqsxcojhwala`
- URL : `https://bsstzgpugqsxcojhwala.supabase.co`

Le déploiement Vercel ne crée pas et ne migre pas automatiquement la base Supabase. Conserver le projet Supabase existant permet de retrouver les données déjà enregistrées. Si un nouveau projet Supabase est créé, il faudra y appliquer les migrations du dépôt et configurer les politiques, fonctions et paramètres d'authentification avant de basculer l'URL et la clé.

## Scripts disponibles

- `npm run dev` : serveur de développement
- `npm run build` : vérification TypeScript et build de production
- `npm run preview` : prévisualisation du build
