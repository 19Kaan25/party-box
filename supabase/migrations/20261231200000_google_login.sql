-- =====================================================================
-- Anmelden mit Google: niemand landet im Account eines anderen.
--
-- E-Mails gelten hier ungeprueft als bestaetigt (enable_confirmations = false,
-- set_account_email). Supabase haengt ein Google-Konto aber von selbst an den Account
-- mit derselben bestaetigten E-Mail. Wer eine fremde Gmail-Adresse eintraegt, haette
-- damit die echte Person in seinen Account geholt.
--
-- MUSS angewendet sein, BEVOR Google in Supabase eingeschaltet wird.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Google (und jeder kuenftige Anbieter) darf nur an einen Gast oder einen gerade neu
--    angelegten Nutzer. Beide haben noch keine Identitaet und kein Passwort.
-- ---------------------------------------------------------------------
create or replace function public.guard_oauth_identity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from auth.identities i where i.user_id = new.user_id)
     or exists (select 1 from auth.users u where u.id = new.user_id and coalesce(u.encrypted_password, '') <> '') then
    raise exception 'ACCOUNT_EXISTS';
  end if;

  -- Den Link zum Verknuepfen kann ein Gast auch verschicken. Oeffnet ihn jemand anderes, haengt dessen
  -- Google-Konto am Gast. Deshalb endet jede Sitzung von vorher, die neue bekommt nur, wer bei Google war.
  delete from auth.sessions where user_id = new.user_id;
  return new;
end $$;

grant execute on function public.guard_oauth_identity() to supabase_auth_admin;

create trigger guard_oauth_identity
  before insert on auth.identities
  for each row when (new.provider <> 'email')
  execute function public.guard_oauth_identity();

-- ---------------------------------------------------------------------
-- 2. set_account_email wie bisher, aber nur mit lebender Sitzung: Das Token einer beendeten gilt
--    noch bis zu einer Stunde und koennte sonst eine eigene Adresse fuer "Passwort vergessen" eintragen.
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
  if v_uid is null or not exists (
    select 1 from auth.sessions s where s.id = (auth.jwt() ->> 'session_id')::uuid and s.user_id = v_uid
  ) then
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
