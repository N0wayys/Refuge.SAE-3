import { supabase } from './supabase-client.js';
import { STORAGE_BUCKET } from './config.js';
import { verifierImage, extensionImage, dureeEcoulee, urlPhotoSupabase } from './utils.js';

const MOT_DE_PASSE_MIN = 8;
const page = window.location.pathname.split('/').pop().toLowerCase();
const $ = (id) => document.getElementById(id);

function afficherMessage(element, texte, type) {
    if (!element) return;
    element.textContent = texte;
    element.style.color = type === 'erreur' ? '#ff8a80' : type === 'succes' ? '#7ddc8a' : '';
}

// ---------- Éléments communs à toutes les pages ----------

function initNavigation() {
    const nav = $('gen-nav');
    const menu = $('gen-menu');
    const burger = $('gen-ham');

    if (burger && nav && menu) {
        burger.addEventListener('click', () => {
            const ouvert = menu.classList.toggle('open');
            nav.classList.toggle('mobile-open', ouvert);
            burger.setAttribute('aria-expanded', String(ouvert));
        });
    }

    // Un clic en dehors du menu le referme
    document.addEventListener('click', (e) => {
        if (nav && menu && !nav.contains(e.target) && menu.classList.contains('open')) {
            menu.classList.remove('open');
            nav.classList.remove('mobile-open');
            burger?.setAttribute('aria-expanded', 'false');
        }
    });

    // Le lien "Compte" mène à la connexion quand personne n'est connecté
    document.querySelectorAll('a[href$="NotreCompte.html"]').forEach((lien) => {
        lien.addEventListener('click', async (e) => {
            e.preventDefault();
            const { data: { session } } = await supabase.auth.getSession();
            const dossier = lien.href.replace('NotreCompte.html', '');
            window.location.href = dossier + (session ? 'NotreCompte.html' : 'CompteConnexion.html');
        });
    });
}

function initPiedDePage() {
    const bouton = document.querySelector('.custom-footer .back-to-top');
    if (!bouton) return;

    bouton.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
    window.addEventListener('scroll', () => {
        bouton.classList.toggle('is-hidden', window.scrollY <= 300);
    });
}

// Compte les visiteurs présents en même temps sur le site (canal "présence" de Supabase Realtime)
function initPresence() {
    const salon = supabase.channel('online-users');

    salon.on('presence', { event: 'sync' }, () => {
        const compteur = $('valeur-utilisateurs');
        if (compteur) compteur.textContent = Object.keys(salon.presenceState()).length;
    });

    salon.subscribe(async (statut) => {
        if (statut === 'SUBSCRIBED') await salon.track({ online_at: new Date().toISOString() });
    });
}

// Le logo ramène à l'accueil (simple lien dans le HTML).
// Sur l'accueil, un administrateur est envoyé vers son tableau de bord.
function initLogoAccueil(utilisateur) {
    const logo = $('logo-accueil'); // présent seulement sur index.html
    if (!logo || !utilisateur) return; // visiteur : le lien vers index.html suffit

    // La vérification part dès le chargement de la page : le clic est ensuite immédiat
    const droits = Promise.resolve(
        supabase.schema('sae').from('admins').select('user_id').eq('user_id', utilisateur.id).maybeSingle()
    );

    logo.addEventListener('click', async (e) => {
        e.preventDefault();
        const { data: admin, error } = await droits;
        if (error) console.error('Vérification des droits administrateur :', error);

        if (admin) window.location.href = 'Pages/Admin.html';
        else window.scrollTo({ top: 0, behavior: 'smooth' }); // déjà sur l'accueil
    });
}

// ---------- Connexion / inscription ----------

function initConnexion() {
    const formulaire = $('login-form');
    if (!formulaire) return;

    formulaire.addEventListener('submit', async (e) => {
        e.preventDefault();

        const { error } = await supabase.auth.signInWithPassword({
            email: $('username').value.trim(),
            password: $('password').value
        });

        if (error) {
            // Message volontairement vague : on ne dit pas si c'est l'email ou le mot de passe qui est faux
            alert(error.code === 'email_not_confirmed'
                ? 'Confirmez d’abord votre adresse email grâce au lien reçu par mail.'
                : 'Identifiant ou mot de passe incorrect.');
            return;
        }
        window.location.href = 'NotreCompte.html';
    });

    $('btn-to-register')?.addEventListener('click', () => {
        window.location.href = 'CompteInscription.html';
    });
}

