-- =====================================================================
-- PartyBox — Verifikation: Anmelden mit Google ohne Konto-Uebernahme.
-- Spielt nach, was GoTrue beim Verknuepfen in auth.identities schreibt.
-- Laeuft in EINER Transaktion mit ROLLBACK am Ende.
-- =====================================================================
begin;

-- 1 = Account mit fremder Gmail-Adresse, 2 = Gast, 3 = neu ueber Google, 4 = Google-Account
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, is_anonymous)
select ('0f00000' || n || '-0000-4000-8000-00000000000' || n)::uuid, '00000000-0000-0000-0000-000000000000',
       'authenticated', 'authenticated',
       case when n <> 2 then 'google-' || n || '@example.org' end,
       case when n = 1 then extensions.crypt('geheim', extensions.gen_salt('bf', 4)) end,
       now(), now(), now(), n = 2
  from generate_series(1, 4) n;

create function pg_temp.uid(n int) returns uuid language sql as $$
  select ('0f00000' || n || '-0000-4000-8000-00000000000' || n)::uuid $$;
create function pg_temp.add_identity(n int, p_provider text, p_sub text) returns void language sql as $$
  insert into auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at)
  values (gen_random_uuid(), pg_temp.uid(n), p_sub, p_provider,
          jsonb_build_object('sub', p_sub, 'email', 'google-' || n || '@example.org'), now(), now()) $$;
create function pg_temp.new_session(n int) returns void language plpgsql as $$
declare v_session uuid := gen_random_uuid();
begin
  insert into auth.sessions (id, user_id, created_at, updated_at) values (v_session, pg_temp.uid(n), now(), now());
  perform set_config('request.jwt.claims',
    json_build_object('sub', pg_temp.uid(n), 'role', 'authenticated', 'session_id', v_session)::text, true);
end $$;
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
declare v_msg text;
begin
  perform pg_temp.add_identity(1, 'email', pg_temp.uid(1)::text);
  perform pg_temp.new_session(1);
  v_msg := pg_temp.error_of($q$select pg_temp.add_identity(1, 'google', 'g-1')$q$);
  assert v_msg = 'ACCOUNT_EXISTS', '01 Google haengt sich an einen fremden Account: ' || v_msg;
  delete from auth.identities where user_id = pg_temp.uid(1);
  v_msg := pg_temp.error_of($q$select pg_temp.add_identity(1, 'google', 'g-1')$q$);
  assert v_msg = 'ACCOUNT_EXISTS', '02 auch ein Passwort allein zaehlt: ' || v_msg;
  assert exists (select 1 from auth.sessions where user_id = pg_temp.uid(1)), '03 Sitzung des Accounts bleibt';

  -- Gast: gleiche auth.uid(), aber jede Sitzung von vor dem Verknuepfen endet.
  perform pg_temp.new_session(2);
  perform pg_temp.add_identity(2, 'google', 'g-2');
  update auth.users set is_anonymous = false where id = pg_temp.uid(2);
  assert not exists (select 1 from auth.sessions where user_id = pg_temp.uid(2)), '04 alte Gast-Sitzung lebt noch';
  v_msg := pg_temp.error_of($q$select public.set_account_email('angreifer@example.org')$q$);
  assert v_msg = 'NOT_AUTHENTICATED', '05 altes Token aendert die E-Mail: ' || v_msg;
  perform pg_temp.new_session(2);
  assert public.set_account_email('neu@example.org') = 'neu@example.org', '06 neue Sitzung darf';

  perform pg_temp.add_identity(3, 'google', 'g-3');
  assert exists (select 1 from auth.identities where user_id = pg_temp.uid(3)), '07 neuer Google-Account';
  perform pg_temp.add_identity(4, 'google', 'g-4');
  v_msg := pg_temp.error_of($q$select pg_temp.add_identity(4, 'google', 'g-5')$q$);
  assert v_msg = 'ACCOUNT_EXISTS', '08 zweites Google-Konto am selben Account: ' || v_msg;
  -- Passwort nachtragen (ueber "Passwort vergessen") bleibt moeglich.
  perform pg_temp.add_identity(4, 'email', pg_temp.uid(4)::text);
end $$;

select 'google-login: alle Pruefungen OK' as ergebnis;
rollback;
