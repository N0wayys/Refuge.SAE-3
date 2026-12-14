// Réglages de l'application, regroupés au même endroit.

export const SUPABASE_URL = 'https://yozuamzdotdtggsdqycq.supabase.co';

// Clé PUBLIQUE (publishable) : elle est faite pour être visible dans le navigateur.
// La vraie protection des données vient des règles RLS de Supabase, pas du secret de cette clé.
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_GTvlbUaX7zWElP3Oy6vlqg_g8092Mfw';

// Photos envoyées par les utilisateurs (avatars, signalements, refuges)
export const STORAGE_BUCKET = 'avatars';
export const IMAGE_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
export const IMAGE_MAX_OCTETS = 5 * 1024 * 1024; // 5 Mo

// Notifications push des administrateurs : clé PUBLIQUE VAPID (voir docs/NOTIFICATIONS.md).
// Laisser vide tant que les notifications ne sont pas configurées.
export const VAPID_PUBLIC_KEY = '';

// Lien de téléchargement de l'APK Android (voir docs/APPLICATION_MOBILE.md).
// Laisser vide tant que l'APK n'existe pas : le bouton propose alors l'installation directe.
export const APK_URL = '';
