# Notifications push des administrateurs

À chaque nouvelle demande d'ajout, tous les administrateurs qui ont activé les notifications reçoivent un message sur leur téléphone,
même quand l'application est fermée.

```
Utilisateur envoie une demande
  → trigger SQL (notifications_push.sql) appelle la fonction serveur « notify-admins » avec un secret partagé
  → la fonction chiffre le message (Web Push, clés VAPID) et l'envoie à chaque appareil enregistré
  → le service worker du téléphone (sw.js) affiche la notification ; un clic ouvre la page Demandes
```

## Mise en place (une seule fois)
Il faut Node.js. Toutes les commandes se lancent dans le dossier du projet.

1. **Générer les clés VAPID** : `npx web-push generate-vapid-keys`
   - la clé **publique** va dans `JS/config.js` (`VAPID_PUBLIC_KEY`), elle peut être commitée ;
   - la clé **privée** ne doit JAMAIS aller dans Git ni dans un message : on la met dans Supabase à l'étape 3.
2. **Se connecter à Supabase** : `npx supabase login` puis `npx supabase link --project-ref yozuamzdotdtggsdqycq`
3. **Donner les secrets à la fonction** (remplacer les valeurs) :
   ```
   npx supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:votre@email.fr PUSH_WEBHOOK_SECRET=UNE_LONGUE_CHAINE_ALEATOIRE
   ```
   (pour `PUSH_WEBHOOK_SECRET` : `openssl rand -hex 32`, à garder pour l'étape 5)
4. **Déployer la fonction** : `npx supabase functions deploy notify-admins --no-verify-jwt`
5. **Base de données** : dans le SQL Editor, lancer `SQL/notifications_push.sql`, puis (en remplaçant par la MÊME chaîne qu'à l'étape 3) :
   ```sql
   select vault.create_secret('UNE_LONGUE_CHAINE_ALEATOIRE', 'push_webhook_secret');
   ```
   Si l'extension `pg_net` n'est pas active : *Database > Extensions > pg_net > Enable*.
6. **Mettre le site en ligne** (voir `MISE_A_JOUR.md`), puis, avec un compte administrateur sur le téléphone : page *Compte* (ou le tableau de bord)
   → carte *Notifications* → **Activer les notifications** → accepter la demande d'autorisation.

## Tester
Avec un autre compte (non admin), envoyer un signalement : la notification arrive en quelques secondes.

## Si rien n'arrive
| Symptôme | Cause probable |
|---|---|
| La carte « Notifications » dit « non configurées » | `VAPID_PUBLIC_KEY` vide dans `config.js` |
| iPhone : « ajoutez d'abord Refuge à l'écran d'accueil » | Apple n'autorise les notifications que pour une application ajoutée à l'écran d'accueil (iOS 16.4 minimum), puis ouverte depuis son icône |
| « Notifications bloquées » | autorisation refusée : réglages du navigateur > ce site > notifications |
| Android : arrivent en retard | économiseur de batterie : autoriser l'application à tourner en arrière-plan |
| Rien ne part | regarder *Edge Functions > notify-admins > Logs* ; côté base : `select * from net._http_response order by created desc limit 5;` (une réponse 403 = les deux secrets ne sont pas identiques) |

## Sécurité du dispositif
- Seuls les administrateurs peuvent enregistrer un appareil (`save_push_subscription` vérifie `sae.admins`).
- La table `push_subscriptions` est fermée : ni les visiteurs ni les utilisateurs connectés ne peuvent la lire.
- La fonction ne répond qu'avec le secret partagé ; la notification ne contient aucune donnée personnelle (juste « un refuge / un feu attend votre validation »).
- Si l'envoi échoue, la demande est **quand même** enregistrée : la notification est facultative.
