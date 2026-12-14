// Fonction serveur Supabase (Edge Function) : envoie une notification aux téléphones des administrateurs
// à chaque nouvelle demande. Elle est appelée par la base de données (trigger SQL), jamais par le site.
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';

Deno.serve(async (requete) => {
  // Seule la base de données connaît ce secret partagé : sans lui, personne ne peut déclencher d'envoi
  const secretAttendu = Deno.env.get('PUSH_WEBHOOK_SECRET');
  if (requete.method !== 'POST' || !secretAttendu || requete.headers.get('x-webhook-secret') !== secretAttendu) {
    return new Response('forbidden', { status: 403 });
  }

  const { type } = await requete.json().catch(() => ({ type: null }));

  webpush.setVapidDetails(
    Deno.env.get('VAPID_SUBJECT') ?? 'mailto:contact@refuge.fr',
    Deno.env.get('VAPID_PUBLIC_KEY')!,
    Deno.env.get('VAPID_PRIVATE_KEY')!,
  );

  // La clé "service" reste ici, côté serveur : elle ne doit JAMAIS apparaître dans le code du site
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

  const { data: appareils, error } = await supabase.schema('sae').from('push_subscriptions').select('endpoint, p256dh, auth');
  if (error) return new Response(error.message, { status: 500 });

  // Le message ne contient aucune donnée personnelle
  const message = JSON.stringify({
    title: 'Nouvelle demande',
    body: type === 'feu' ? 'Un signalement de feu attend votre validation.' : 'Un refuge attend votre validation.',
    url: '/Pages/Demandes.html',
  });

  const resultats = await Promise.allSettled(
    (appareils ?? []).map((a) =>
      webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, message, { TTL: 3600 })
    ),
  );

  // 404 / 410 = téléphone désinscrit : on le retire de la base
  const expires = (appareils ?? [])
    .filter((_, i) => resultats[i].status === 'rejected' && [404, 410].includes((resultats[i] as PromiseRejectedResult).reason?.statusCode))
    .map((a) => a.endpoint);
  if (expires.length > 0) {
    await supabase.schema('sae').from('push_subscriptions').delete().in('endpoint', expires);
  }

  return new Response(
    JSON.stringify({ envoyees: resultats.filter((r) => r.status === 'fulfilled').length, expirees: expires.length }),
    { headers: { 'Content-Type': 'application/json' } },
  );
});
