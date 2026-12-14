// Réglages de l'application, regroupés au même endroit.

export const SUPABASE_URL = 'https://yozuamzdotdtggsdqycq.supabase.co';

// Clé PUBLIQUE (publishable) : elle est faite pour être visible dans le navigateur.
// La vraie protection des données vient des règles RLS de Supabase, pas du secret de cette clé.
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_GTvlbUaX7zWElP3Oy6vlqg_g8092Mfw';

// Photos envoyées par les utilisateurs (avatars, signalements, refuges)
export const STORAGE_BUCKET = 'avatars';
export const IMAGE_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
export const IMAGE_MAX_OCTETS = 5 * 1024 * 1024; // 5 Mo
