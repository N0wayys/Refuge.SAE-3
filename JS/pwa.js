import { supabase } from './supabase-client.js';
import { VAPID_PUBLIC_KEY, APK_URL } from './config.js';

const ua = navigator.userAgent;


// ---------- Service worker ----------

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch((erreur) => {
            console.warn('Service worker non enregistré :', erreur);
        });
    });
}

document.addEventListener('DOMContentLoaded', () => {
    afficherInstallation();
    initNotifications();
});
