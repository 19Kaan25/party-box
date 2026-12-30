-- =====================================================================
-- Freundesliste: "in Lobby" stimmt sofort. E-Mail laesst sich entfernen.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. list_friends: in_lobby kommt aus der Mitgliedschaft selbst statt aus dem letzten
--    Herzschlag. Der meldet das Verlassen erst nach dem Austritt, bis dahin stand
--    jemand im Hauptmenue noch als "in einer anderen Lobby" da.
-- ---------------------------------------------------------------------
create or replace function public.list_friends()
returns table (
  id            uuid,
  username      text,
  discriminator text,
  display_name  text,
  avatar_path   text,
  status        public.friendship_status,
  direction     text,
  last_seen_at  timestamptz,
  online        boolean,
  in_lobby      boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with mine as (
    select
      case when f.user_low = auth.uid() then f.user_high else f.user_low end as other_id,
      f.status,
      case
        when f.status = 'accepted'        then 'accepted'
        when f.requested_by = auth.uid()  then 'outgoing'
        else                                   'incoming'
      end as direction
      from public.friendships f
     where auth.uid() in (f.user_low, f.user_high)
  )
  select
    p.id,
    p.username,
    p.discriminator,
    p.display_name,
    p.avatar_path,
    m.status,
    m.direction,
    case when m.status = 'accepted' then s.last_seen_at end,
    case when m.status = 'accepted'
         then coalesce(s.last_seen_at > now() - interval '90 seconds', false)
         else false end,
    case when m.status = 'accepted'
         then coalesce(s.last_seen_at > now() - interval '90 seconds', false)
              and exists (select 1
                            from public.lobby_members lm
                            join public.lobbies l on l.id = lm.lobby_id
                           where lm.user_id = m.other_id and lm.left_at is null and l.closed_at is null)
         else false end
    from mine m
    join public.profiles p on p.id = m.other_id
    left join public.user_status s on s.user_id = m.other_id
   order by m.status desc, p.username;
$$;

-- ---------------------------------------------------------------------
-- 2. set_account_email: Eine leere Adresse entfernt die E-Mail. Der Account bekommt
--    wieder die unsichtbare Adresse wie bei einer Registrierung ohne E-Mail.
-- ---------------------------------------------------------------------
create or replace function public.set_account_email(p_email text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_email text := lower(btrim(coalesce(p_email, '')));
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  if v_email = '' then
    v_email := v_uid || '@konto.partybox.local';
  elsif v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254
     or v_email like '%@konto.partybox.local' then
    raise exception 'EMAIL_INVALID';
  end if;

  -- Offene Reset-Links gehoeren zur alten Adresse und verfallen mit ihr.
  update auth.users
     set email = v_email, email_confirmed_at = now(), updated_at = now(),
         recovery_token = '', email_change = '', email_change_token_new = '', email_change_token_current = ''
   where id = v_uid and not is_anonymous;
  if not found then
    raise exception 'NO_ACCOUNT';
  end if;
  delete from auth.one_time_tokens where user_id = v_uid;

  update auth.identities
     set identity_data = identity_data || jsonb_build_object('email', v_email, 'email_verified', true),
         updated_at = now()
   where user_id = v_uid and provider = 'email';

  return v_email;
exception
  when unique_violation then
    raise exception 'EMAIL_TAKEN';
end $$;
