-- Run once in the Supabase SQL editor after the app is deployed.
-- First store the two values (replace the placeholders; do not commit them):
--   select vault.create_secret('https://YOUR-APP.vercel.app', 'app_url');
--   select vault.create_secret('YOUR_CRON_SECRET', 'cron_secret');
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'eventry-dispatch',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'app_url') || '/api/cron/dispatch',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')
    )
  );
  $$
);
