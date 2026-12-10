-- Testdaten fuer das LOKALE Supabase (laeuft bei `pnpm db:reset` nach den Migrationen).
-- Nie gegen die Produktion ausfuehren: `supabase db push` spielt seed.sql nicht ein.
--
-- Zwei Konten mit Benutzernamen, die schon befreundet sind (Freundesliste, Einladungen):
--   anna@partybox.local / partybox-demo  ->  Anna#1111
--   ben@partybox.local  / partybox-demo  ->  Ben#2222
-- Alle anderen Spieler entstehen wie in der echten App anonym beim ersten Aufruf.

create extension if not exists pgcrypto with schema extensions;

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  -- GoTrue liest diese Spalten als Text: NULL laesst den Login mit 500 scheitern.
  confirmation_token, recovery_token, email_change_token_new, email_change
)
values
  ('00000000-0000-0000-0000-000000000000', 'a0000000-0000-4000-8000-000000000001',
   'authenticated', 'authenticated', 'anna@partybox.local',
   extensions.crypt('partybox-demo', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"display_name":"Anna"}', now(), now(),
   '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'b0000000-0000-4000-8000-000000000002',
   'authenticated', 'authenticated', 'ben@partybox.local',
   extensions.crypt('partybox-demo', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"display_name":"Ben"}', now(), now(),
   '', '', '', '');

insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at, last_sign_in_at)
select gen_random_uuid(), id, id::text, 'email',
       jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true),
       now(), now(), now()
  from auth.users
 where email like '%@partybox.local';

-- Profile legt der Trigger handle_new_user an; hier nur der feste Benutzername samt Code.
update public.profiles set username = 'Anna', discriminator = '1111'
 where id = 'a0000000-0000-4000-8000-000000000001';
update public.profiles set username = 'Ben', discriminator = '2222'
 where id = 'b0000000-0000-4000-8000-000000000002';

insert into public.friendships (user_low, user_high, requested_by, status, responded_at)
values ('a0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000002',
        'a0000000-0000-4000-8000-000000000001', 'accepted', now());