function initInscription() {
    const bouton = document.querySelector('.btn-primary');
    if (!bouton) return;

    bouton.addEventListener('click', async (e) => {
        e.preventDefault();

        const pseudo = $('username').value.trim();
        const email = $('email').value.trim();
        const motDePasse = $('password').value;

        if (!pseudo || !email || !motDePasse) {
            alert('Veuillez remplir tous les champs.');
        } else if (!$('email').checkValidity()) {
            alert('Adresse email invalide.');
        } else if (motDePasse.length < MOT_DE_PASSE_MIN) {
            alert(`Le mot de passe doit contenir au moins ${MOT_DE_PASSE_MIN} caractères.`);
        } else if (motDePasse !== $('password-confirmation').value) {
            alert('Les deux mots de passe ne correspondent pas.');
        } else {
            const { error } = await supabase.auth.signUp({
                email,
                password: motDePasse,
                options: { data: { username: pseudo } }
            });

            if (error) {
                alert("Erreur lors de l'inscription : " + error.message);
                return;
            }
            window.location.href = 'NotreCompte.html';
        }
    });
}

// ---------- Page "Mon compte" ----------

// L'avatar est construit avec le DOM (pas innerHTML) : l'adresse vient d'une donnée modifiable par l'utilisateur
function afficherAvatar(conteneur, url) {
    const photo = urlPhotoSupabase(url);
    if (!photo) return;

    const image = document.createElement('img');
    image.src = photo;
    image.alt = 'Photo de profil';
    image.className = 'avatar-image';
    conteneur.replaceChildren(image);
}

function initAvatar(utilisateur) {
    const conteneur = $('profile-avatar-container');
    const bouton = $('btn-change-avatar');
    const champ = $('avatar-input');
    if (!conteneur || !bouton || !champ) return;

    afficherAvatar(conteneur, utilisateur.user_metadata?.avatar_url);
    bouton.addEventListener('click', () => champ.click());

    champ.addEventListener('change', async () => {
        const fichier = champ.files[0];
        if (!fichier) return;

        const probleme = verifierImage(fichier);
        if (probleme) {
            alert(probleme);
            champ.value = '';
            return;
        }

        try {
            const chemin = `${utilisateur.id}-avatar.${extensionImage(fichier)}`;
            const { error: erreurEnvoi } = await supabase.storage
                .from(STORAGE_BUCKET)
                .upload(chemin, fichier, { upsert: true, contentType: fichier.type });
            if (erreurEnvoi) throw erreurEnvoi;

            const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(chemin);
            // ?t=... force le navigateur à recharger la nouvelle image
            const nouvelleUrl = `${data.publicUrl}?t=${Date.now()}`;

            const { error: erreurProfil } = await supabase.auth.updateUser({ data: { avatar_url: nouvelleUrl } });
            if (erreurProfil) throw erreurProfil;

            afficherAvatar(conteneur, nouvelleUrl);
            alert('Photo de profil mise à jour.');
        } catch (erreur) {
            console.error('Envoi de l’avatar :', erreur);
            alert("Erreur lors de l'envoi de la photo : " + erreur.message);
        }
    });
}

async function initStatistiques(utilisateur) {
    const creation = new Date(utilisateur.created_at);

    $('profile-member-since').textContent = 'Membre depuis le '
        + creation.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
    $('stat-duration').textContent = dureeEcoulee(creation, new Date());

    const { count, error } = await supabase
        .schema('sae')
        .from('pending_submissions')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', utilisateur.id)
        .eq('type', 'feu');

    if (error) console.error('Comptage des feux déclarés :', error);
    $('stat-fires').textContent = error ? '–' : (count ?? 0);
}

