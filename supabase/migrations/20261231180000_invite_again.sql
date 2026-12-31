-- =====================================================================
-- Einladung und Beitrittsanfrage: nach 10 Sekunden erneut statt nach 2 Minuten.
-- Wer aus Versehen ablehnt oder die Lobby wechselt, laesst sich sofort wieder
-- einladen. Die 10 Sekunden bremsen nur Dauertippen (jede loest eine Mitteilung aus).
-- =====================================================================
create or replace function public.invite_friend_to_lobby(
  p_lobby uuid, p_to_user uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id  uuid;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  if not exists (select 1 from public.lobby_members m
                  where m.lobby_id = p_lobby and m.user_id = v_uid
                    and m.left_at is null) then
    raise exception 'NOT_A_MEMBER';
  end if;
  if not exists (select 1 from public.friendships f
                  where f.user_low  = least(v_uid, p_to_user)
                    and f.user_high = greatest(v_uid, p_to_user)
                    and f.status    = 'accepted') then
    raise exception 'NOT_FRIENDS';
  end if;
  if exists (select 1 from public.lobby_members m
              where m.lobby_id = p_lobby and m.user_id = p_to_user
                and m.left_at is null) then
    raise exception 'ALREADY_IN_LOBBY';
  end if;

  insert into public.lobby_invites as i (lobby_id, from_user, to_user)
  values (p_lobby, v_uid, p_to_user)
  on conflict (lobby_id, to_user) do update
     set from_user = excluded.from_user, created_at = now()
   where i.from_user <> v_uid or i.created_at < now() - interval '10 seconds'
  returning i.id into v_id;

  if v_id is null then
    raise exception 'ALREADY_INVITED';
  end if;
  return jsonb_build_object('invite_id', v_id);
end $$;

create or replace function public.request_to_join_lobby(p_to_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_lobby public.lobbies%rowtype;
  v_id    uuid;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  if v_uid = p_to_user then
    raise exception 'CANNOT_FRIEND_SELF';
  end if;
  if not exists (select 1 from public.friendships f
                  where f.user_low  = least(v_uid, p_to_user)
                    and f.user_high = greatest(v_uid, p_to_user)
                    and f.status    = 'accepted') then
    raise exception 'NOT_FRIENDS';
  end if;

  select l.* into v_lobby
    from public.lobbies l
    join public.lobby_members m on m.lobby_id = l.id
   where m.user_id = p_to_user and m.left_at is null and l.closed_at is null;

  if not found then
    raise exception 'FRIEND_NOT_IN_LOBBY';
  end if;
  if v_lobby.status <> 'waiting' then
    raise exception 'GAME_IN_PROGRESS';
  end if;
  if exists (select 1 from public.lobby_members m
              where m.lobby_id = v_lobby.id and m.user_id = v_uid and m.left_at is null) then
    raise exception 'ALREADY_IN_LOBBY';
  end if;

  -- Eine Anfrage pro Lobby: Wer jemand anderen darin fragt, verlegt sie zu dieser Person.
  insert into public.lobby_join_requests as r (lobby_id, from_user, to_user)
  values (v_lobby.id, v_uid, p_to_user)
  on conflict (lobby_id, from_user) do update
     set to_user = excluded.to_user, created_at = now()
   where r.to_user <> excluded.to_user or r.created_at < now() - interval '10 seconds'
  returning r.id into v_id;

  if v_id is null then
    raise exception 'ALREADY_REQUESTED';
  end if;
  return jsonb_build_object('request_id', v_id, 'lobby_id', v_lobby.id);
end $$;
