import { supabase } from './supabase-client.js';
import { echapperHTML, formaterOctets, formaterDate } from './utils.js';
import { exigerAdmin, LIMITES, SEUIL_ALERTE } from './admin-common.js';
// RÉGLAGES
// Worker Cloudflare qui renvoie les statistiques de visites.
const URL_WORKER = 'https://stats.mainnemare-n.workers.dev/';

const conteneur = document.getElementById('stats');
let graphiques = [];
// RÉCUPÉRATION DES DONNÉES
async function chargerSupabase() {
    const { data, error } = await supabase.schema('sae').rpc('get_admin_stats');
    if (error) throw error;
    return data;
}

async function chargerCloudflare() {
    const reponse = await fetch(URL_WORKER);
    if (!reponse.ok) throw new Error(`Le Worker a répondu ${reponse.status}`);

    const json = await reponse.json();
    if (json.errors?.length) throw new Error(json.errors[0].message);

    const groupes = json?.data?.viewer?.accounts?.[0]?.rumPageloadEventsAdaptiveGroups;
    if (!Array.isArray(groupes)) throw new Error('Réponse Cloudflare inattendue');

    let pagesVues = 0;
    let visites = 0;
    groupes.forEach((g) => {
        pagesVues += g.count || 0;
        visites += g.sum?.visits || 0;
    });

    // Courbe par jour, seulement si la requête du Worker renvoie une dimension de date.
    const cleDate = Object.keys(groupes[0]?.dimensions ?? {}).find((k) => /date|time/i.test(k));
    let serie = null;

    if (cleDate) {
        const parJour = new Map();
        groupes.forEach((g) => {
            const jour = String(g.dimensions[cleDate]).slice(0, 10);
            const ligne = parJour.get(jour) ?? { pagesVues: 0, visites: 0 };
            ligne.pagesVues += g.count || 0;
            ligne.visites += g.sum?.visits || 0;
            parJour.set(jour, ligne);
        });
        serie = [...parJour.entries()].sort(([a], [b]) => a.localeCompare(b));
    }

    return { pagesVues, visites, serie };
}
// CONSTRUCTION DE LA PAGE
function carteChiffre(titre, valeur, detail = '') {
    return `
      <div class="stat-card">
        <span class="stat-card-titre">${echapperHTML(titre)}</span>
        <strong class="stat-card-valeur">${echapperHTML(valeur ?? '–')}</strong>
        ${detail ? `<span class="stat-card-detail">${echapperHTML(detail)}</span>` : ''}
      </div>`;
}

function jauge(nom, utilise, limite, afficher) {
    if (utilise == null) {
        return `<div class="quota"><div class="quota-entete"><span>${echapperHTML(nom)}</span><span>Indisponible</span></div></div>`;
    }
    const ratio = utilise / limite;
    const etat = ratio >= 0.9 ? 'danger' : ratio >= SEUIL_ALERTE ? 'attention' : 'ok';
    return `
      <div class="quota" data-etat="${etat}">
        <div class="quota-entete">
          <span>${echapperHTML(nom)}</span>
          <span>${echapperHTML(afficher(utilise))} / ${echapperHTML(afficher(limite))} (${(ratio * 100).toFixed(1).replace('.', ',')} %)</span>
        </div>
        <div class="quota-barre" role="progressbar" aria-valuemin="0" aria-valuemax="100"
             aria-valuenow="${Math.round(Math.min(ratio, 1) * 100)}" aria-label="${echapperHTML(nom)}">
          <div class="quota-remplissage" style="width:${Math.min(ratio, 1) * 100}%"></div>
        </div>
      </div>`;
}

function messageErreurSupabase(erreur) {
    const message = String(erreur?.message ?? erreur);
    if (erreur?.code === 'PGRST202' || /could not find the function/i.test(message)) {
        return 'La fonction SQL sae.get_admin_stats() n’est pas installée : exécutez SQL/supabase_setup.sql dans Supabase.';
    }
    if (erreur?.code === '42501' || /forbidden/i.test(message)) {
        return 'Accès réservé aux administrateurs.';
    }
    return message;
}

function blocErreur(titre, message) {
    return `<div class="stats-erreur"><strong>${echapperHTML(titre)}</strong><br>${echapperHTML(message)}</div>`;
}