function initMotDePasse() {
    const bouton = $('btn-change-password');
    const message = $('password-message');
    if (!bouton) return;

    const erreurs = {
        same_password: "Le nouveau mot de passe doit être différent de l'ancien.",
        weak_password: 'Ce mot de passe est trop faible, essayez-en un plus complexe.',
        reauthentication_needed: 'Par sécurité, reconnectez-vous puis réessayez.'
    };

    bouton.addEventListener('click', async () => {
        const nouveau = $('account-password').value;

        if (nouveau.length < MOT_DE_PASSE_MIN) {
            afficherMessage(message, `Le mot de passe doit contenir au moins ${MOT_DE_PASSE_MIN} caractères.`, 'erreur');
            return;
        }
        if (nouveau !== $('account-password-confirm').value) {
            afficherMessage(message, 'Les deux mots de passe ne correspondent pas.', 'erreur');
            return;
        }

        bouton.disabled = true;
        afficherMessage(message, 'Modification en cours…');
        const { error } = await supabase.auth.updateUser({ password: nouveau });
        bouton.disabled = false;

        if (error) {
            console.error('Changement de mot de passe :', error);
            afficherMessage(message, erreurs[error.code] || 'Erreur : ' + error.message, 'erreur');
            return;
        }

        $('account-password').value = '';
        $('account-password-confirm').value = '';
        afficherMessage(message, 'Mot de passe modifié avec succès.', 'succes');
    });
}

function initEmail(utilisateur) {
    const bouton = $('btn-save-email');
    const champ = $('account-email');
    const message = $('email-message');
    if (!bouton || !champ) return;

    bouton.addEventListener('click', async () => {
        const email = champ.value.trim();

        if (!email || !champ.checkValidity()) {
            afficherMessage(message, 'Adresse email invalide.', 'erreur');
            return;
        }
        if (email === utilisateur.email) {
            afficherMessage(message, 'C’est déjà l’adresse de votre compte.');
            return;
        }

        const { error } = await supabase.auth.updateUser({ email });
        if (error) {
            afficherMessage(message, 'Erreur : ' + error.message, 'erreur');
            return;
        }
        afficherMessage(message, 'Un email de confirmation a été envoyé : cliquez sur le lien pour valider la nouvelle adresse.', 'succes');
    });
}

function initDeconnexion() {
    $('btn-deconnexion')?.addEventListener('click', async (e) => {
        e.preventDefault();
        if (!confirm('Voulez-vous vraiment vous déconnecter ?')) return;

        const { error } = await supabase.auth.signOut();
        if (error) {
            alert('Erreur lors de la déconnexion : ' + error.message);
            return;
        }
        window.location.href = '../index.html';
    });
}

function initCompte(utilisateur) {
    $('profile-title').textContent = utilisateur.user_metadata?.username || utilisateur.email;
    $('account-email').value = utilisateur.email;

    initAvatar(utilisateur);
    initStatistiques(utilisateur);
    initMotDePasse();
    initEmail(utilisateur);
    initDeconnexion();
}

// ---------- Page "Signalement" ----------

function initOnglets() {
    const formulaires = { feu: $('form-feu'), refuge: $('form-refuge') };
    const boutons = { feu: $('btn-tab-feu'), refuge: $('btn-tab-refuge') };

    for (const type of ['feu', 'refuge']) {
        boutons[type].addEventListener('click', () => {
            const autre = type === 'feu' ? 'refuge' : 'feu';
            formulaires[type].style.display = 'block';
            formulaires[autre].style.display = 'none';
            boutons[type].className = `tab-btn active-${type}`;
            boutons[autre].className = 'tab-btn';
        });
    }
}

// Envoie la photo dans le stockage et retourne son adresse publique (ou null s'il n'y a pas de photo).
// Le nom du fichier garde le même format qu'avant ; seule l'extension vient du vrai type de l'image.
async function envoyerPhoto(fichier, prefixe, utilisateur) {
    if (!fichier) return null;

    const chemin = `${prefixe}-${utilisateur.id}-${Date.now()}.${extensionImage(fichier)}`;
    const { error } = await supabase.storage
        .from(STORAGE_BUCKET)
        .upload(chemin, fichier, { contentType: fichier.type });
    if (error) throw error;

    return supabase.storage.from(STORAGE_BUCKET).getPublicUrl(chemin).data.publicUrl;
}

