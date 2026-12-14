# Application mobile (Android et iPhone)

Refuge est une **PWA** (Progressive Web App) : le même site, installable comme une application, avec son icône, en plein écran,
et qui s'ouvre même sans réseau pour les pages déjà visitées. Rien ne change entre téléphone et ordinateur : c'est le même code,
la mise en page s'adapte à la taille de l'écran (`CSS/responsive.css`).

## Ce que voient les utilisateurs
- **Android** : sur l'accueil et la page Compte, une carte « Application mobile » avec **Installer l'application** (installation directe)
  et, si l'APK est configuré, **Télécharger l'APK (Android)**.
- **iPhone / iPad** : un mode d'emploi « Ajouter à l'écran d'accueil » (Partager → *Sur l'écran d'accueil*). Apple ne permet pas de bouton automatique.
- **Ordinateur** : rien n'est affiché. Application déjà installée : rien non plus.

## Générer l'APK Android (je n'ai pas pu le faire : il faut les outils Android)
La méthode la plus simple, sans rien installer :
1. Aller sur **https://www.pwabuilder.com**, saisir `https://refuge-7vi.pages.dev`, *Start*. Les voyants « Manifest » et « Service Worker » doivent être verts.
2. *Package for stores* → **Android** → choisir « Other Android » (APK) → *Generate*. Télécharger le zip.
3. Le zip contient l'APK **et une clé de signature + un mot de passe** : **gardez-les précieusement et ne les mettez JAMAIS sur GitHub**
   (sans eux, impossible de publier une mise à jour de l'application).
4. Le zip contient aussi un fichier `assetlinks.json`. Le placer dans le dépôt à `.well-known/assetlinks.json` (c'est ce qui permet à
   l'APK de s'ouvrir en plein écran, sans barre d'adresse). Modèle :
   ```json
   [{ "relation": ["delegate_permission/common.handle_all_urls"],
      "target": { "namespace": "android_app", "package_name": "LE_NOM_DU_PAQUET",
                  "sha256_cert_fingerprints": ["L_EMPREINTE_SHA256_FOURNIE_PAR_PWABUILDER"] } }]
   ```
5. Héberger l'APK : le plus simple est une **Release GitHub** (onglet *Releases* → *Draft a new release* → joindre `Refuge.apk`),
   ou le placer dans le dépôt (`Downloads/Refuge.apk`).
6. Dans `JS/config.js`, renseigner `APK_URL` avec le lien (`'/Downloads/Refuge.apk'` ou l'adresse de la release), puis remettre le site en ligne :
   le bouton **Télécharger l'APK** apparaît sur Android.
7. Pour installer l'APK, l'utilisateur doit autoriser « l'installation d'applications de sources inconnues » pour son navigateur.
   Pour une diffusion large, la voie normale est le Play Store (compte développeur payant).

Tant que `APK_URL` est vide, Android propose uniquement l'installation directe, qui donne la même application sans fichier à télécharger.

## Mettre à jour l'application
Les pages se mettent à jour toutes seules (réseau d'abord). Pour forcer le renouvellement des fichiers en cache après une mise en ligne,
changer `VERSION` dans `sw.js`. L'APK (qui ouvre le site) n'a pas besoin d'être refait.

## Icônes
Générées depuis `IMG/logo.png` dans `IMG/icons/` (192, 512, « maskable » pour Android, 180 pour iPhone). Pour changer de logo,
remplacer `logo.png` puis refaire les 4 icônes (fond `#14201B`, logo centré).
