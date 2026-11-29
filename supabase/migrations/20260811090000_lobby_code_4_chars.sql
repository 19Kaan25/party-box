-- ---------------------------------------------------------------------
-- Lobby-Code: 4 statt 6 Zeichen (leichter abzulesen und einzutippen).
-- Alphabet unverändert ohne I/O/0/1 -> 32^4 ~ 1,05 Mio. Codes.
--
-- Alte Lobbys behalten ihre 6-stelligen Codes (der Check muss sie weiter
-- zulassen, sonst schlägt das ALTER fehl). Neue bekommen nur noch 4.
--
-- shortcut: lobbies.code ist über ALLE Lobbys eindeutig, auch geschlossene
-- (werden nie gelöscht). Bei ~1 Mio. Codes und 10 Versuchen in
-- create_lobby reicht das sehr lange; erst bei vielen zehntausend Lobbys
-- auf einen Partial-Unique-Index „where closed_at is null“ umstellen.
-- ---------------------------------------------------------------------

alter table public.lobbies drop constraint lobbies_code_check;
alter table public.lobbies add constraint lobbies_code_check
  check (code ~ '^[A-Z2-9]{4}([A-Z2-9]{2})?$');

create or replace function public.gen_lobby_code()
returns text
language sql
volatile
set search_path = ''
as $$
  select string_agg(
           substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1),
           ''
         )
    from generate_series(1, 4);
$$;
