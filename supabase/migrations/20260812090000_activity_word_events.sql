-- ---------------------------------------------------------------------
-- Activity: pro gezeigtem Begriff ein Ereignis (erraten, Zeit um, Tausch …)
-- samt Zeit, die der Begriff auf dem Bildschirm war. Daraus berechnet
-- scripts/activity-word-stats.mjs Ratezeit und Tauschquote je Begriff und
-- schlägt Umstufungen (3/4/5) vor.
--
-- Bewusst ohne user_id: Für die Statistik egal, und anonyme Nutzer werden
-- regelmäßig gelöscht (purge_stale_anonymous_users) — ein Fremdschlüssel
-- würde ihre Ereignisse mitlöschen.
--
-- Nur über log_activity_word() beschreibbar, kein direkter Grant, kein
-- SELECT für Clients. Ausgewertet wird per CLI (postgres-Rolle).
-- ---------------------------------------------------------------------

create table public.activity_word_events (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  type       text not null check (type in ('DRAW', 'MIME', 'EXPLAIN')),
  word       text not null check (char_length(word) between 1 and 60),
  difficulty smallint not null check (difficulty between 3 and 5),
  outcome    text not null check (outcome in ('erraten', 'zeit', 'aufgegeben', 'regelverstoss', 'tausch')),
  ms         integer not null check (ms between 0 and 600000),   -- so lange war der Begriff sichtbar
  limit_ms   integer not null check (limit_ms between 1000 and 600000),
  open       boolean not null default false                      -- offene Runde: alle Teams raten mit
);

create index activity_word_events_word_idx on public.activity_word_events (type, word);

alter table public.activity_word_events enable row level security;
revoke all on public.activity_word_events from anon, authenticated;

-- Nur Mitglieder einer Lobby dürfen schreiben — hält Spam von außen fern.
-- Der Client kennt nur den Lobby-Code, nicht die UUID.
create or replace function public.log_activity_word(
  p_lobby_code text, p_type text, p_word text, p_difficulty int,
  p_outcome text, p_ms int, p_limit_ms int, p_open boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_lobby uuid;
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  select id into v_lobby from public.lobbies where code = p_lobby_code;
  if v_lobby is null or not public.is_lobby_member(v_lobby) then
    raise exception 'NOT_A_MEMBER';
  end if;
  insert into public.activity_word_events (type, word, difficulty, outcome, ms, limit_ms, open)
  values (p_type, p_word, p_difficulty, p_outcome,
          least(greatest(p_ms, 0), p_limit_ms), p_limit_ms, coalesce(p_open, false));
end $$;

revoke all on function public.log_activity_word(text, text, text, int, text, int, int, boolean) from public, anon;
grant execute on function public.log_activity_word(text, text, text, int, text, int, int, boolean) to authenticated;
