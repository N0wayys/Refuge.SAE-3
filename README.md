# Projet REFUGE (SAE S3)
**IUT d'Amiens — BUT Informatique (2ᵉ année)**  
**Équipe :** Pierre Jacquet, Noé Mainnemare, Nouredine Ribeiro, Dorian Sabatier, Martin Vandamme  

---

## 1. Accès au projet et environnement de test
* **Application en ligne :** https://refuge-7vi.pages.dev/
* **Dépôt GitHub :** https://github.com/N0wayys/Refuge.SAE-3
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
| **Carte interactive** | ✅ Terminé | Affichage de la carte, marqueurs des centres, géolocalisation utilisateur. |
| **Fiches centres d'hébergement** | ✅ Terminé | Affichage des infos clés (capacité, places dispo, état, PMR, animaux, horodatage). |
| **Recherche (« Trouver un hébergement »)** | 🔄 En cours | Filtrage par commune/adresse/GPS et exclusion automatique des centres fermés. |
| **Gestion des incidents & Alertes** | ✅ Terminé | Page de signalisation, distinction des niveaux d'alerte et affichage des zones. |
| **Espace Administration & Sécurité** | ✅ Terminé| Interface `Admin`, authentification, gestion des rôles et CRUD des centres. |
| **Jeu de données initial** | 🔄 En cours | Génération et intégration des 50 centres fictifs répartis sur 20 communes. |

*(Légende : ✅ Terminé — 🔄 En cours — ⏳ À venir)*

---

## 4. Aperçu visuel de l'application
**1. Vue de la carte interactive** avec les marqueurs de centres / zones d'incident.
<img width="1917" height="867" alt="image" src="https://github.com/user-attachments/assets/265eae2d-7d4b-4121-b228-21bbdd2ff696" />

**2. Détail du formulaire de signalement**
<img width="762" height="733" alt="image" src="https://github.com/user-attachments/assets/7faf1a9c-91f0-493b-9af3-2ca5679b45e3" />

**3. Interface d'administration**
<img width="1917" height="870" alt="image" src="https://github.com/user-attachments/assets/f93f9b44-3145-49dc-b457-9a65e2cc2997" />
<img width="1917" height="867" alt="image" src="https://github.com/user-attachments/assets/c0fcbeef-d9c7-4032-af73-422a4dc5b517" />


---

## 5. Prochaines étapes avant la soutenance
1. **Finalisation des données :** Peuplement complet de la base avec le jeu de données minimal exigé (50 centres, 20 communes) et gestion de l'indicateur de fraîcheur des mises à jour.
2. **Sécurité & RGPD :** Validation stricte des entrées côté serveur, protection des routes d'administration et minimisation des données de géolocalisation.
3. **Tests & Recette :** Vérification de la cohérence des données affichées (états OUVERT / FERMÉ / COMPLET), correction des coquilles d'interface et tests sur smartphone.

