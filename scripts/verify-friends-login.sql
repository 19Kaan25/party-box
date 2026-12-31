-- =====================================================================
-- PartyBox — Verifikation: Einladung erneuern, zuletzt gespielt,
-- Anmelden mit Name#1234, E-Mail nachtragen.
-- Laeuft in EINER Transaktion mit ROLLBACK am Ende.
-- =====================================================================
begin;

-- 1, 2, 3 = Accounts, 4 = Gast
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, created_at, updated_at, is_anonymous, raw_user_meta_data)
select ('0e00000' || n || '-0000-4000-8000-00000000000' || n)::uuid, '00000000-0000-0000-0000-000000000000',
       'authenticated', 'authenticated',
       case when n < 4 then 'verify-' || n || '@konto.partybox.local' end,
       case when n < 4 then extensions.crypt('richtig' || n, extensions.gen_salt('bf', 4)) end,
       now(), now(), n = 4, '{"display_name":"Test"}'::jsonb
  from generate_series(1, 4) n;
insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at)
select gen_random_uuid(), id, id::text, 'email', jsonb_build_object('sub', id::text, 'email', email), now(), now()
  from auth.users where email like 'verify-%@konto.partybox.local';
insert into auth.sessions (id, user_id, created_at, updated_at)   -- set_account_email verlangt eine lebende Sitzung
select id, id, now(), now() from auth.users where id::text like '0e00000%';
update public.profiles set username = 'Verify', discriminator = '000' || right(id::text, 1)
 where id::text like '0e00000%';

create function pg_temp.uid(n int) returns uuid language sql as $$
  select ('0e00000' || n || '-0000-4000-8000-00000000000' || n)::uuid $$;
