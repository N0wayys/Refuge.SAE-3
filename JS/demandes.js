import { supabase } from './supabase-client.js';
import { echapperHTML, urlPhotoSupabase, formaterDate } from './utils.js';
import { exigerAdmin } from './admin-common.js';

// Données des demandes affichées, et localisation validée pour chacune.
const demandesParId = new Map();
const localisations = new Map();   // id -> lieu choisi
const candidatsParId = new Map();  // id -> lieux possibles
// Géocodage : adresse / ville  ->  liste de lieux possibles
// Un nom comme "Beauvais" existe à plusieurs endroits : on renvoie
// jusqu'à 5 lieux (avec département) pour que l'admin choisisse.
// Plusieurs services sont essayés à la suite si l'un est en panne.
// Accepte aussi directement "49.8941, 2.2958".
const DELAI_MAX_MS = 8000;

async function recupererJSON(url) {
    const controleur = new AbortController();
    const minuteur = setTimeout(() => controleur.abort(), DELAI_MAX_MS);
    try {
        const reponse = await fetch(url, { signal: controleur.signal });
        if (!reponse.ok) throw new Error(`HTTP ${reponse.status}`);
        return await reponse.json();
    } finally {
        clearTimeout(minuteur);
    }
}

// "80, Somme, Hauts-de-France"  ->  "Somme"
function departementDepuisContexte(contexte) {
    const parties = String(contexte ?? '').split(',').map((p) => p.trim());
    return parties[1] || null;
}

// À partir de coordonnées, retrouve la commune / le département / le code postal
// (API officielle française). Sans réponse : on renvoie le lieu tel quel.
async function completerParGeocodageInverse(lieu) {
    try {
        const url = new URL('https://api-adresse.data.gouv.fr/reverse/');
        url.search = new URLSearchParams({ lon: lieu.longitude, lat: lieu.latitude });
        const f = (await recupererJSON(url)).features?.[0];
        if (f) {
            return {
                ...lieu,
                commune: f.properties.city || null,
                departement: departementDepuisContexte(f.properties.context),
                codePostal: f.properties.postcode || null,
                label: `${f.properties.label} — ${f.properties.context}`
            };
        }
    } catch (erreur) {
        console.warn('Géocodage inverse indisponible :', erreur.message);
    }
    return lieu;
}

// API officielle des adresses françaises (gratuite, sans clé)
async function rechercheBAN(texte, { communesSeulement, scoreMin }) {
    const url = new URL('https://api-adresse.data.gouv.fr/search/');
    const parametres = { q: texte, limit: '5' };
    if (communesSeulement) parametres.type = 'municipality';
    url.search = new URLSearchParams(parametres);

    const donnees = await recupererJSON(url);
    return (donnees.features ?? [])
        .filter((f) => (f.properties.score ?? 1) >= scoreMin)
        .map((f) => {
            const [longitude, latitude] = f.geometry.coordinates;
            const contexte = f.properties.context ? ` — ${f.properties.context}` : '';
            return {
                latitude, longitude,
                commune: f.properties.city || null,
                departement: departementDepuisContexte(f.properties.context),
                codePostal: f.properties.postcode || null,
                label: `${f.properties.label}${contexte}`
            };
        });
}

const SERVICES_GEOCODAGE = [
    {
        // Un simple nom (sans chiffre ni virgule) : on cherche d'abord parmi les COMMUNES,
        // pour ne pas tomber sur un lieu-dit ou une rue du même nom.
        nom: 'adresse.data.gouv.fr (communes)',
        accepte: (texte) => !/[\d,]/.test(texte),
        chercher: (texte) => rechercheBAN(texte, { communesSeulement: true, scoreMin: 0.75 })
    },
    {
        nom: 'adresse.data.gouv.fr',
        chercher: (texte) => rechercheBAN(texte, { communesSeulement: false, scoreMin: 0.5 })
    },
    {
        // OpenStreetMap : utile pour des lieux qui ne sont pas des adresses (forêt, col...)
        nom: 'Photon',
        async chercher(texte) {
            const url = new URL('https://photon.komoot.io/api/');
            url.search = new URLSearchParams({ q: texte, limit: '5', lang: 'fr' });
            const donnees = await recupererJSON(url);
            return (donnees.features ?? []).map((f) => {
                const [longitude, latitude] = f.geometry.coordinates;
                const p = f.properties;
                const label = [p.name, p.postcode, p.county || p.state].filter(Boolean).join(', ');
                const enFrance = p.countrycode === 'FR';
                const estUneCommune = ['city', 'town', 'village', 'municipality'].includes(p.type);
                return {
                    latitude, longitude,
                    commune: enFrance ? (p.city || (estUneCommune ? p.name : null) || null) : null,
                    departement: enFrance ? (p.county || null) : null,
                    codePostal: p.postcode || null,
                    label: label || texte
                };
            });
        }
    },
    {
        nom: 'Nominatim',
        async chercher(texte) {
            const url = new URL('https://nominatim.openstreetmap.org/search');
            url.search = new URLSearchParams({
                q: texte, format: 'jsonv2', limit: '5', 'accept-language': 'fr', addressdetails: '1'
            });
            const donnees = await recupererJSON(url);
            return (donnees ?? []).map((r) => {
                const a = r.address ?? {};
                const enFrance = a.country_code === 'fr';
                return {
                    latitude: Number(r.lat),
                    longitude: Number(r.lon),
                    commune: enFrance ? (a.city || a.town || a.village || a.municipality || null) : null,
                    departement: enFrance ? (a.county || null) : null,
                    codePostal: a.postcode || null,
                    label: String(r.display_name || texte).split(',').slice(0, 4).join(', ')
                };
            });
        }
    }
];

