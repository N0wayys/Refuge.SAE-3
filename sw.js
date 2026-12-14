// Service worker : fait fonctionner l'app hors connexion (pages déjà visitées) et reçoit les notifications push.
// IMPORTANT : changer VERSION à chaque mise en ligne d'une nouvelle version du site,
// sinon les téléphones gardent l'ancienne version en cache.
const VERSION = 'refuge-v1';

const FICHIERS_DE_BASE = [
    '/', '/index.html',
    '/Pages/Map.html', '/Pages/Signalisation.html', '/Pages/NotreCompte.html',
    '/Pages/CompteConnexion.html', '/Pages/CompteInscription.html',
    '/CSS/shared.css', '/CSS/home.css', '/CSS/map.css', '/CSS/mapFavoris.css', '/CSS/account.css',
    '/CSS/auth.css', '/CSS/signialisation.css', '/CSS/signalisationExtra.css', '/CSS/pwa.css', '/CSS/responsive.css',
    '/CSS/vendor/leaflet.css', '/CSS/vendor/maplibre-gl.css',
    '/JS/script.js', '/JS/map.js', '/JS/pwa.js', '/JS/utils.js', '/JS/config.js', '/JS/supabase-client.js',
    '/JS/vendor/supabase.js', '/JS/vendor/leaflet.js', '/JS/vendor/maplibre-gl.js', '/JS/vendor/leaflet-maplibre-gl.js',
    '/IMG/logo.png', '/IMG/icons/icon-192.png'
];

self.addEventListener('install', (evenement) => {
    evenement.waitUntil(
        caches.open(VERSION)
            // allSettled : un fichier manquant ne doit pas empêcher l'installation
            .then((cache) => Promise.allSettled(FICHIERS_DE_BASE.map((url) => cache.add(url))))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (evenement) => {
    evenement.waitUntil(
        caches.keys()
            .then((noms) => Promise.all(noms.filter((n) => n !== VERSION).map((n) => caches.delete(n))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (evenement) => {
    const requete = evenement.request;
    const url = new URL(requete.url);

    // Seulement les fichiers du site : Supabase, cartes, etc. passent directement par le réseau
    if (requete.method !== 'GET' || url.origin !== self.location.origin) return;

    if (requete.mode === 'navigate') {
        // Pages : réseau d'abord (toujours à jour), cache si hors connexion
        evenement.respondWith(
            fetch(requete)
                .then((reponse) => {
                    const copie = reponse.clone();
                    caches.open(VERSION).then((cache) => cache.put(requete, copie));
                    return reponse;
                })
                .catch(() => caches.match(requete).then((r) => r || caches.match('/index.html')))
        );
        return;
    }

    // Fichiers CSS / JS / images : on répond avec le cache et on le met à jour en arrière-plan
    evenement.respondWith(
        caches.match(requete).then((enCache) => {
            const reseau = fetch(requete).then((reponse) => {
                if (reponse.ok) {
                    const copie = reponse.clone();
                    caches.open(VERSION).then((cache) => cache.put(requete, copie));
                }
                return reponse;
            }).catch(() => enCache);
            return enCache || reseau;
        })
    );
});

// ---------- Notifications push (envoyées par la fonction Supabase "notify-admins") ----------

self.addEventListener('push', (evenement) => {
    let donnees = {};
    try {
        donnees = evenement.data ? evenement.data.json() : {};
    } catch (erreur) {
        donnees = {};
    }

    evenement.waitUntil(
        self.registration.showNotification(donnees.title || 'Refuge', {
            body: donnees.body || 'Une nouvelle demande attend votre validation.',
            icon: '/IMG/icons/icon-192.png',
            badge: '/IMG/icons/icon-192.png',
            tag: 'nouvelle-demande',   // plusieurs demandes = une seule notification qui se met à jour
            renotify: true,
            data: { url: donnees.url || '/Pages/Demandes.html' }
        })
    );
});

self.addEventListener('notificationclick', (evenement) => {
    evenement.notification.close();
    // Seules les pages du site sont autorisées comme destination
    const destination = new URL(evenement.notification.data?.url || '/Pages/Demandes.html', self.location.origin);
    const url = destination.origin === self.location.origin ? destination.href : `${self.location.origin}/`;

    evenement.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((fenetres) => {
            const ouverte = fenetres.find((f) => f.url === url);
            return ouverte ? ouverte.focus() : self.clients.openWindow(url);
        })
    );
});
