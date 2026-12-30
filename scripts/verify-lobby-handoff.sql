-- =====================================================================
-- PartyBox — Verifikation: Anmelden in der Lobby (begin/finish_lobby_handoff)
-- Laeuft in EINER Transaktion mit ROLLBACK am Ende.
-- =====================================================================
begin;

insert into auth.users (id, instance_id, aud, role, created_at, updated_at, is_anonymous, raw_user_meta_data)
select ('0d00000' || n || '-0000-4000-8000-00000000000' || n)::uuid, '00000000-0000-0000-0000-000000000000',
       'authenticated', 'authenticated', now(), now(), n <> 2, '{"display_name":"Test"}'::jsonb
  from generate_series(1, 3) n;

-- 1 = Gast und Host, 2 = Account, 3 = Mitspieler
create function pg_temp.act_as(n int, anon boolean) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object(
    'sub', '0d00000' || n || '-0000-4000-8000-00000000000' || n, 'role', 'authenticated', 'is_anonymous', anon)::text, true);
$$;

do $$
declare
  guest   constant uuid := '0d000001-0000-4000-8000-000000000001';
  account constant uuid := '0d000002-0000-4000-8000-000000000002';
  v_lobby uuid; v_code text; v_old uuid; v_token uuid; v_msg text;
  m public.lobby_members%rowtype;
begin
  perform pg_temp.act_as(1, true);
  assert public.begin_lobby_handoff() is null, '01: ohne Lobby kein Token';
  select r ->> 'lobby_id', r ->> 'code' into v_lobby, v_code from public.create_lobby('Mein Nick') r;
  update public.lobby_members set score = 7 where lobby_id = v_lobby;

  perform pg_temp.act_as(3, true);
  perform public.join_lobby(v_code, 'Mitspieler');

  -- Der Account sitzt noch in einer anderen Lobby.
  perform pg_temp.act_as(2, false);
  select (r ->> 'lobby_id')::uuid into v_old from public.create_lobby('Anderer Name') r;
  begin
    perform public.begin_lobby_handoff();
    assert false, '02: echter Account darf kein Token holen';
  exception when raise_exception then
    get stacked diagnostics v_msg = message_text;
    assert v_msg = 'NOT_ANONYMOUS', '02: ' || v_msg;
  end;

  perform pg_temp.act_as(1, true);
  perform public.legacy_apply_patch(v_lobby, jsonb_build_object('status', 'GAME_IN_PROGRESS', 'currentGame', 'TABU',
    'gameState', jsonb_build_object('phase', 'SETUP', 'setup', jsonb_build_object('teams', jsonb_build_object('red', jsonb_build_array(guest))))));
  v_token := public.begin_lobby_handoff();
  assert v_token is not null, '03: Token erwartet';

  perform pg_temp.act_as(2, false);
  perform public.finish_lobby_handoff(v_token);

  select * into m from public.lobby_members where lobby_id = v_lobby and user_id = account and left_at is null;
  assert m.score = 7 and m.display_name = 'Mein Nick', '04: Punkte und Nickname bleiben';
  assert not exists (select 1 from public.lobby_members where lobby_id = v_lobby and user_id = guest), '05: kein Gast uebrig';
  assert (select count(*) from public.lobby_members where lobby_id = v_lobby and left_at is null) = 2, '06: weiter zwei Spieler';
  assert (select host_id from public.lobbies where id = v_lobby) = account, '07: Host zieht mit';
  assert (select closed_at from public.lobbies where id = v_old) is not null, '08: alte Lobby des Accounts verlassen';
  assert (select state #>> '{setup,teams,red,0}' from public.games where lobby_id = v_lobby and ended_at is null) = account::text, '09: Spielzustand zieht mit';

  begin
    perform public.finish_lobby_handoff(v_token);
    assert false, '10: Token gilt nur einmal';
  exception when raise_exception then
    get stacked diagnostics v_msg = message_text;
    assert v_msg = 'HANDOFF_INVALID', '10: ' || v_msg;
  end;

  -- Abgelaufenes Token
  perform pg_temp.act_as(3, true);
  v_token := public.begin_lobby_handoff();
  update public.lobby_handoffs set created_at = now() - interval '11 minutes' where token = v_token;
  perform pg_temp.act_as(2, false);
  begin
    perform public.finish_lobby_handoff(v_token);
    assert false, '11: abgelaufenes Token';
  exception when raise_exception then
    get stacked diagnostics v_msg = message_text;
    assert v_msg = 'HANDOFF_INVALID', '11: ' || v_msg;
  end;
end $$;

-- 12: Kein direkter Lesezugriff auf die Tokens.
do $$ begin
  assert not has_table_privilege('authenticated', 'public.lobby_handoffs', 'select'), '12: Tokens lesbar';
  assert not has_function_privilege('anon', 'public.finish_lobby_handoff(uuid)', 'execute'), '12: anon darf ausfuehren';
end $$;

select 'lobby-handoff: alle Pruefungen OK' as ergebnis;
rollback;
