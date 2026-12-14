import { supabase } from './supabase-client.js';
import { exigerAdmin, LIMITES, SEUIL_ALERTE } from './admin-common.js';

// Remplit un élément de la page (sans rien casser s'il n'existe pas).
function remplir(id, valeur) {
    const element = document.getElementById(id);
    if (element) element.textContent = valeur ?? '–';
}

function afficherBadge(id, texte) {
    const badge = document.getElementById(id);
    if (!badge) return;
    badge.textContent = texte;
    badge.hidden = false;
}

async function chargerResume() {
    const { data, error } = await supabase.schema('sae').rpc('get_admin_stats');

    if (error) {
        console.warn('Résumé admin indisponible :', error.message);
        ['kpi-users', 'kpi-pending', 'kpi-shelters', 'kpi-fires'].forEach((id) => remplir(id, '–'));
        document.getElementById('admin-note').hidden = false;
        return;
    }

    remplir('kpi-users', data.users.total);
    remplir('kpi-users-detail', `+${data.users.new_7d} cette semaine`);
    remplir('kpi-pending', data.submissions.pending);
    remplir('kpi-pending-detail', `${data.submissions.total} demande${data.submissions.total > 1 ? 's' : ''} au total`);
    remplir('kpi-shelters', data.map.shelters);
    remplir('kpi-fires', data.map.fires);

    // Badge "N en attente" sur la carte Demandes
    if (data.submissions.pending > 0) {
        afficherBadge('badge-demandes', `${data.submissions.pending} en attente`);
    }

    // Badge d'alerte sur la carte Stats si un quota Supabase approche de sa limite
    const ratios = [
        data.database.bytes / LIMITES.baseDeDonnees,
        data.storage.bytes != null ? data.storage.bytes / LIMITES.stockage : 0,
        data.users.active_30d / LIMITES.utilisateursActifs
    ];
    if (Math.max(...ratios) >= SEUIL_ALERTE) {
        afficherBadge('badge-stats', '⚠ Quota proche de la limite');
    }
}

document.addEventListener('DOMContentLoaded', async () => {
    if (await exigerAdmin()) await chargerResume();
});