// Retourne un tableau de lieux { latitude, longitude, label } (vide si introuvable).
async function geocoder(texte) {
    const coordonnees = texte.match(
        /^\s*(-?\d{1,2}(?:\.\d+)?)\s*[,;]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/
    );

    if (coordonnees) {
        const latitude = Number(coordonnees[1]);
        const longitude = Number(coordonnees[2]);
        if (Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180) {
            return [await completerParGeocodageInverse({ latitude, longitude, label: `${latitude}, ${longitude}` })];
        }
        return [];
    }

    let essayes = 0;
    let enPanne = 0;

    for (const service of SERVICES_GEOCODAGE) {
        if (service.accepte && !service.accepte(texte)) continue;
        essayes++;
        try {
            const lieux = await service.chercher(texte);
            if (lieux.length > 0) return lieux.slice(0, 5);
        } catch (erreur) {
            enPanne++;
            console.warn(`Géocodage « ${service.nom} » indisponible :`, erreur.message);
        }
    }

    // Aucun service n'a répondu (≠ lieu introuvable)
    if (essayes > 0 && enPanne === essayes) {
        throw new Error(
            'aucun service de localisation n’est joignable (réseau ou bloqueur de contenu ?). ' +
            'Vous pouvez saisir directement « latitude, longitude ».'
        );
    }
    return [];
}

function lienCarte(lieu) {
    return `https://www.openstreetmap.org/?mlat=${lieu.latitude}&mlon=${lieu.longitude}#map=13/${lieu.latitude}/${lieu.longitude}`;
}

// Simple message (et masque le lien de contrôle + la liste des choix).
function afficherLocalisation(id, texte, ok = true) {
    const zone = document.getElementById(`locres-${id}`);
    if (!zone) return;
    zone.textContent = texte;
    zone.dataset.etat = ok ? 'ok' : 'erreur';
    document.getElementById(`loclien-${id}`).hidden = true;
    document.getElementById(`loccand-${id}`).hidden = true;
}

// Texte + lien "Voir sur la carte" pour le lieu actuellement choisi.
function afficherResume(id) {
    const lieu = localisations.get(id);
    const zone = document.getElementById(`locres-${id}`);
    const lien = document.getElementById(`loclien-${id}`);
    if (!lieu || !zone || !lien) return;

    zone.textContent = `📍 ${lieu.label} (${lieu.latitude.toFixed(4)}, ${lieu.longitude.toFixed(4)})`;
    zone.dataset.etat = 'ok';
    lien.href = lienCarte(lieu);
    lien.hidden = false;
}

// Résultat d'une vérification : lieu proposé + liste déroulante s'il y a plusieurs choix.
function afficherChoix(id) {
    afficherResume(id);

    const lieux = candidatsParId.get(id) ?? [];
    const conteneur = document.getElementById(`loccand-${id}`);
    conteneur.innerHTML = '';
    conteneur.hidden = lieux.length <= 1;
    if (lieux.length <= 1) return;

    const etiquette = document.createElement('label');
    etiquette.htmlFor = `loccand-select-${id}`;
    etiquette.textContent = `${lieux.length} lieux possibles : choisissez le bon`;

    const liste = document.createElement('select');
    liste.id = `loccand-select-${id}`;
    liste.className = 'select-lieu';
    liste.dataset.id = id;
    lieux.forEach((lieu, index) => {
        const option = document.createElement('option');
        option.value = String(index);
        option.textContent = lieu.label;
        liste.appendChild(option);
    });

    conteneur.append(etiquette, liste);
}

