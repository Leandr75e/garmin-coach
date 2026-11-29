# Garmin Coach — l'application téléphone (PWA)

Faite avec React + Vite. Les données viennent de Supabase (envoyées par le PC).

## Sur le PC (test)
```
npm --prefix web install
npm --prefix web run dev
```
Sans fichier `web/.env.local`, l'app tourne en **mode démo** avec `web/public/demo.json`
(copie locale de tes données, jamais envoyée sur GitHub).

## En ligne (Vercel)
Dossier racine : `web`. Variables d'environnement :
- `VITE_SUPABASE_URL` : l'adresse du projet Supabase
- `VITE_SUPABASE_KEY` : la clé « publishable » (publique par conception)

La sécurité vient des règles de la base (voir `securiser()` dans `envoyer_en_ligne.py`) :
seul ton compte peut lire et écrire tes données.

## Où est quoi
- `src/pages/` : les 5 écrans (Aujourd'hui, QCM, Séances, Progrès, Bilan) + la connexion
- `src/lib/conseils.ts` : les règles de conseils (même logique que `conseils.py`)
- `src/lib/data.ts` : lecture / écriture des données
- `public/sw.js` + `manifest.webmanifest` : ce qui rend l'app installable et utilisable hors ligne
