# Mettre cette version en ligne (dans l'ordre)

Comptez environ 30 minutes. Ne sautez pas l'étape 1.

## 1. Sauvegarder
- Dans Git : créer une branche (`git checkout -b mise-a-jour`) avant de copier les fichiers.
- Dans Supabase : *Database > Backups* (ou exporter les tables) si vous avez des données à garder.

## 2. Copier les fichiers
Copier le contenu du dossier `SAE_3.01/` **par-dessus** le dépôt, puis `git add -A && git commit`.
Fichiers supprimés par cette version (à supprimer aussi chez vous si Git ne le fait pas) :
`JS/auth-global.js`, `JS/admin-auth.js`, `JS/declaration.js`.

## 3. Lancer les scripts SQL (Supabase > SQL Editor), dans cet ordre
| Ordre | Fichier | Rôle | Obligatoire |
|---|---|---|---|
| 1 | `SQL/supabase_setup.sql` | acceptation des demandes, photo du refuge, stats, liste des utilisateurs | oui |
| 2 | `SQL/securite_durcissement.sql` | protections côté base (voir `SECURITE.md`) | oui |
| 3 | `SQL/republier_anciennes_demandes.sql` | remet en attente les anciennes demandes acceptées pour les ré-accepter proprement | si vous avez des demandes déjà acceptées |
| 4 | `SQL/notifications_push.sql` | notifications des administrateurs | seulement si vous activez les notifications |

Tous peuvent être relancés sans risque. `SQL/securite_audit.sql` ne modifie rien : lancez-le après l'étape 2 et lisez
les résultats avec `SECURITE.md` (partie « Vérifier chez vous »).

## 4. Réglages dans le tableau de bord Supabase (à la main)
Voir `SECURITE.md`, partie « Réglages Supabase ».

## 5. Mettre en ligne
Pousser la branche sur GitHub : Cloudflare Pages redéploie tout seul. Le fichier `_headers` est pris en compte automatiquement.

## 6. Vérifier (5 minutes)
1. Ouvrir le site, **F12 > Console** : aucune ligne rouge « Content Security Policy ». Si la carte reste vide, la console
   nomme le domaine à ajouter dans `_headers` (ligne `connect-src` ou `img-src`).
2. Envoyer un refuge avec photo depuis un compte normal, l'accepter depuis un compte admin (page Demandes),
   puis cliquer sur ce refuge sur la carte : **la photo doit apparaître**.
3. Page Stats : les graphiques s'affichent. Page Utilisateurs : la liste s'affiche.

## 7. À faire à CHAQUE mise en ligne suivante
Changer `VERSION` en haut de `sw.js` (`refuge-v1` → `refuge-v2`…). Sans cela, les téléphones qui ont installé l'application
gardent l'ancienne version en mémoire.

## Pour aller plus loin
- Notifications des administrateurs : `docs/NOTIFICATIONS.md`
- Application Android (APK) et iPhone : `docs/APPLICATION_MOBILE.md`
- Bibliothèques et leur mise à jour : `docs/DEPENDANCES.md`