async function verifierLocalisation(id) {
    const champ = document.getElementById(`loc-${id}`);
    const texte = champ.value.trim();
    if (!texte) {
        afficherLocalisation(id, 'Saisissez une ville, une adresse ou « latitude, longitude ».', false);
        return null;
    }

    afficherLocalisation(id, 'Recherche en cours…');
    try {
        const lieux = await geocoder(texte);
        if (lieux.length === 0) {
            localisations.delete(id);
            candidatsParId.delete(id);
            afficherLocalisation(id, 'Lieu introuvable. Précisez l’adresse.', false);
            return null;
        }
        candidatsParId.set(id, lieux);
        localisations.set(id, lieux[0]);
        afficherChoix(id);
        return lieux[0];
    } catch (erreur) {
        console.error(erreur);
        afficherLocalisation(id, 'Erreur de géocodage : ' + erreur.message, false);
        return null;
    }
}
// Affichage des demandes
function construireCarte(demande) {
    const id = String(demande.id);
    const p = demande.payload ?? {};
    const isFeu = demande.type === 'feu';
    const champ = (v) => echapperHTML(v || 'N/A');
    const equipements = [
        p.accessiblePmr && 'Accessible PMR',
        p.animauxAcceptes && 'Animaux acceptés',
        p.sanitaires && 'Sanitaires',
        p.restauration && 'Restauration'
    ].filter(Boolean).join(', ') || 'Aucun indiqué';

    const details = isFeu
        ? `
        <p><strong>Type d'alerte :</strong> ${champ(p.typeIncident)}</p>
        <p><strong>Niveau d'urgence :</strong> ${champ(p.niveauUrgence)}</p>
        <p><strong>Lieu indiqué :</strong> ${champ(p.lieuIncident)}</p>
        <p><strong>Description :</strong> ${champ(p.description)}</p>`
        : `
        <p><strong>Nom du refuge :</strong> ${champ(p.nomRefuge)}</p>
        <p><strong>Lieu :</strong> ${champ(p.lieuRefuge)}</p>
        <p><strong>Envergure :</strong> ${champ(p.envergureRefuge)}</p>
        <p><strong>Places disponibles :</strong> ${champ(p.placesRefuge)}</p>
        <p><strong>Équipements :</strong> ${champ(equipements)}</p>
        <p><strong>Description :</strong> ${champ(p.descriptionRefuge)}</p>`;

    const photo = urlPhotoSupabase(p.photoUrl);
    const photoHtml = photo
        ? `<div class="demande-photo"><img src="${echapperHTML(photo)}" alt="Photo justificative"></div>`
        : '';

    // Lieu proposé par défaut + position déjà connue (anciennes demandes)
    const lieuInitial = isFeu ? (p.lieuIncident || '') : (p.lieuRefuge || '');
    const latitude = Number(p.latitude);
    const longitude = Number(p.longitude);
    let infoLoc = 'Cliquez sur « Vérifier » pour localiser la demande.';

    if (p.latitude != null && Number.isFinite(latitude) && Number.isFinite(longitude)) {
        localisations.set(id, {
            latitude, longitude,
            label: p.locationLabel || lieuInitial || 'Position transmise avec le signalement'
        });
        infoLoc = `📍 Position transmise : ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
    }

    const carte = document.createElement('div');
    carte.className = 'demande-card';
    carte.innerHTML = `
      <div class="demande-header">
        <span class="${isFeu ? 'demande-badge-feu' : 'demande-badge-refuge'}">
          ${isFeu ? 'Alerte Feu / Incident' : 'Déclaration Refuge'}
        </span>
        <span class="demande-date">Soumis le : ${echapperHTML(formaterDate(demande.created_at, true))}</span>
      </div>
      <div style="margin-top: 5px;">
        ${details}
        ${photoHtml}
      </div>

      <div class="demande-localisation">
        <label for="loc-${echapperHTML(id)}">Localisation sur la carte</label>
        <div class="demande-localisation-ligne">
          <input type="text" id="loc-${echapperHTML(id)}" value="${echapperHTML(lieuInitial)}"
                 placeholder="Adresse, ville ou « latitude, longitude »" autocomplete="off">
          <button type="button" class="btn-verifier-lieu" data-id="${echapperHTML(id)}">
            <i class="fa-solid fa-location-dot"></i> Vérifier
          </button>
        </div>
        <p class="demande-localisation-resultat" id="locres-${echapperHTML(id)}"
           aria-live="polite" data-etat="ok">${echapperHTML(infoLoc)}</p>
        <a class="demande-localisation-lien" id="loclien-${echapperHTML(id)}" href="#"
           target="_blank" rel="noopener noreferrer" hidden>Voir sur la carte ↗</a>
        <div class="demande-candidats" id="loccand-${echapperHTML(id)}" hidden></div>
      </div>

      <div class="demande-actions">
        <button class="btn-accept" data-id="${echapperHTML(id)}" data-action="approved">
          <i class="fa-solid fa-check"></i> Accepter
        </button>
        <button class="btn-reject" data-id="${echapperHTML(id)}" data-action="rejected">
          <i class="fa-solid fa-xmark"></i> Refuser
        </button>
      </div>`;
    return carte;
}

function afficherMessageVide(container) {
    container.innerHTML = `<p style="color: #666; font-style: italic;">Aucune demande en attente pour le moment.</p>`;
}
// Accepter / refuser
// Mise à jour simple du statut (refus, ou ancien mode d'acceptation). Retourne true si réussi.
async function mettreAJourStatut(demande, misAJour) {
    const { data, error } = await supabase
        .schema('sae')
        .from('pending_submissions')
        .update(misAJour)
        .eq('id', demande.id)
        .eq('status', 'pending')
        .select();

    if (error) {
        alert('Erreur lors de la mise à jour : ' + error.message);
        console.error(error);
        return false;
    }

    // Vérifier qu'une ligne a réellement été modifiée.
    if (!data || data.length === 0) {
        alert("Aucune demande n'a été modifiée. Vérifiez les permissions RLS et le statut actuel.");
        return false;
    }
    return true;
}

function messageErreurApprobation(erreur) {
    const message = String(erreur?.message ?? erreur);
    if (/forbidden/i.test(message)) return 'Action réservée aux administrateurs.';
    if (/already_processed/.test(message)) return 'Cette demande a déjà été traitée (ou n’existe plus). Rechargez la page.';
    if (/municipality_not_found/.test(message)) {
        const detail = message.includes('|') ? message.slice(message.indexOf('|') + 1).trim() : '';
        if (/aucune commune fournie/.test(message)) {
            return 'Impossible de savoir dans quelle commune se trouve ce lieu.\nSaisissez une ville (ou une adresse) puis cliquez sur « Vérifier ».';
        }
        return 'Impossible d’associer ce lieu à une commune.' +
            (detail ? `\n\nDétail technique (à transmettre au développeur) :\n${detail}` : '');
    }
    if (/invalid_coordinates/.test(message)) return 'Coordonnées invalides.';
    return 'Erreur lors de l’acceptation : ' + message;
}

async function gererDemande(id, nouveauStatut, container) {
    const demande = demandesParId.get(id);
    if (!demande) return;

    const misAJour = { status: nouveauStatut };
    let lieuAccepte = null;

    if (nouveauStatut === 'approved') {
        // Il faut une position pour pouvoir afficher la demande sur la carte.
        let loc = localisations.get(id);
        if (!loc) {
            loc = await verifierLocalisation(id);
            if (!loc) {
                alert('Impossible d’accepter : indiquez une localisation valide (bouton « Vérifier »).');
                return;
            }
            // Plusieurs lieux possibles : l'admin doit choisir lui-même.
            if ((candidatsParId.get(id) ?? []).length > 1) {
                alert('Plusieurs lieux correspondent à cette recherche.\nChoisissez le bon dans la liste (et vérifiez sur la carte), puis cliquez de nouveau sur « Accepter ».');
                return;
            }
        }

        // Position connue mais commune inconnue (ex : ancienne demande avec coordonnées) : on la retrouve.
        if (!loc.commune) {
            loc = await completerParGeocodageInverse({ ...loc });
            localisations.set(id, loc);
        }
        lieuAccepte = loc;

        const quoi = demande.type === 'feu' ? 'ce feu' : 'ce refuge';
        if (!confirm(`Accepter ${quoi} ?\n\nIl sera affiché sur la carte ici :\n${loc.label}\n(${loc.latitude.toFixed(4)}, ${loc.longitude.toFixed(4)})\n\nC'est bien le bon endroit ?`)) {
            return;
        }

        // Les coordonnées sont enregistrées dans la demande, la carte les lit de là.
        misAJour.payload = {
            ...demande.payload,
            latitude: loc.latitude,
            longitude: loc.longitude,
            locationLabel: loc.label,
            approvedAt: new Date().toISOString()
        };
    } else if (!confirm('Voulez-vous vraiment refuser cette demande ?')) {
        return;
    }

    let publication = null;   // ce qui a été créé dans shelters / fires

    if (nouveauStatut === 'approved') {
        // Copie la demande dans shelters (refuge) ou fires (feu) ET la passe en "approved",
        // en une seule opération : tout réussit ou rien n'est modifié.
        const { data, error } = await supabase.schema('sae').rpc('approve_submission', {
            p_submission_id: String(demande.id),
            p_latitude: misAJour.payload.latitude,
            p_longitude: misAJour.payload.longitude,
            p_label: misAJour.payload.locationLabel,
            p_city: lieuAccepte?.commune ?? null,
            p_department: lieuAccepte?.departement ?? null,
            p_postcode: lieuAccepte?.codePostal ?? null
        });

        if (error && (error.code === 'PGRST202' || /could not find the function/i.test(error.message))) {
            // Le SQL n'est pas encore installé : ancien mode (la carte lit la demande validée).
            if (!(await mettreAJourStatut(demande, misAJour))) return;
            publication = { kind: 'simple' };
        } else if (error) {
            console.error(error);
            alert(messageErreurApprobation(error));
            return;
        } else {
            publication = data;
        }
    } else if (!(await mettreAJourStatut(demande, misAJour))) {
        return;
    }

    // On retire la carte sans recharger la page.
    container.querySelector(`.demande-card [data-id="${CSS.escape(id)}"]`)?.closest('.demande-card')?.remove();
    demandesParId.delete(id);
    localisations.delete(id);
    candidatsParId.delete(id);
    if (!container.querySelector('.demande-card')) afficherMessageVide(container);

    if (nouveauStatut !== 'approved') {
        alert('Demande refusée.');
    } else if (publication?.kind === 'simple') {
        alert('Demande acceptée en mode simple (affichée sur la carte, mais pas copiée dans les tables shelters / fires).\nPour la copie complète, exécutez SQL/supabase_setup.sql dans Supabase.');
    } else {
        let message = `Demande acceptée : ${publication?.kind === 'fire' ? 'le feu' : 'le refuge'} a été ajouté à la base et apparaît sur la carte.`;
        if (publication?.municipality_created) {
            message += `\n\nLa commune « ${lieuAccepte?.commune} » n’existait pas dans la base : elle a été ajoutée`;
            message += publication.department_created ? ` (ainsi que le département « ${lieuAccepte?.departement} »).` : '.';
        }
        alert(message);
    }
}
// Démarrage
document.addEventListener('DOMContentLoaded', async () => {
    const container = document.getElementById('demandes-container');

    if (!(await exigerAdmin())) return;

    const { data: demandes, error } = await supabase
        .schema('sae')
        .from('pending_submissions')
        .select('*')
        .eq('status', 'pending')
        .order('created_at', { ascending: false });

    if (error) {
        container.innerHTML = `<p style="color: red;">Erreur lors du chargement : ${echapperHTML(error.message)}</p>`;
        return;
    }

    if (!demandes || demandes.length === 0) {
        afficherMessageVide(container);
        return;
    }

    container.innerHTML = '';
    demandes.forEach((demande) => {
        demandesParId.set(String(demande.id), demande);
        container.appendChild(construireCarte(demande));
    });

    container.addEventListener('click', async (e) => {
        const bouton = e.target.closest('button');
        if (!bouton) return;
        const id = bouton.getAttribute('data-id');
        if (!id) return;

        if (bouton.classList.contains('btn-verifier-lieu')) {
            await verifierLocalisation(id);
            return;
        }
        const action = bouton.getAttribute('data-action');
        if (action) await gererDemande(id, action, container);
    });

    // L'admin choisit un autre lieu dans la liste.
    container.addEventListener('change', (e) => {
        if (!e.target.classList.contains('select-lieu')) return;
        const id = e.target.dataset.id;
        const lieu = (candidatsParId.get(id) ?? [])[Number(e.target.value)];
        if (!lieu) return;
        localisations.set(id, lieu);
        afficherResume(id);
    });

    // Si l'admin modifie le texte, l'ancienne position n'est plus valable.
    container.addEventListener('input', (e) => {
        if (!e.target.id?.startsWith('loc-') || e.target.classList.contains('select-lieu')) return;
        const id = e.target.id.slice('loc-'.length);
        localisations.delete(id);
        candidatsParId.delete(id);
        afficherLocalisation(id, 'Lieu modifié : cliquez sur « Vérifier ».');
    });
});
