import { supabase } from './supabase-client.js';
import { echapperHTML, formaterDate } from './utils.js';
import { exigerAdmin } from './admin-common.js';

const conteneur = document.getElementById('utilisateurs');
let utilisateurs = [];

function normaliser(texte) {
    return String(texte ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function afficherTableau(liste) {
    const resume = document.getElementById('utilisateurs-resume');
    const admins = liste.filter((u) => u.is_admin).length;
    resume.textContent = `${liste.length} utilisateur${liste.length > 1 ? 's' : ''} affiché${liste.length > 1 ? 's' : ''}`
        + ` sur ${utilisateurs.length} (dont ${admins} administrateur${admins > 1 ? 's' : ''})`;

    const corps = document.getElementById('utilisateurs-corps');

    if (liste.length === 0) {
        corps.innerHTML = '<tr><td colspan="6">Aucun utilisateur ne correspond à la recherche.</td></tr>';
        return;
    }

    corps.innerHTML = liste.map((u) => `
      <tr>
        <td>${echapperHTML(u.email || '–')}</td>
        <td>${echapperHTML(u.username || '–')}</td>
        <td>${echapperHTML(formaterDate(u.created_at))}</td>
        <td>${echapperHTML(formaterDate(u.last_sign_in_at, true))}</td>
        <td class="col-nombre">${echapperHTML(u.submissions)}</td>
        <td>${u.is_admin ? '<span class="badge-admin">Admin</span>' : 'Utilisateur'}</td>
      </tr>`).join('');
}

document.addEventListener('DOMContentLoaded', async () => {
    if (!(await exigerAdmin())) return;

    const { data, error } = await supabase.schema('sae').rpc('get_admin_users');

    if (error) {
        const manquante = error.code === 'PGRST202' || /could not find the function/i.test(error.message);
        conteneur.innerHTML = `<div class="stats-erreur"><strong>Impossible de charger les utilisateurs</strong><br>${
            echapperHTML(manquante
                ? 'La fonction SQL sae.get_admin_users() n’est pas installée : exécutez SQL/supabase_setup.sql dans Supabase.'
                : error.message)}</div>`;
        return;
    }

    utilisateurs = Array.isArray(data) ? data : [];

    conteneur.innerHTML = `
      <div class="stats-grille">
        <div class="stat-card"><span class="stat-card-titre">Utilisateurs inscrits</span><strong class="stat-card-valeur">${utilisateurs.length}</strong></div>
      </div>
      <label for="recherche-utilisateur" class="stats-note">Rechercher par email ou nom</label>
      <input id="recherche-utilisateur" class="champ-recherche-admin" type="search" placeholder="Rechercher…" autocomplete="off">
      <p id="utilisateurs-resume" class="stats-note" aria-live="polite"></p>
      <div class="tableau-defilant">
        <table class="table-admin">
          <thead>
            <tr><th>Email</th><th>Nom</th><th>Inscription</th><th>Dernière connexion</th><th>Signalements</th><th>Rôle</th></tr>
          </thead>
          <tbody id="utilisateurs-corps"></tbody>
        </table>
      </div>`;

    afficherTableau(utilisateurs);

    document.getElementById('recherche-utilisateur').addEventListener('input', (e) => {
        const requete = normaliser(e.target.value.trim());
        afficherTableau(utilisateurs.filter((u) =>
            normaliser(`${u.email} ${u.username}`).includes(requete)));
    });
});