// Enregistre la demande, qu'un administrateur validera ou refusera.
// (le serveur impose lui-même user_id, status et created_at : voir SQL/securite_durcissement.sql)
async function enregistrerDemande(type, payload, utilisateur) {
    const { error } = await supabase.schema('sae').from('pending_submissions').insert([{
        user_id: utilisateur.id,
        created_at: new Date().toISOString(),
        type,
        payload,
        status: 'pending'
    }]);
    if (error) throw error;
}

function brancherFormulaire(formulaire, utilisateur, { prefixePhoto, champPhoto, construirePayload, type, succes, echec }) {
    formulaire.addEventListener('submit', async (e) => {
        e.preventDefault();

        if (!utilisateur) {
            alert('Vous devez être connecté pour envoyer cette demande.');
            window.location.href = 'CompteConnexion.html';
            return;
        }

        const fichier = $(champPhoto)?.files[0];
        const probleme = verifierImage(fichier);
        if (probleme) {
            alert(probleme);
            return;
        }

        const bouton = formulaire.querySelector('[type="submit"]');
        bouton.disabled = true; // évite l'envoi en double
        try {
            const photoUrl = await envoyerPhoto(fichier, prefixePhoto, utilisateur);
            await enregistrerDemande(type, { ...construirePayload(), photoUrl }, utilisateur);
            alert(succes);
            formulaire.reset();
        } catch (erreur) {
            console.error(echec, erreur);
            alert(`${echec} : ${erreur.message}`);
        } finally {
            bouton.disabled = false;
        }
    });
}

function initSignalement(utilisateur) {
    initOnglets();
    if (utilisateur) $('auth-alert').style.display = 'none';

    const valeur = (id) => $(id).value.trim();

    brancherFormulaire($('form-feu'), utilisateur, {
        type: 'feu',
        prefixePhoto: 'signalement',
        champPhoto: 'photo-incident',
        construirePayload: () => ({
            typeIncident: $('type-incident').value,
            niveauUrgence: $('niveau-urgence').value,
            description: valeur('description-incident'),
            // La ville / le lieu est vérifié et localisé par l'administrateur avant publication
            lieuIncident: valeur('lieu-incident')
        }),
        succes: 'Votre signalement a bien été envoyé ! Il est en attente de validation par un administrateur.',
        echec: "Erreur lors de l'envoi du signalement"
    });

    brancherFormulaire($('form-refuge'), utilisateur, {
        type: 'refuge',
        prefixePhoto: 'refuge',
        champPhoto: 'photo-refuge',
        construirePayload: () => ({
            nomRefuge: valeur('nom-refuge'),
            lieuRefuge: valeur('lieu-refuge'),
            envergureRefuge: valeur('envergure-refuge'),
            placesRefuge: valeur('places-refuge'),
            descriptionRefuge: valeur('description-refuge'),
            accessiblePmr: $('refuge-pmr').checked,
            animauxAcceptes: $('refuge-animaux').checked,
            sanitaires: $('refuge-sanitaires').checked,
            restauration: $('refuge-restauration').checked
        }),
        succes: 'Votre demande de refuge a bien été enregistrée ! Elle est en attente de validation par un administrateur.',
        echec: "Erreur lors de l'envoi du refuge"
    });
}

// ---------- Démarrage ----------

document.addEventListener('DOMContentLoaded', async () => {
    initNavigation();
    initPiedDePage();
    initPresence();

    const { data: { session } } = await supabase.auth.getSession();
    const utilisateur = session?.user ?? null;

    initLogoAccueil(utilisateur);

    if (page.includes('compteconnexion')) initConnexion();
    if (page.includes('compteinscription')) initInscription();
    if (page.includes('signalisation')) initSignalement(utilisateur);

    if (page.includes('notrecompte')) {
        if (!utilisateur) {
            window.location.href = 'CompteConnexion.html';
            return;
        }
        initCompte(utilisateur);
    }
});
