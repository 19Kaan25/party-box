-- =====================================================================
-- Anmelden in der Lobby: Platz, Punkte und Nickname wandern vom Gast auf den Account.
--
-- Registrieren behaelt die auth.uid() und braucht das nicht. Beim Anmelden mit einem
-- bestehenden Account wechselt sie: Der Gast blieb als Karteileiche in der Lobby, die
-- Person selbst flog hinaus.
--
-- Zwei Schritte, weil der Server nur so weiss, dass beide Identitaeten derselben Person
-- gehoeren: Der Gast holt VOR dem Anmelden ein Einmal-Token, der Account loest es DANACH ein.
-- =====================================================================

create table public.lobby_handoffs (
  token      uuid primary key default gen_random_uuid(),
  user_id    uuid not null unique references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

comment on table public.lobby_handoffs is
  'Einmal-Tokens fuer begin/finish_lobby_handoff. Kein direkter Zugriff, nur ueber die RPCs.';

alter table public.lobby_handoffs enable row level security;
revoke all on public.lobby_handoffs from anon, authenticated;

-- ---------------------------------------------------------------------
-- Schritt 1, noch als Gast. null = in keiner Lobby, es gibt nichts mitzunehmen.
-- Nur anonyme Nutzer: ein echter Account darf seinen Platz nicht weiterreichen.
-- ---------------------------------------------------------------------
create or replace function public.begin_lobby_handoff()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_token uuid;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  if not coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'NOT_ANONYMOUS';
  end if;
  if not exists (select 1 from public.lobby_members m
                  where m.user_id = v_uid and m.left_at is null) then
    return null;
  end if;

  insert into public.lobby_handoffs (user_id) values (v_uid)
  on conflict (user_id) do update set token = gen_random_uuid(), created_at = now()
  returning token into v_token;
  return v_token;
end $$;

-- ---------------------------------------------------------------------
-- Schritt 2, als angemeldeter Account.
-- ---------------------------------------------------------------------
create or replace function public.finish_lobby_handoff(p_token uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_guest uuid;
  v_lobby uuid;
  v_score integer;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  delete from public.lobby_handoffs h
   where h.token = p_token and h.created_at > now() - interval '10 minutes'
  returning h.user_id into v_guest;
  if v_guest is null or v_guest = v_uid then
    raise exception 'HANDOFF_INVALID';
  end if;

  select m.lobby_id into v_lobby
    from public.lobby_members m
   where m.user_id = v_guest and m.left_at is null;
  if v_lobby is null then
    return;                                  -- inzwischen gegangen oder rausgeworfen
  end if;

  -- Gleiche Sperre wie join/leave, danach neu pruefen.
  perform 1 from public.lobbies l where l.id = v_lobby and l.closed_at is null for update;
  if not found or not exists (
    select 1 from public.lobby_members m
     where m.lobby_id = v_lobby and m.user_id = v_guest and m.left_at is null
  ) then
    return;
  end if;

  perform public.leave_current_lobby_internal(v_lobby);

  -- War der Account schon einmal hier (oder mit einem zweiten Geraet noch da),
  -- wird daraus ein Platz mit dem hoeheren Punktestand.
  delete from public.lobby_members m
   where m.lobby_id = v_lobby and m.user_id = v_uid
  returning m.score into v_score;

  update public.lobby_members
     set user_id = v_uid, score = greatest(score, coalesce(v_score, 0))
   where lobby_id = v_lobby and user_id = v_guest;

  -- Hat der Host waehrend der Anmeldung ein Spiel geoeffnet, steht der Gast dort schon drin.
  update public.games
     set state = replace(state::text, v_guest::text, v_uid::text)::jsonb
   where lobby_id = v_lobby and ended_at is null
     and position(v_guest::text in state::text) > 0;

  update public.lobbies
     set host_id          = case when host_id = v_guest then v_uid else host_id end,
         last_activity_at = now()
   where id = v_lobby;
end $$;

revoke all on function public.begin_lobby_handoff()       from public, anon;
revoke all on function public.finish_lobby_handoff(uuid)  from public, anon;
grant execute on function public.begin_lobby_handoff()      to authenticated;
grant execute on function public.finish_lobby_handoff(uuid) to authenticated;