function creerGraphique(id, config) {
    const canvas = document.getElementById(id);
    if (!canvas || typeof Chart === 'undefined') return;
    graphiques.push(new Chart(canvas, config));
}

const COULEURS = { orange: '#ff6b2c', vert: '#4caf7d', jaune: '#f5b301', rouge: '#e5484d', bleu: '#4c8dff', gris: '#8a948f' };

function optionsAxes() {
    return {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
            x: { grid: { display: false } },
            y: { beginAtZero: true, ticks: { precision: 0 } }
        }
    };
}

function libelleJour(iso) {
    const [, mois, jour] = String(iso).slice(0, 10).split('-');
    return `${jour}/${mois}`;
}

function dessinerGraphiquesSupabase(s) {
    const inscriptions = s.users.signups_by_day;
    creerGraphique('graph-inscriptions', {
        type: 'bar',
        data: {
            labels: inscriptions.map((j) => libelleJour(j.day)),
            datasets: [{ label: 'Inscriptions', data: inscriptions.map((j) => j.count), backgroundColor: COULEURS.orange }]
        },
        options: optionsAxes()
    });

    const demandes = s.submissions.by_day;
    creerGraphique('graph-demandes-jour', {
        type: 'line',
        data: {
            labels: demandes.map((j) => libelleJour(j.day)),
            datasets: [{ label: 'Demandes', data: demandes.map((j) => j.count), borderColor: COULEURS.bleu, backgroundColor: 'rgba(76,141,255,.2)', fill: true, tension: 0.3 }]
        },
        options: optionsAxes()
    });

    const camembert = { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } };

    creerGraphique('graph-statuts', {
        type: 'doughnut',
        data: {
            labels: ['En attente', 'Acceptées', 'Refusées'],
            datasets: [{ data: [s.submissions.pending, s.submissions.approved, s.submissions.rejected], backgroundColor: [COULEURS.jaune, COULEURS.vert, COULEURS.rouge], borderWidth: 0 }]
        },
        options: camembert
    });

    creerGraphique('graph-types', {
        type: 'doughnut',
        data: {
            labels: ['Feux / incidents', 'Refuges'],
            datasets: [{ data: [s.submissions.feu, s.submissions.refuge], backgroundColor: [COULEURS.orange, COULEURS.vert], borderWidth: 0 }]
        },
        options: camembert
    });
}

function sectionSupabase(s) {
    const alertes = [];
    const verifier = (nom, utilise, limite) => {
        if (utilise != null && utilise / limite >= SEUIL_ALERTE) {
            alertes.push(`${nom} : ${(utilise / limite * 100).toFixed(0)} % de la limite`);
        }
    };
    verifier('Base de données', s.database.bytes, LIMITES.baseDeDonnees);
    verifier('Stockage de fichiers', s.storage.bytes, LIMITES.stockage);
    verifier('Utilisateurs actifs', s.users.active_30d, LIMITES.utilisateursActifs);

    return `
      ${alertes.length ? `<div class="stats-alerte" role="alert">⚠ Quota Supabase proche de la limite — ${alertes.map(echapperHTML).join(' · ')}</div>` : ''}

      <h3>Utilisateurs et demandes</h3>
      <div class="stats-grille">
        ${carteChiffre('Utilisateurs inscrits', s.users.total)}
        ${carteChiffre('Nouveaux (7 jours)', s.users.new_7d, `${s.users.new_30d} sur 30 jours`)}
        ${carteChiffre('Actifs (30 jours)', s.users.active_30d)}
        ${carteChiffre('Demandes reçues', s.submissions.total, `${s.submissions.feu} feux · ${s.submissions.refuge} refuges`)}
        ${carteChiffre('En attente', s.submissions.pending)}
        ${carteChiffre('Centres sur la carte', s.map.shelters)}
        ${carteChiffre('Feux sur la carte', s.map.fires)}
      </div>

      <div class="stats-graphiques">
        <div class="graphique-carte"><h4>Inscriptions par jour (30 jours)</h4><div class="graphique-zone"><canvas id="graph-inscriptions"></canvas></div></div>
        <div class="graphique-carte"><h4>Demandes par jour (30 jours)</h4><div class="graphique-zone"><canvas id="graph-demandes-jour"></canvas></div></div>
        <div class="graphique-carte"><h4>Demandes par statut</h4><div class="graphique-zone"><canvas id="graph-statuts"></canvas></div></div>
        <div class="graphique-carte"><h4>Demandes par type</h4><div class="graphique-zone"><canvas id="graph-types"></canvas></div></div>
      </div>

      <h3>Quotas Supabase (plan gratuit)</h3>
      <div class="quotas">
        ${jauge('Base de données', s.database.bytes, LIMITES.baseDeDonnees, formaterOctets)}
        ${jauge('Stockage de fichiers', s.storage.bytes, LIMITES.stockage, formaterOctets)}
        ${jauge('Utilisateurs actifs (30 j)', s.users.active_30d, LIMITES.utilisateursActifs, (n) => n.toLocaleString('fr-FR'))}
      </div>
      <p class="stats-note">
        Non mesurable ici : le trafic sortant (5 Go/mois) et les appels de fonctions.
        Consultez <strong>Supabase › Settings › Usage</strong> pour ceux-là.
        Données générées le ${echapperHTML(formaterDate(s.generated_at, true))}.
      </p>`;
}

