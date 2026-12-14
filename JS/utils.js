import { SUPABASE_URL, IMAGE_TYPES, IMAGE_MAX_OCTETS } from './config.js';

// Neutralise les caractères HTML avant d'insérer un texte dans innerHTML ou un popup.
// À utiliser pour TOUT texte venant de la base ou d'un utilisateur.
export function echapperHTML(texte) {
    return String(texte ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

// N'accepte que les photos hébergées sur NOTRE stockage Supabase (https).
// Évite d'afficher une image venant d'un site tiers (suivi, contenu piégé) saisie dans une demande.
export function urlPhotoSupabase(url) {
    const prefixe = `${SUPABASE_URL}/storage/v1/object/public/`;
    return typeof url === 'string' && url.startsWith(prefixe) ? url : null;
}

// Vérifie une photo avant envoi. Retourne un message d'erreur, ou null si elle est correcte.
export function verifierImage(fichier) {
    if (!fichier) return null;
    if (!IMAGE_TYPES[fichier.type]) return 'Format non accepté : utilisez une image JPEG, PNG ou WebP.';
    if (fichier.size > IMAGE_MAX_OCTETS) {
        return `Photo trop lourde (${(fichier.size / 1048576).toFixed(1)} Mo) : 5 Mo maximum.`;
    }
    return null;
}

// L'extension vient du type réel du fichier, jamais du nom choisi par l'utilisateur.
export function extensionImage(fichier) {
    return IMAGE_TYPES[fichier.type];
}

export function formaterDate(valeur, avecHeure = false) {
    const date = new Date(valeur);
    if (!valeur || Number.isNaN(date.getTime())) return '–';
    return avecHeure ? date.toLocaleString('fr-FR') : date.toLocaleDateString('fr-FR');
}

export function formaterOctets(octets) {
    if (octets == null) return '–';
    const unites = ['o', 'Ko', 'Mo', 'Go', 'To'];
    let valeur = Number(octets);
    let i = 0;
    while (valeur >= 1024 && i < unites.length - 1) {
        valeur /= 1024;
        i++;
    }
    return `${valeur.toFixed(i === 0 ? 0 : 1).replace('.', ',')} ${unites[i]}`;
}

// "1 an", "3 mois", "12 jours"... entre deux dates
export function dureeEcoulee(debut, fin) {
    let annees = fin.getFullYear() - debut.getFullYear();
    let mois = fin.getMonth() - debut.getMonth();
    let jours = fin.getDate() - debut.getDate();

    if (jours < 0) {
        mois--;
        jours += new Date(fin.getFullYear(), fin.getMonth(), 0).getDate(); // jours du mois précédent
    }
    if (mois < 0) {
        annees--;
        mois += 12;
    }

    if (annees >= 1) return `${annees} ${annees > 1 ? 'ans' : 'an'}`;
    if (mois >= 1) return `${mois} mois`;
    if (jours >= 1) return `${jours} ${jours > 1 ? 'jours' : 'jour'}`;
    return "Aujourd'hui";
}
