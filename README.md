# Rendu Intermédiaire — Projet REFUGE (SAE S3)
**IUT d'Amiens — BUT Informatique (2ᵉ année)**  
**Équipe :** Pierre Jacquet, Noé Mainnemare, Nouredine Ribeiro, Dorian Sabatier, Martin Vandamme  

---

## 1. Accès au projet et environnement de test
* **Application en ligne :** https://refuge-7vi.pages.dev/
* **Dépôt GitHub :** https://github.com/N0wayys/SAE_3.01
* **Identifiants de test :**
  * *Compte Citoyen enregistré :* `user@gmail.com` / `useruser`

---

## 2. Architecture technique et organisation
* **Front-end :** HTML5 / CSS3 / JavaScript (interface responsive ordinateur & mobile)
* **Cartographie :** Leaflet / MapLibre
* **Back-end & Base de données :** PostgreSQL / PostGIS via Supabase (Authentification & politiques RLS)
* **Hébergement & Déploiement :** Cloudflare Pages (déploiement continu depuis la branche `main`)
* **Gestion de version (Git) :** Travail collaboratif organisé par branches (`main`, `dev`, branches par fonctionnalité) avec revue des commits par membre de l'équipe.

---

## 3. État d'avancement des fonctionnalités

| Module / Fonctionnalité | Statut | Détails de l'implémentation actuelle |
| :--- | :---: | :--- |
| **Structure générale & Navigation** | ✅ Terminé | Pages Accueil, Map, Signalisation, Compte et interface responsive. |
| **Carte interactive** | 🔄 En cours | Affichage de la carte, marqueurs des centres, géolocalisation utilisateur. |
| **Fiches centres d'hébergement** | 🔄 En cours | Affichage des infos clés (capacité, places dispo, état, PMR, animaux, horodatage). |
| **Recherche (« Trouver un hébergement »)** | ⏳ À venir | Filtrage par commune/adresse/GPS et exclusion automatique des centres fermés. |
| **Gestion des incidents & Alertes** | 🔄 En cours | Page de signalisation, distinction des niveaux d'alerte et affichage des zones. |
| **Espace Administration & Sécurité** | 🔄 En cours | Interface `Admin.html`, authentification, gestion des rôles et CRUD des centres. |
| **Jeu de données initial** | ⏳ À venir | Génération et intégration des 50 centres fictifs répartis sur 20 communes. |

*(Légende : ✅ Terminé — 🔄 En cours — ⏳ À venir)*

---

## 4. Aperçu visuel de l'application
**1. Vue de la carte interactive** avec les marqueurs de centres / zones d'incident.
<img width="1917" height="867" alt="image" src="https://github.com/user-attachments/assets/265eae2d-7d4b-4121-b228-21bbdd2ff696" />

**2. Détail du formulaire de signalement**
<img width="762" height="733" alt="image" src="https://github.com/user-attachments/assets/7faf1a9c-91f0-493b-9af3-2ca5679b45e3" />

**3. Interface d'administration**
<img width="1917" height="870" alt="image" src="https://github.com/user-attachments/assets/bd1c65e7-06c6-4b14-9c88-0ee0e69324f2" />
<img width="1917" height="867" alt="image" src="https://github.com/user-attachments/assets/d6aa135c-c6f6-4bd9-86c1-5a8ff4133ef4" />


---

## 5. Prochaines étapes avant la soutenance
1. **Finalisation des données :** Peuplement complet de la base avec le jeu de données minimal exigé (50 centres, 20 communes) et gestion de l'indicateur de fraîcheur des mises à jour.
2. **Sécurité & RGPD :** Validation stricte des entrées côté serveur, protection des routes d'administration et minimisation des données de géolocalisation.
3. **Tests & Recette :** Vérification de la cohérence des données affichées (états OUVERT / FERMÉ / COMPLET), correction des coquilles d'interface et tests sur smartphone.


---

## 6. Documentation technique (mise à jour)
| Sujet | Fichier |
|---|---|
| Mettre cette version en ligne, dans l'ordre | [`docs/MISE_A_JOUR.md`](docs/MISE_A_JOUR.md) |
| Audit et protections de sécurité | [`docs/SECURITE.md`](docs/SECURITE.md) |
| Notifications push des administrateurs | [`docs/NOTIFICATIONS.md`](docs/NOTIFICATIONS.md) |
| Application mobile (PWA, APK Android, iPhone) | [`docs/APPLICATION_MOBILE.md`](docs/APPLICATION_MOBILE.md) |
| Bibliothèques hébergées et leur mise à jour | [`docs/DEPENDANCES.md`](docs/DEPENDANCES.md) |
| Scripts SQL (Supabase) | [`SQL/`](SQL/) |

Nouveautés : favoris sur la carte, photo du refuge dans sa fenêtre d'information, acceptation des demandes qui crée le refuge/feu (et
la commune au besoin) dans la base, pages Stats / Utilisateurs / Tableau de bord, interface adaptée téléphone, application installable
avec notifications pour les administrateurs.