function sectionCloudflare(c) {
    return `
      <h3>Fréquentation du site (Cloudflare)</h3>
      <div class="stats-grille">
        ${carteChiffre('Pages vues', c.pagesVues.toLocaleString('fr-FR'))}
        ${carteChiffre('Visites', c.visites.toLocaleString('fr-FR'))}
      </div>
      ${c.serie
        ? `<div class="stats-graphiques"><div class="graphique-carte graphique-large"><h4>Pages vues et visites par jour</h4><div class="graphique-zone"><canvas id="graph-cloudflare"></canvas></div></div></div>`
        : `<p class="stats-note">Seuls les totaux sont affichés : la requête du Worker ne renvoie pas de dimension de date.</p>`}
      <p class="stats-note">
        Cloudflare Web Analytics n’a pas de quota. Le plan gratuit des Workers autorise 100 000 requêtes par jour ;
        cette consommation n’est pas renvoyée par le Worker actuel (voir <strong>Cloudflare › Workers › Metrics</strong>).
      </p>`;
}

function dessinerGraphiqueCloudflare(c) {
    if (!c.serie) return;
    creerGraphique('graph-cloudflare', {
        type: 'line',
        data: {
            labels: c.serie.map(([jour]) => libelleJour(jour)),
            datasets: [
                { label: 'Pages vues', data: c.serie.map(([, v]) => v.pagesVues), borderColor: COULEURS.orange, backgroundColor: 'rgba(255,107,44,.15)', fill: true, tension: 0.3 },
                { label: 'Visites', data: c.serie.map(([, v]) => v.visites), borderColor: COULEURS.vert, tension: 0.3 }
            ]
        },
        options: { ...optionsAxes(), plugins: { legend: { display: true, position: 'bottom' } } }
    });
}
// AFFICHAGE
async function afficher() {
    graphiques.forEach((g) => g.destroy());
    graphiques = [];
    conteneur.innerHTML = '<p>Chargement des statistiques…</p>';

    if (typeof Chart !== 'undefined') {
        Chart.defaults.color = '#cfd8d2';
        Chart.defaults.borderColor = 'rgba(255,255,255,.08)';
    }

    const [supa, cloud] = await Promise.allSettled([chargerSupabase(), chargerCloudflare()]);

    let html = `<div class="stats-actions"><button type="button" id="btn-actualiser" class="stats-bouton">↻ Actualiser</button></div>`;

    html += supa.status === 'fulfilled'
        ? sectionSupabase(supa.value)
        : blocErreur('Statistiques Supabase indisponibles', messageErreurSupabase(supa.reason));

    html += cloud.status === 'fulfilled'
        ? sectionCloudflare(cloud.value)
        : blocErreur('Statistiques Cloudflare indisponibles', cloud.reason?.message ?? String(cloud.reason));

    conteneur.innerHTML = html;
    document.getElementById('btn-actualiser').addEventListener('click', afficher);

    if (supa.status === 'fulfilled') dessinerGraphiquesSupabase(supa.value);
    if (cloud.status === 'fulfilled') dessinerGraphiqueCloudflare(cloud.value);
}

document.addEventListener('DOMContentLoaded', async () => {
    if (!(await exigerAdmin())) return;
    await afficher();
});
