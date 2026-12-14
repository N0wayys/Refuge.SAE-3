import { supabase } from './supabase-client.js';

// Limites du plan GRATUIT de Supabase (jauges de la page Stats). À modifier si le plan change.
export const LIMITES = {
    baseDeDonnees: 500 * 1024 * 1024,   // 500 Mo
    stockage: 1024 * 1024 * 1024,       // 1 Go
    utilisateursActifs: 50000           // par mois
};

// Au-delà de ce pourcentage d'une limite, une alerte s'affiche.
export const SEUIL_ALERTE = 0.8;

// Confirme que la personne connectée est administrateur, sinon la renvoie vers l'accueil.
// Ce n'est qu'un confort d'affichage : la vraie protection est côté base (RLS + fonctions SQL réservées aux admins).
export async function exigerAdmin() {
    const { data: { session } } = await supabase.auth.getSession();

    if (!session) {
        window.location.replace('CompteConnexion.html');
        return null;
    }

    const { data: admin, error } = await supabase
        .schema('sae')
        .from('admins')
        .select('user_id')
        .eq('user_id', session.user.id)
        .maybeSingle();

    if (error || !admin) {
        window.location.replace('../index.html');
        return null;
    }

    // La page était masquée pendant la vérification (voir styleAdmin / adminExtra.css)
    document.documentElement.classList.remove('verification-admin');
    // Sur téléphone le menu défile : on amène la page courante en vue
    document.querySelector('.sidebar a.active')?.scrollIntoView({ inline: 'center', block: 'nearest' });
    return session.user;
}
