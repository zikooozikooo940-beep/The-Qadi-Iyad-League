create extension if not exists pgcrypto;

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  logo_url text,
  is_placeholder boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.players (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  team_id uuid not null references public.teams(id) on delete cascade,
  goals integer not null default 0 check (goals >= 0),
  appearances integer not null default 0 check (appearances >= 0),
  minutes_played integer not null default 0 check (minutes_played >= 0),
  yellow_cards integer not null default 0 check (yellow_cards >= 0),
  red_cards integer not null default 0 check (red_cards >= 0),
  created_at timestamptz not null default now(),
  unique (team_id, name)
);

create table if not exists public.matches (
  id uuid primary key default gen_random_uuid(),
  round text not null check (round in ('Preliminary', 'Quarter', 'Semi', 'Final')),
  leg_type text not null check (leg_type in ('1st Leg', '2nd Leg', 'Single Match')),
  tie_id text,
  team1_id uuid references public.teams(id) on delete set null,
  team2_id uuid references public.teams(id) on delete set null,
  team1_score integer check (team1_score is null or team1_score >= 0),
  team2_score integer check (team2_score is null or team2_score >= 0),
  team1_penalties integer check (team1_penalties is null or team1_penalties >= 0),
  team2_penalties integer check (team2_penalties is null or team2_penalties >= 0),
  winner_id uuid references public.teams(id) on delete set null,
  match_date timestamptz,
  venue text,
  video_url text,
  status text not null default 'scheduled' check (status in ('scheduled', 'live', 'completed')),
  bracket_slot integer check (bracket_slot is null or bracket_slot > 0),
  created_at timestamptz not null default now()
);

create table if not exists public.match_events (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  player_id uuid references public.players(id) on delete set null,
  team_id uuid references public.teams(id) on delete set null,
  event_type text not null default 'goal' check (event_type in ('goal', 'own_goal')),
  minute smallint check (minute is null or minute between 1 and 150),
  created_at timestamptz not null default now()
);

create table if not exists public.league_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.site_settings (
  id boolean primary key default true check (id = true),
  maintenance_enabled boolean not null default false,
  maintenance_until timestamptz,
  maintenance_message text not null default 'نعمل على تحديث الموقع، سنعود قريباً.',
  updated_at timestamptz not null default now()
);

insert into public.site_settings (id) values (true) on conflict (id) do nothing;

create or replace function public.is_league_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.league_admins
    where user_id = (select auth.uid())
  );
$$;

create or replace function public.record_match_goal(p_match_id uuid, p_player_id uuid, p_event_type text default 'goal')
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_match public.matches%rowtype;
  v_team_id uuid;
  v_scoring_team_id uuid;
  v_event_id uuid;
begin
  if not public.is_league_admin() then
    raise exception 'يجب تسجيل الدخول كمدير لتسجيل الأهداف.' using errcode = '42501';
  end if;

  if p_event_type not in ('goal', 'own_goal') then
    raise exception 'نوع الهدف غير صالح.' using errcode = '22023';
  end if;

  select * into v_match from public.matches where id = p_match_id for update;
  if not found or v_match.team1_id is null or v_match.team2_id is null then
    raise exception 'المباراة أو أحد الفريقين غير موجود.' using errcode = '22023';
  end if;

  select team_id into v_team_id from public.players where id = p_player_id;
  if not found or v_team_id not in (v_match.team1_id, v_match.team2_id) then
    raise exception 'اللاعب المختار لا ينتمي إلى أحد فريقي المباراة.' using errcode = '22023';
  end if;

  v_scoring_team_id := case when p_event_type = 'own_goal' then
    case when v_team_id = v_match.team1_id then v_match.team2_id else v_match.team1_id end
    else v_team_id end;

  insert into public.match_events (match_id, player_id, team_id, event_type)
  values (p_match_id, p_player_id, v_scoring_team_id, p_event_type)
  returning id into v_event_id;

  if p_event_type = 'goal' then
    update public.players set goals = goals + 1 where id = p_player_id;
  end if;
  update public.matches
  set team1_score = coalesce(team1_score, 0) + case when team1_id = v_scoring_team_id then 1 else 0 end,
      team2_score = coalesce(team2_score, 0) + case when team2_id = v_scoring_team_id then 1 else 0 end,
      status = case when status = 'scheduled' then 'live' else status end
  where id = p_match_id;

  return v_event_id;
end;
$$;

revoke all on function public.is_league_admin() from public;
grant execute on function public.is_league_admin() to anon, authenticated;
revoke all on public.league_admins from anon, authenticated;
grant select on public.league_admins to authenticated;

alter table public.teams enable row level security;
alter table public.players enable row level security;
alter table public.matches enable row level security;
alter table public.match_events enable row level security;
alter table public.league_admins enable row level security;
alter table public.site_settings enable row level security;

drop policy if exists "admins read own membership" on public.league_admins;
create policy "admins read own membership" on public.league_admins for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "public read site settings" on public.site_settings;
create policy "public read site settings" on public.site_settings for select to anon, authenticated using (true);
drop policy if exists "admins manage site settings" on public.site_settings;
create policy "admins manage site settings" on public.site_settings for all to authenticated using (public.is_league_admin()) with check (public.is_league_admin());

drop policy if exists "admins read match events" on public.match_events;
drop policy if exists "public read match events" on public.match_events;
create policy "public read match events" on public.match_events for select to anon, authenticated using (true);

drop policy if exists "public read teams" on public.teams;
create policy "public read teams" on public.teams for select to anon, authenticated using (true);
drop policy if exists "admins manage teams" on public.teams;
create policy "admins manage teams" on public.teams for all to authenticated using (public.is_league_admin()) with check (public.is_league_admin());

drop policy if exists "public read players" on public.players;
create policy "public read players" on public.players for select to anon, authenticated using (true);
drop policy if exists "admins manage players" on public.players;
create policy "admins manage players" on public.players for all to authenticated using (public.is_league_admin()) with check (public.is_league_admin());

drop policy if exists "public read matches" on public.matches;
create policy "public read matches" on public.matches for select to anon, authenticated using (true);
drop policy if exists "admins manage matches" on public.matches;
create policy "admins manage matches" on public.matches for all to authenticated using (public.is_league_admin()) with check (public.is_league_admin());

grant select on public.teams, public.players, public.matches to anon, authenticated;
grant select on public.site_settings to anon, authenticated;
grant select on public.match_events to anon, authenticated;
grant insert, update, delete on public.teams, public.players, public.matches to authenticated;
grant update on public.site_settings to authenticated;
revoke all on function public.record_match_goal(uuid, uuid, text) from public;
grant execute on function public.record_match_goal(uuid, uuid, text) to authenticated;