create function pg_temp.act_as(n int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated', 'session_id', pg_temp.uid(n))::text, true) $$;
create function pg_temp.error_of(stmt text) returns text language plpgsql as $$
declare v_msg text;
begin
  execute stmt;
  return 'kein Fehler';
exception when others then
  get stacked diagnostics v_msg = message_text;
  return v_msg;
end $$;

do $$
declare
  v_lobby uuid; v_code text; v_msg text; v_ids uuid[];
begin
  -- Einladung: 1 und 2 sitzen zusammen, 3 ist mit beiden befreundet.
  insert into public.friendships (user_low, user_high, requested_by, status)
  values (pg_temp.uid(1), pg_temp.uid(3), pg_temp.uid(1), 'accepted'),
         (pg_temp.uid(2), pg_temp.uid(3), pg_temp.uid(2), 'accepted');
  perform pg_temp.act_as(1);
  select r ->> 'lobby_id', r ->> 'code' into v_lobby, v_code from public.create_lobby('Eins') r;
  perform pg_temp.act_as(2);
  perform public.join_lobby(v_code, 'Zwei');
  perform pg_temp.act_as(4);
  perform public.join_lobby(v_code, 'Gast');

  -- Online-Status: ohne Herzschlag nach 90 Sekunden offline, "zuletzt online" bleibt, "in Lobby" faellt weg.
  perform pg_temp.act_as(1);
  perform public.touch_presence(v_lobby);
  perform pg_temp.act_as(3);
  update public.user_status set last_seen_at = now() - interval '89 seconds' where user_id = pg_temp.uid(1);
  assert (select f.online and f.in_lobby from public.list_friends() f where f.id = pg_temp.uid(1)), '00a nach 89 s noch online';
  update public.user_status set last_seen_at = now() - interval '91 seconds' where user_id = pg_temp.uid(1);
  assert (select not f.online and not f.in_lobby and f.last_seen_at is not null
            from public.list_friends() f where f.id = pg_temp.uid(1)), '00b nach 91 s offline';

  perform pg_temp.act_as(1);
  perform public.invite_friend_to_lobby(v_lobby, pg_temp.uid(3));
  v_msg := pg_temp.error_of(format('select public.invite_friend_to_lobby(%L, %L)', v_lobby, pg_temp.uid(3)));
  assert v_msg = 'ALREADY_INVITED', '01 eigene zweite Einladung: ' || v_msg;
  perform pg_temp.act_as(2);
  perform public.invite_friend_to_lobby(v_lobby, pg_temp.uid(3));
  assert (select from_user from public.lobby_invites where lobby_id = v_lobby and to_user = pg_temp.uid(3)) = pg_temp.uid(2),
    '02 fremde Einladung wird uebernommen';
  update public.lobby_invites set created_at = now() - interval '11 seconds' where lobby_id = v_lobby;
  perform public.invite_friend_to_lobby(v_lobby, pg_temp.uid(3));
  assert (select created_at from public.lobby_invites where lobby_id = v_lobby) = now(), '03 nach 10 Sekunden erneut';
  -- Abgelehnt: sofort wieder.
  perform pg_temp.act_as(3);
  perform public.decline_invite((select id from public.lobby_invites where lobby_id = v_lobby));
  perform pg_temp.act_as(2);
  perform public.invite_friend_to_lobby(v_lobby, pg_temp.uid(3));

  -- Beitrittsanfrage: dieselbe Sperre, eine andere Person in der Lobby geht sofort.
  perform pg_temp.act_as(3);
  perform public.request_to_join_lobby(pg_temp.uid(1));
  v_msg := pg_temp.error_of(format('select public.request_to_join_lobby(%L)', pg_temp.uid(1)));
  assert v_msg = 'ALREADY_REQUESTED', '03a: ' || v_msg;
  perform public.request_to_join_lobby(pg_temp.uid(2));
  assert (select to_user from public.lobby_join_requests where from_user = pg_temp.uid(3)) = pg_temp.uid(2), '03b Anfrage wandert mit';
  update public.lobby_join_requests set created_at = now() - interval '11 seconds' where from_user = pg_temp.uid(3);
  perform public.request_to_join_lobby(pg_temp.uid(2));

  -- Zuletzt gespielt. joined_at auseinanderziehen, in einer Transaktion steht now() still.
  update public.lobby_members set joined_at = now() - interval '1 hour' where lobby_id = v_lobby;
  perform pg_temp.act_as(1);
  select array_agg(id) into v_ids from public.list_recent_players();
  assert v_ids = array[pg_temp.uid(2)], '04 nur der andere Account, kein Gast: ' || coalesce(v_ids::text, 'leer');
  insert into public.friendships (user_low, user_high, requested_by) values (pg_temp.uid(1), pg_temp.uid(2), pg_temp.uid(1));
  assert not exists (select 1 from public.list_recent_players()), '05 offene Anfrage blendet aus';
  delete from public.friendships where user_low = pg_temp.uid(1) and user_high = pg_temp.uid(2);
  update public.lobby_members set joined_at = now() - interval '50 days', left_at = now() - interval '40 days'
   where lobby_id = v_lobby and user_id = pg_temp.uid(2);
  assert not exists (select 1 from public.list_recent_players()), '06 aelter als 30 Tage';

  -- Anmelden per Name, als Gast wie in der App
  perform pg_temp.act_as(4);
  assert public.login_email('verify', '0001', 'richtig1') = 'verify-1@konto.partybox.local', '07 richtiges Passwort';
  assert public.login_email('Verify', '0001', 'falsch') is null, '08 falsches Passwort';
  assert public.login_email('Niemand', '0001', 'x') is null, '09 unbekannter Name';
  assert public.login_email('Verify', '0004', '') is null, '10 Gast ohne Passwort';
  for i in 2..10 loop perform public.login_email('Verify', '0001', 'falsch'); end loop;
  v_msg := pg_temp.error_of($q$select public.login_email('Verify', '0001', 'richtig1')$q$);
  assert v_msg = 'TOO_MANY_ATTEMPTS', '11 Sperre nach 10 Fehlversuchen: ' || v_msg;
  update public.login_attempts set since = now() - interval '16 minutes';
  assert public.login_email('Verify', '0001', 'richtig1') is not null, '12 Sperre laeuft ab';

  -- E-Mail nachtragen
  v_msg := pg_temp.error_of($q$select public.set_account_email('gast@example.org')$q$);
  assert v_msg = 'NO_ACCOUNT', '13 Gast: ' || v_msg;
  perform pg_temp.act_as(1);
  assert public.set_account_email(' Eins@Example.org ') = 'eins@example.org', '14 kleingeschrieben';
  assert (select email from auth.identities where user_id = pg_temp.uid(1)) = 'eins@example.org', '15 Identitaet zieht mit';
  assert public.login_email('Verify', '0001', 'richtig1') = 'eins@example.org', '16 Name-Login geht weiter';
  v_msg := pg_temp.error_of($q$select public.set_account_email('kein-at')$q$);
  assert v_msg = 'EMAIL_INVALID', '17: ' || v_msg;
  perform pg_temp.act_as(2);
  v_msg := pg_temp.error_of($q$select public.set_account_email('eins@example.org')$q$);
  assert v_msg = 'EMAIL_TAKEN', '18: ' || v_msg;

  -- E-Mail entfernen
  perform pg_temp.act_as(1);
  assert public.set_account_email('') = pg_temp.uid(1) || '@konto.partybox.local', '21 leer entfernt';
  assert (select email from auth.identities where user_id = pg_temp.uid(1)) = pg_temp.uid(1) || '@konto.partybox.local', '22 Identitaet zieht mit';
  assert public.login_email('Verify', '0001', 'richtig1') = pg_temp.uid(1) || '@konto.partybox.local', '23 Name-Login geht weiter';

  -- "in Lobby" faellt mit dem Austritt weg, ohne auf den naechsten Herzschlag zu warten.
  perform public.touch_presence(v_lobby);
  perform pg_temp.act_as(3);
  assert (select in_lobby from public.list_friends() where id = pg_temp.uid(1)), '24 Freund ist in einer Lobby';
  perform pg_temp.act_as(1);
  perform public.leave_lobby(v_lobby);
  perform pg_temp.act_as(3);
  assert (select online and not in_lobby from public.list_friends() where id = pg_temp.uid(1)), '25 im Hauptmenue: online, nicht in Lobby';

  assert not has_function_privilege('anon', 'public.login_email(text, text, text)', 'execute'), '19 anon';
  assert not has_table_privilege('authenticated', 'public.login_attempts', 'select'), '20 Tabelle lesbar';
end $$;

select 'friends-login: alle Pruefungen OK' as ergebnis;
rollback;
