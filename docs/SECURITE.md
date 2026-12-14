# Sécurité du site Refuge

## Ce qu'il faut savoir d'abord
- **Aucun outil ne peut « bloquer les IA »** en particulier : une IA qui attaque un site utilise les mêmes failles qu'une
  personne (injection SQL, XSS, accès non protégés). La défense, c'est de **ne laisser aucune de ces failles ouverte**.
- Le code JavaScript est lu par le navigateur : **tout le monde peut le lire**. La sécurité ne repose donc pas sur un secret
  caché dans le code, mais sur des règles **côté serveur** (Supabase) que personne ne peut contourner depuis le navigateur.
- La clé `sb_publishable_…` visible dans `JS/config.js` est **faite pour être publique** : c'est comme l'adresse de la base.
  Elle ne donne que les droits que les règles RLS autorisent. La clé dangereuse s'appelle `service_role` / `sb_secret_…` :
  elle n'est **nulle part** dans le dépôt (vérifié dans les 101 commits) et ne doit jamais y entrer.

## Résultat de l'audit du dépôt
| Point vérifié | Constat | Action |
|---|---|---|
| Clés secrètes, mots de passe, `.env` dans les fichiers et l'historique git | aucun | `.gitignore` ajouté (clés d'APK, `.env`) |
| Injection SQL | aucune requête n'est construite en collant du texte : tout passe par des appels paramétrés (`.eq()`, `.insert()`, `.rpc()`) et des fonctions SQL à paramètres | rien à corriger |
| XSS (du code injecté dans une page) | l'avatar était écrit avec `innerHTML` à partir d'une donnée modifiable par l'utilisateur ; les fenêtres de la carte affichaient des textes non neutralisés | corrigé : l'avatar est créé en DOM et n'accepte que NOTRE stockage ; tout texte venant de la base passe par `echapperHTML()` |
| Envoi de photos | aucun contrôle de type ni de taille ; extension choisie par l'utilisateur ; tout dans un bucket public | contrôle dans le navigateur **et** limites imposées par Supabase (`securite_durcissement.sql`) ; l'extension vient du vrai type |
| Session « maison » dans `localStorage` (`refugeSession`) | stockait l'email pour rien et se falsifie en 1 clic | supprimée : on utilise la vraie session Supabase |
| Mot de passe | aucune longueur minimale | 8 caractères minimum (site) |
| Bibliothèques chargées depuis des sites tiers (esm.sh, unpkg, jsdelivr) | si l'un d'eux était piraté, du code étranger tournerait sur notre site | toutes hébergées dans `JS/vendor/` (versions figées) |
| 5 clients Supabase différents, la clé copiée dans 5 fichiers | source d'erreurs | un seul module `supabase-client.js` + `config.js` |
| En-têtes de sécurité | aucun | `_headers` (voir ci-dessous) |
| Un utilisateur peut-il s'auto-valider, usurper un autre compte, antidater, spammer ? | dépend des règles RLS, **que je ne peux pas voir** | triggers de garde (`securite_durcissement.sql`) + script d'audit à lancer |
| Accès réservé aux administrateurs | la vérification dans le navigateur n'est qu'un confort | les fonctions SQL sensibles vérifient elles-mêmes `sae.admins` |

## Les couches de protection
1. **Navigateur (`_headers`, envoyé par Cloudflare)** :
   - `Content-Security-Policy` : seuls nos propres scripts s'exécutent. Même si quelqu'un réussissait à injecter du HTML, son
     script serait bloqué. Les domaines autorisés pour les données sont listés (Supabase, adresses, fond de carte).
   - `Strict-Transport-Security` : le navigateur n'ouvre le site qu'en HTTPS (chiffrement des échanges).
   - `X-Frame-Options` / `frame-ancestors` : le site ne peut pas être affiché dans un cadre piégé (clickjacking).
   - `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` : réglages de prudence.
2. **Code** : texte neutralisé avant affichage, adresses de photos limitées à notre stockage, photos vérifiées, un seul client.
3. **Base de données (le plus important)** : RLS Supabase, droits d'écriture retirés des tables que le site ne modifie jamais,
   fonctions `security definer` avec `search_path` fixé et vérification de l'administrateur, triggers de garde sur les demandes.
4. **Chiffrement** : échanges en HTTPS (TLS) ; mots de passe hachés (bcrypt) par Supabase Auth, jamais lisibles ; données chiffrées
   au repos par Supabase. Les photos du bucket sont publiques par choix (elles s'affichent sur la carte).

## Vérifier chez vous (je ne vois pas votre Supabase)
Lancer `SQL/securite_audit.sql` (lecture seule) et regarder :
- requête 1 : `rls_active` doit valoir `true` partout ;
- requête 2 : aucune règle `INSERT/UPDATE/DELETE` ouverte à tous sur `admins`, `shelters`, `fires`, `municipalities` ;
- requête 4 : un visiteur ne doit pouvoir appeler que `get_shelters`, `get_fires`, `get_approved_submissions`, `get_shelter_photos` ;
- requête 5 : aucune ligne ;
- requête 6 : après durcissement, `5242880` et 3 types d'images ;
- requête 7 : un utilisateur ne doit pas pouvoir écraser ou supprimer les fichiers d'un autre ;
- requête 8 : seuls vos comptes sont administrateurs (**pas le compte de test du README**).

## Réglages Supabase à faire à la main (*Authentication*)
- Longueur minimale du mot de passe : **8** ou plus.
- Activer la **confirmation par email** (sinon n'importe qui peut créer un compte avec l'adresse de quelqu'un d'autre).
- Activer « Leaked password protection » si votre offre le permet.
- Activer la double authentification (TOTP) pour les comptes administrateurs.
- Ajouter un captcha (Cloudflare Turnstile) sur l'inscription si des faux comptes apparaissent.

## Limites honnêtes
- Les dossiers `SQL/`, `supabase/` et `docs/` sont lisibles publiquement avec le reste du dépôt. Ils ne contiennent **aucun secret** :
  la sécurité ne dépend pas du secret du code.
- Le compte de test du README (`user@gmail.com` / `useruser`) est public : ne jamais le mettre dans `sae.admins`.
- Les cartes (fond lfmaps) et les services d'adresses (Photon, adresse.data.gouv.fr, Nominatim) sont des services tiers : ils voient l'adresse IP
  de la personne et ce qu'elle cherche. À mentionner dans votre partie RGPD.
- Je n'ai pas pu tester contre votre vraie base : les protections SQL ont été vérifiées sur une copie fidèle (PostgreSQL + PostGIS).

## Entretenir la CSP
Si une nouvelle fonctionnalité appelle un nouveau site, la console affiche « Refused to … Content Security Policy ». Ajouter le
domaine dans la bonne directive de `_headers` : `connect-src` (données), `img-src` (images), `style-src` / `font-src` (styles et polices).
