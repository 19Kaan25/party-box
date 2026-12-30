-- =====================================================================
-- Einladen ueber Freunde, Accounts ohne E-Mail, Anmelden mit Name#1234
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. invite_friend_to_lobby: Hat schon JEMAND ANDERES eingeladen, wird dessen
--    Einladung uebernommen und aufgefrischt. Vorher kam "hast du bereits eingeladen".
--    Die eigene Einladung bleibt 2 Minuten gesperrt (kein Klingelsturm).
-- ---------------------------------------------------------------------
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
   where i.from_user <> v_uid or i.created_at < now() - interval '2 minutes'
  returning i.id into v_id;

  if v_id is null then
    raise exception 'ALREADY_INVITED';
  end if;
  return jsonb_build_object('invite_id', v_id);
end $$;

-- ---------------------------------------------------------------------
-- 2. Zuletzt zusammen gespielt: gleichzeitig in derselben Lobby, letzte 30 Tage.
--    Nur Accounts, ohne Freunde und ohne offene Anfragen.
-- ---------------------------------------------------------------------
create or replace function public.list_recent_players()
returns table (
  id             uuid,
  username       text,
  discriminator  text,
  display_name   text,
  avatar_path    text,
  last_played_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  with seats as (
    select m.lobby_id, m.user_id, m.joined_at,
           coalesce(m.left_at, l.closed_at, now()) as until
      from public.lobby_members m
      join public.lobbies l on l.id = m.lobby_id
  )
  select p.id, p.username, p.discriminator, p.display_name, p.avatar_path,
         max(least(me.until, other.until)) as last_played_at
    from seats me
    join seats other on other.lobby_id = me.lobby_id
                    and other.user_id <> me.user_id
                    and other.joined_at < me.until
                    and me.joined_at < other.until
    join public.profiles p on p.id = other.user_id
    join auth.users u      on u.id = other.user_id and not u.is_anonymous
   where me.user_id = auth.uid()
     and p.username is not null
     and least(me.until, other.until) > now() - interval '30 days'
     and not exists (select 1 from public.friendships f
                      where f.user_low  = least(me.user_id, other.user_id)
                        and f.user_high = greatest(me.user_id, other.user_id))
   group by p.id
   order by last_played_at desc
   limit 20;
$$;

-- ---------------------------------------------------------------------
-- 3. Anmelden mit Name#1234
--
-- Supabase meldet nur per E-Mail an. Die Funktion nennt die Adresse zum Namen, aber NUR
-- bei richtigem Passwort: Den Namen sieht jeder Mitspieler, die E-Mail geht niemanden etwas an.
-- Der Client meldet sich danach ganz normal bei Supabase Auth an.
-- ---------------------------------------------------------------------
create table public.login_attempts (
  user_id  uuid primary key references public.profiles(id) on delete cascade,
  failures integer not null default 0,
  since    timestamptz not null default now()
);

comment on table public.login_attempts is
  'Fehlversuche von login_email je Account, 15-Minuten-Fenster. Kein direkter Zugriff.';

alter table public.login_attempts enable row level security;
revoke all on public.login_attempts from anon, authenticated;

create or replace function public.login_email(
  p_username text, p_discriminator text, p_password text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id       uuid;
  v_email    text;
  v_hash     text;
  v_failures integer;
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;

  select u.id, u.email, u.encrypted_password into v_id, v_email, v_hash
    from public.find_profile_by_handle(p_username, p_discriminator) f
    join auth.users u on u.id = f.id;
  if v_id is null then
    return null;
  end if;

  -- Die Zeile sperren, damit parallele Versuche nacheinander zaehlen.
  insert into public.login_attempts as a (user_id) values (v_id)
  on conflict (user_id) do update
     set failures = case when a.since < now() - interval '15 minutes' then 0 else a.failures end,
         since    = case when a.since < now() - interval '15 minutes' then now() else a.since end
  returning a.failures into v_failures;
  if v_failures >= 10 then
    raise exception 'TOO_MANY_ATTEMPTS';
  end if;

  if coalesce(v_hash, '') <> ''
     and extensions.crypt(coalesce(p_password, ''), v_hash) = v_hash then
    delete from public.login_attempts where user_id = v_id;
    return v_email;
  end if;

  -- null statt Fehler: eine Exception wuerde den Zaehler zurueckrollen.
  update public.login_attempts set failures = failures + 1 where user_id = v_id;
  return null;
end $$;

-- ---------------------------------------------------------------------
-- 4. E-Mail nachtragen oder aendern
--
-- auth.updateUser({ email }) verschickt bei bestehenden Accounts immer eine Bestaetigungsmail,
-- auch an die unsichtbare alte Adresse, und scheitert daran. Hier gilt dieselbe Regel wie
-- beim Registrieren (enable_confirmations = false): die Adresse gilt sofort.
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
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or char_length(v_email) > 254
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

revoke all on function public.list_recent_players()          from public, anon;
revoke all on function public.login_email(text, text, text)  from public, anon;
revoke all on function public.set_account_email(text)        from public, anon;
grant execute on function public.list_recent_players()         to authenticated;
grant execute on function public.login_email(text, text, text) to authenticated;
grant execute on function public.set_account_email(text)       to authenticated;
