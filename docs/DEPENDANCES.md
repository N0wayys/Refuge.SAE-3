# Bibliothèques hébergées dans le projet (`JS/vendor/`, `CSS/vendor/`)

Elles sont copiées dans le dépôt (et non chargées depuis un site tiers) : plus rapide, fonctionne hors connexion,
et surtout **aucun site extérieur ne peut modifier le code qui tourne sur Refuge**. Elles sont figées à une version précise.

| Fichier | Bibliothèque | Version | Licence |
|---|---|---|---|
| `JS/vendor/supabase.js` | @supabase/supabase-js (construit avec esbuild) | 2.120.0 | MIT |
| `JS/vendor/leaflet.js`, `CSS/vendor/leaflet.css`, `CSS/vendor/images/` | Leaflet | 1.9.4 | BSD-2 |
| `JS/vendor/maplibre-gl.js`, `CSS/vendor/maplibre-gl.css` | MapLibre GL JS | 5.24.0 | BSD-3 |
| `JS/vendor/leaflet-maplibre-gl.js` | @maplibre/maplibre-gl-leaflet | 0.1.3 | ISC |
| `JS/vendor/chart.umd.js` | Chart.js | 4.4.1 | MIT |

Les textes de licence sont dans `JS/vendor/licences/`.

## Mettre à jour une bibliothèque
```
npm pack leaflet@1.9.4          # télécharge l'archive officielle depuis npm
tar xzf leaflet-1.9.4.tgz        # le fichier utile est dans package/dist/
```
Copier le fichier à la place de l'ancien, vérifier la carte, puis mettre ce tableau à jour.
Pour Supabase (un seul fichier à fabriquer) :
```
mkdir bundle && cd bundle && npm init -y && npm i @supabase/supabase-js esbuild
echo "export { createClient } from '@supabase/supabase-js';" > entree.js
npx esbuild entree.js --bundle --format=esm --minify --platform=browser --target=es2020 --legal-comments=none --outfile=supabase.js
```
Penser à vérifier ensuite que `_headers` (CSP) n'a pas besoin d'un nouveau domaine, puis à changer `VERSION` dans `sw.js`.

Restent chargés depuis l'extérieur (feuilles de style seulement, autorisées par la CSP) : polices Google Fonts et icônes Font Awesome (cdnjs).
