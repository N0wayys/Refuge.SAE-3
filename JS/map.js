import { supabase } from './supabase-client.js';
import { echapperHTML, urlPhotoSupabase } from './utils.js';

// ---------- Carte ----------

const map = L.map('map').setView([49.872407, 2.263799], 13);
const centresLayer = L.layerGroup().addTo(map);
const incendiesLayer = L.layerGroup().addTo(map);

// Fond de carte vectoriel (MapLibre) affiché dans Leaflet
L.maplibreGL({ style: 'https://data.lfmaps.fr/styles/liberty' }).addTo(map);

let positionUtilisateur = null;
let marqueurUtilisateur = null;

// Largeur des fenêtres d'information : plus étroites sur téléphone
const largeurPopup = () => Math.min(320, window.innerWidth - 60);

// Quand la carte se décale pour montrer une fenêtre, on garde de la place à gauche et en haut pour les boutons de zoom
const MARGES_POPUP = [56, 16];

const coordonneesValides = (latitude, longitude) =>
    Number.isFinite(Number(latitude)) && Number.isFinite(Number(longitude)) &&
    latitude != null && longitude != null &&
    Math.abs(Number(latitude)) <= 90 && Math.abs(Number(longitude)) <= 180;

function formaterDistance(metres) {
    return metres < 1000 ? `${Math.round(metres)} m` : `${(metres / 1000).toFixed(1)} km`;
}

function distanceDepuisUtilisateur(latitude, longitude) {
    return positionUtilisateur ? map.distance(positionUtilisateur, [latitude, longitude]) : null;
}

// "Oui" / "Non" / "Non renseigné" (l'information peut ne pas exister)
function ouiNon(valeur) {
    if (valeur === true) return 'Oui';
    if (valeur === false) return 'Non';
    return 'Non renseigné';
}

function formaterDateHeure(valeur) {
    const date = new Date(valeur);
    return valeur && !Number.isNaN(date.getTime()) ? date.toLocaleString('fr-FR') : null;
}

// Retire accents et majuscules pour comparer des textes ("Hébergement" = "hebergement")
function normaliserTexte(texte) {
    return String(texte ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .toLowerCase();
}

// ---------- Favoris (enregistrés dans le navigateur) ----------

const CLE_STOCKAGE_FAVORIS = 'refugeFavoris';

function lireFavoris() {
    try {
        const liste = JSON.parse(localStorage.getItem(CLE_STOCKAGE_FAVORIS) ?? '[]');
        return Array.isArray(liste) ? liste : [];
    } catch (erreur) {
        return [];
    }
}

const estFavori = (cle) => lireFavoris().includes(cle);

function basculerFavori(cle) {
    const liste = lireFavoris();
    const index = liste.indexOf(cle);

    if (index === -1) liste.push(cle);
    else liste.splice(index, 1);

    try {
        localStorage.setItem(CLE_STOCKAGE_FAVORIS, JSON.stringify(liste));
    } catch (erreur) {
        console.warn('Impossible d’enregistrer les favoris :', erreur);
    }
}

// Identifiant stable d'un centre (les centres validés par un admin ont déjà un id)
const cleCentre = (centre) => centre.id != null ? String(centre.id) : `${centre.name}|${centre.latitude}|${centre.longitude}`;

// ☆ = pas favori, ★ = favori
function mettreAJourBoutonFavori(bouton) {
    const actif = estFavori(bouton.dataset.cle);
    const action = actif ? 'Retirer des favoris' : 'Ajouter aux favoris';

    bouton.textContent = actif ? '★' : '☆';
    bouton.classList.toggle('actif', actif);
    bouton.setAttribute('aria-pressed', String(actif));
    bouton.setAttribute('aria-label', bouton.dataset.nom ? `${action} : ${bouton.dataset.nom}` : action);
    bouton.title = action;
}

// ---------- Données : refuges, photos, demandes validées ----------

// Centres affichés (avec leur "cle") et leurs marqueurs, pour pouvoir s'y rendre depuis la recherche
let centresCharges = [];
const marqueursCentres = new Map();

// Chaque fonction ne contacte le serveur qu'une fois, puis réutilise la réponse
let promessePhotos = null;
let promesseSoumissions = null;

// Photos des refuges publiés : { "id du refuge": "adresse de la photo" }.
// Ce sont les photos que l'administrateur a vues au moment d'accepter la demande.
function recupererPhotos() {
    promessePhotos ??= supabase.schema('sae').rpc('get_shelter_photos').then(({ data, error }) => {
        if (error) console.warn('Photos des refuges indisponibles :', error.message);
        return error || !data ? {} : data;
    });
    return promessePhotos;
}

// Demandes acceptées AVANT la copie dans les tables shelters / fires (ancien fonctionnement).
// Si la fonction SQL n'existe pas, la carte marche quand même.
function recupererSoumissionsApprouvees() {
    promesseSoumissions ??= supabase.schema('sae').rpc('get_approved_submissions').then(({ data, error }) => {
        if (error) console.warn('Demandes validées indisponibles :', error.message);
        return error || !Array.isArray(data) ? [] : data;
    });
    return promesseSoumissions;
}

function convertirSoumissionEnCentre(soumission) {
    const payload = soumission.payload ?? {};
    const places = Number(payload.placesRefuge);
    const capaciteConnue = Number.isFinite(places) && places >= 0;

    return {
        id: `sub-${soumission.id}`,
        name: payload.nomRefuge || 'Refuge sans nom',
        address: payload.locationLabel || payload.lieuRefuge || null,
        latitude: Number(payload.latitude),
        longitude: Number(payload.longitude),
        max_capacity: capaciteConnue ? places : null,
        available_capacity: capaciteConnue ? places : null,
        status: 'Validé',
        is_wheelchair_accessible: null,
        accepts_pets: null,
        has_restrooms: null,
        has_food_service: null,
        updated_at: payload.approvedAt || soumission.created_at,
        photo_url: payload.photoUrl
    };
}

// Ramène le niveau d'urgence saisi vers ceux que la carte sait colorer
function normaliserGravite(valeur) {
    const texte = normaliserTexte(valeur);

    if (/(critique|critical|extreme|tres (eleve|grave))/.test(texte)) return 'critique';
    if (/(eleve|haut|high|fort|grave|important)/.test(texte)) return 'élevé';
    if (/(moyen|modere|moderate|medium)/.test(texte)) return 'moyen';
    if (/(faible|bas|low|leger|mineur)/.test(texte)) return 'faible';
    return valeur ?? '';
}

function convertirSoumissionEnIncendie(soumission) {
    const payload = soumission.payload ?? {};

    return {
        id: String(soumission.id).slice(0, 8),
        latitude: Number(payload.latitude),
        longitude: Number(payload.longitude),
        severity: normaliserGravite(payload.niveauUrgence),
        status: 'Signalement validé',
        municipality_name: payload.locationLabel || payload.lieuIncident || 'Commune inconnue',
        started_at: soumission.created_at,
        ended_at: null,
        radius_meters: null
    };
}

// ---------- Recherche : favoris, centres et villes ----------

const champRecherche = document.getElementById('recherche-ville');
const suggestions = document.getElementById('suggestions-villes');

let temporisationRecherche = null;
let villesSuggerees = []; // résultats Photon de la saisie en cours

async function rechercherVilles(recherche) {
    try {
        const url = new URL('https://photon.komoot.io/api/');
        url.search = new URLSearchParams({ q: recherche, limit: '6', lang: 'fr', lat: '49.8941', lon: '2.2958' });

        const reponse = await fetch(url);
        if (!reponse.ok) throw new Error('Erreur de recherche');
        const donnees = await reponse.json();

        // La saisie a changé pendant la requête : ce résultat est obsolète
        if (recherche !== champRecherche.value.trim()) return;

        villesSuggerees = donnees.features ?? [];
    } catch (erreur) {
        console.error('Recherche des villes :', erreur);
        villesSuggerees = [];
    }
    rafraichirSuggestions();
}

function ajouterTitreSection(texte) {
    const titre = document.createElement('div');
    titre.className = 'suggestions-titre';
    titre.textContent = texte;
    suggestions.appendChild(titre);
}

function creerBoutonEtoile(centre) {
    const bouton = document.createElement('button');
    bouton.type = 'button';
    bouton.className = 'btn-favori';
    bouton.dataset.cle = centre.cle;
    bouton.dataset.nom = centre.name ?? '';
    mettreAJourBoutonFavori(bouton);

    bouton.addEventListener('click', (evenement) => {
        // Sans cela, le clic compterait aussi sur la ligne (déplacement de la carte) et fermerait la liste
        evenement.stopPropagation();
        basculerFavori(centre.cle);
        rafraichirSuggestions();
    });
    return bouton;
}

function ajouterLigneCentre(centre) {
    const ligne = document.createElement('div');
    ligne.className = 'suggestion-centre';

    const texte = document.createElement('div');
    texte.className = 'suggestion-texte';

    const nom = document.createElement('strong');
    nom.textContent = `🏠 ${centre.name ?? 'Centre sans nom'}`;

    const distance = distanceDepuisUtilisateur(centre.latitude, centre.longitude);
    const details = document.createElement('span');
    details.textContent = [centre.address, distance !== null ? `à ${formaterDistance(distance)}` : null]
        .filter(Boolean).join(' · ');

    texte.append(nom, details);
    ligne.append(texte, creerBoutonEtoile(centre));
    ligne.addEventListener('click', () => allerVersCentre(centre));
    suggestions.appendChild(ligne);
}

// Centre la carte sur le centre choisi puis ouvre sa fenêtre d'information
function allerVersCentre(centre) {
    const marqueur = marqueursCentres.get(centre.cle);

    champRecherche.value = centre.name ?? '';
    suggestions.innerHTML = '';
    villesSuggerees = [];

    // On attend la fin du déplacement, sinon la fenêtre s'ouvrirait avant que la carte soit arrivée
    if (marqueur) map.once('moveend', () => marqueur.openPopup());
    map.flyTo([centre.latitude, centre.longitude], 16, { animate: true, duration: 1.5 });
}

// Photon renvoie parfois la même ville plusieurs fois : on garde une seule ligne par ville
// (de préférence celle qui a un code postal)
function filtrerVillesUniques(resultats) {
    const villes = new Map();

    resultats.forEach((resultat) => {
        const proprietes = resultat.properties;
        if (!['city', 'town', 'village', 'municipality'].includes(proprietes.type)) return;

        const cle = `${normaliserTexte(proprietes.name ?? 'Ville inconnue')}-${(proprietes.state ?? '').toLowerCase()}`;
        const existant = villes.get(cle);
        if (!existant || (!existant.properties.postcode && proprietes.postcode)) villes.set(cle, resultat);
    });
    return [...villes.values()];
}

function ajouterLigneVille(resultat) {
    const { name, postcode, state } = resultat.properties;
    const nom = name ?? 'Ville inconnue';

    const ligne = document.createElement('div');
    ligne.className = 'suggestion-ville';

    const titre = document.createElement('strong');
    titre.textContent = nom;
    const infos = document.createElement('span');
    infos.textContent = [postcode, state].filter(Boolean).join(' - ');
    ligne.append(titre, infos);

    ligne.addEventListener('click', () => {
        const [longitude, latitude] = resultat.geometry.coordinates;
        map.flyTo([latitude, longitude], 13, { animate: true, duration: 1.5 });
        champRecherche.value = `${nom} ${postcode ?? ''}`.trim();
        suggestions.innerHTML = '';
        villesSuggerees = [];
    });
    suggestions.appendChild(ligne);
}

// Liste affichée sous le champ : favoris, puis centres trouvés, puis villes
function rafraichirSuggestions() {
    suggestions.innerHTML = '';

    const requete = normaliserTexte(champRecherche.value);
    const favoris = lireFavoris();
    const correspond = (centre) =>
        requete === '' || normaliserTexte(`${centre.name} ${centre.address ?? ''}`).includes(requete);

    // Favoris : les plus proches d'abord si la position est connue, sinon par ordre alphabétique
    const centresFavoris = centresCharges
        .filter((c) => favoris.includes(c.cle) && correspond(c))
        .sort((a, b) => {
            const da = distanceDepuisUtilisateur(a.latitude, a.longitude);
            const db = distanceDepuisUtilisateur(b.latitude, b.longitude);
            return da !== null && db !== null ? da - db : String(a.name).localeCompare(String(b.name), 'fr');
        });

    // Les autres centres n'apparaissent que si la personne a commencé à écrire
    const autresCentres = requete === ''
        ? []
        : centresCharges.filter((c) => !favoris.includes(c.cle) && correspond(c)).slice(0, 5);

    if (centresFavoris.length > 0) {
        ajouterTitreSection('★ Mes favoris');
        centresFavoris.forEach(ajouterLigneCentre);
    }
    if (autresCentres.length > 0) {
        ajouterTitreSection('Centres');
        autresCentres.forEach(ajouterLigneCentre);
    }

    const villes = filtrerVillesUniques(villesSuggerees);
    if (villes.length > 0) {
        if (suggestions.childElementCount > 0) ajouterTitreSection('Villes');
        villes.forEach(ajouterLigneVille);
    }
}

champRecherche.addEventListener('input', () => {
    const recherche = champRecherche.value.trim();
    clearTimeout(temporisationRecherche);
    villesSuggerees = [];

    // Favoris et centres : réponse immédiate (pas de réseau)
    rafraichirSuggestions();

    // Villes : au moins 3 caractères, et on attend 300 ms après la dernière frappe
    if (recherche.length >= 3) {
        temporisationRecherche = setTimeout(() => rechercherVilles(recherche), 300);
    }
});

// Champ vide + clic : on propose directement les favoris
champRecherche.addEventListener('focus', rafraichirSuggestions);

document.addEventListener('click', (e) => {
    if (!champRecherche.contains(e.target) && !suggestions.contains(e.target)) suggestions.innerHTML = '';
});

// À l'ouverture d'une fenêtre : brancher l'étoile et masquer la photo si elle ne se charge pas
map.on('popupopen', (evenement) => {
    const element = evenement.popup.getElement();
    if (!element) return;

    element.querySelector('.popup-photo')?.addEventListener('error', (e) => e.target.closest('.popup-photo-cadre').remove());

    const bouton = element.querySelector('.btn-favori');
    if (!bouton) return;

    mettreAJourBoutonFavori(bouton);
    bouton.addEventListener('click', (e) => {
        e.stopPropagation();
        basculerFavori(bouton.dataset.cle);
        mettreAJourBoutonFavori(bouton);
        if (suggestions.childElementCount > 0) rafraichirSuggestions();
    });
});

// ---------- Refuges ----------

// Vert : plus de 20 % de places · orange : 20 % ou moins · rouge : complet · gris : capacité inconnue
function couleurCentre(centre) {
    if (centre.max_capacity == null || centre.available_capacity == null) return 'gray';
    if (centre.available_capacity <= 0) return 'red';
    if (centre.available_capacity <= centre.max_capacity * 0.2) return 'orange';
    return 'green';
}

function construirePopupCentre(centre, cle) {
    const distance = distanceDepuisUtilisateur(centre.latitude, centre.longitude);
    const photo = urlPhotoSupabase(centre.photo_url);
    const ligne = (libelle, valeur) => `
        <div class="popup-info"><span>${libelle}</span><strong>${valeur}</strong></div>`;

    return `
        <div class="popup-centre-contenu">
            <div class="popup-centre-titre">
                🏠 ${echapperHTML(centre.name)}
                <button type="button" class="btn-favori" aria-pressed="false"
                        data-cle="${echapperHTML(cle)}" data-nom="${echapperHTML(centre.name)}">☆</button>
            </div>
            <div class="popup-centre-adresse">📍 ${echapperHTML(centre.address ?? 'Adresse indisponible')}</div>
            ${photo ? `<div class="popup-photo-cadre"><img class="popup-photo" src="${echapperHTML(photo)}" alt="Photo du refuge ${echapperHTML(centre.name)}" loading="lazy"></div>` : ''}
            <div class="popup-centre-infos">
                ${ligne('📏 Distance', distance !== null ? formaterDistance(distance) : 'Inconnue')}
                ${ligne('Places disponibles', `${centre.available_capacity ?? '?'} / ${centre.max_capacity ?? '?'}`)}
                ${ligne('État', echapperHTML(centre.status ?? 'Inconnu'))}
                ${ligne('♿ PMR', ouiNon(centre.is_wheelchair_accessible))}
                ${ligne('🐶 Animaux', ouiNon(centre.accepts_pets))}
                ${ligne('🚿 Sanitaires', ouiNon(centre.has_restrooms))}
                ${ligne('🍽️ Restauration', ouiNon(centre.has_food_service))}
                ${ligne('🕐 Actualisation', echapperHTML(formaterDateHeure(centre.updated_at) ?? 'Non renseignée'))}
            </div>
        </div>`;
}

async function chargerCentres() {
    const [reponse, photos, soumissions] = await Promise.all([
        supabase.schema('sae').rpc('get_shelters'),
        recupererPhotos(),
        recupererSoumissionsApprouvees()
    ]);

    // En cas d'erreur on continue avec les demandes validées, la carte reste utilisable
    if (reponse.error) console.error('Chargement des centres :', reponse.error);

    const centresBase = (reponse.error ? [] : reponse.data ?? [])
        .map((centre) => ({ ...centre, photo_url: photos[String(centre.id)] ?? null }));
    const centresValides = soumissions.filter((s) => s.type === 'refuge').map(convertirSoumissionEnCentre);

    // Si la fonction est rappelée (ex : après la géolocalisation), on repart de zéro
    centresLayer.clearLayers();
    marqueursCentres.clear();
    centresCharges = [];

    [...centresBase, ...centresValides].forEach((centre) => {
        if (!coordonneesValides(centre.latitude, centre.longitude)) {
            console.error('Coordonnées invalides pour le centre :', centre.name);
            return;
        }

        const cle = cleCentre(centre);
        centresCharges.push({ ...centre, cle });

        const icone = L.divIcon({
            className: '',
            html: `<div class="icone-centre" style="color: ${couleurCentre(centre)};">🏠</div>`,
            iconSize: [35, 35],
            iconAnchor: [17, 17]
        });

        const marqueur = L.marker([centre.latitude, centre.longitude], { icon: icone })
            .bindPopup(construirePopupCentre(centre, cle), { className: 'popup-centre', maxWidth: largeurPopup(), autoPanPaddingTopLeft: MARGES_POPUP });

        centresLayer.addLayer(marqueur);
        marqueursCentres.set(cle, marqueur);
    });

    if (suggestions.childElementCount > 0) rafraichirSuggestions();
}

// ---------- Incendies ----------

function graviteIncendie(severite) {
    switch (String(severite ?? '').trim().toLowerCase()) {
        case 'faible': case 'low':
            return { couleur: 'green', rayon: 500, libelle: 'Faible' };
        case 'moyen': case 'moderate':
            return { couleur: 'orange', rayon: 1000, libelle: 'Moyen' };
        case 'élevé': case 'eleve': case 'high':
            return { couleur: 'red', rayon: 2000, libelle: 'Élevé' };
        case 'critique': case 'critical':
            return { couleur: 'darkred', rayon: 3000, libelle: 'Critique' };
        default:
            return { couleur: 'gray', rayon: 500, libelle: severite ?? 'Inconnue' };
    }
}

function construirePopupIncendie(incendie, gravite, classeGravite) {
    const debut = formaterDateHeure(incendie.started_at) ?? 'Non renseigné';
    const fin = formaterDateHeure(incendie.ended_at);
    const ligne = (libelle, valeur) => `
        <div class="popup-info"><span>${libelle}</span><strong>${valeur}</strong></div>`;

    return `
        <div class="popup-incendie-contenu">
            <div class="popup-incendie-titre">🔥 Incendie n°${echapperHTML(incendie.id)}</div>
            <div class="popup-incendie-commune">📍 ${echapperHTML(incendie.municipality_name ?? 'Commune inconnue')}</div>
            <div class="popup-incendie-infos">
                <div class="popup-info">
                    <span>Gravité</span>
                    <strong class="gravite-${echapperHTML(classeGravite)}">${echapperHTML(gravite.libelle)}</strong>
                </div>
                ${ligne('Statut', echapperHTML(incendie.status ?? 'Inconnu'))}
                ${ligne('Début', echapperHTML(debut))}
                ${fin ? ligne('Fin', echapperHTML(fin)) : ''}
            </div>
        </div>`;
}

async function chargerIncendies() {
    const [reponse, soumissions] = await Promise.all([
        supabase.schema('sae').rpc('get_fires'),
        recupererSoumissionsApprouvees()
    ]);

    if (reponse.error) console.error('Chargement des incendies :', reponse.error);

    const incendiesValides = soumissions.filter((s) => s.type === 'feu').map(convertirSoumissionEnIncendie);
    incendiesLayer.clearLayers();

    [...(reponse.error ? [] : reponse.data ?? []), ...incendiesValides].forEach((incendie) => {
        if (!coordonneesValides(incendie.latitude, incendie.longitude)) {
            console.error('Coordonnées invalides pour l’incendie :', incendie.id);
            return;
        }

        const gravite = graviteIncendie(incendie.severity);
        const position = [Number(incendie.latitude), Number(incendie.longitude)];
        const popup = construirePopupIncendie(incendie, gravite, String(incendie.severity ?? '').trim().toLowerCase());
        const optionsPopup = { className: 'popup-incendie', maxWidth: largeurPopup(), autoPanPaddingTopLeft: MARGES_POPUP };

        // Un rayon renseigné dans la base remplace celui qui dépend de la gravité
        const rayonBase = Number(incendie.radius_meters);
        const rayon = incendie.radius_meters != null && rayonBase > 0 ? rayonBase : gravite.rayon;

        incendiesLayer.addLayer(L.circle(position, {
            radius: rayon,
            color: gravite.couleur,
            fillColor: gravite.couleur,
            fillOpacity: 0.25,
            weight: 2
        }).bindPopup(popup, optionsPopup));

        incendiesLayer.addLayer(L.marker(position, {
            icon: L.divIcon({
                className: '',
                html: `<div class="icone-incendie" style="color: ${gravite.couleur};">🔥</div>`,
                iconSize: [40, 40],
                iconAnchor: [20, 20]
            })
        }).bindPopup(popup, optionsPopup));
    });
}

// ---------- Position de l'utilisateur ----------

map.locate({ setView: false, enableHighAccuracy: true });

map.on('locationfound', (e) => {
    positionUtilisateur = e.latlng;

    if (marqueurUtilisateur === null) {
        marqueurUtilisateur = L.marker(e.latlng, {
            icon: L.divIcon({
                className: '',
                html: '<div class="position-utilisateur"></div>',
                iconSize: [24, 24],
                iconAnchor: [12, 12]
            })
        }).addTo(map).bindPopup('Vous êtes ici');

        // Première position trouvée : la carte s'y recentre en douceur
        map.flyTo(e.latlng, 13, { animate: true, duration: 1.5 });
    } else {
        marqueurUtilisateur.setLatLng(e.latlng);
    }

    // On recharge les centres pour recalculer les distances
    chargerCentres();
});

map.on('locationerror', (e) => console.warn('Position indisponible :', e.message));

chargerIncendies();
chargerCentres();
