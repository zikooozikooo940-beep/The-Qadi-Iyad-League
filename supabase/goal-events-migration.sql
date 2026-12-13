-- Goal events can be recorded only through the admin-checked RPC below.
create table if not exists public.match_events (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  player_id uuid references public.players(id) on delete set null,
  team_id uuid references public.teams(id) on delete set null,
  event_type text not null default 'goal' check (event_type in ('goal', 'own_goal')),
  minute smallint check (minute is null or minute between 1 and 150),
  created_at timestamptz not null default now()
);

alter table public.match_events enable row level security;
drop policy if exists "admins read match events" on public.match_events;
drop policy if exists "public read match events" on public.match_events;
create policy "public read match events"
  on public.match_events for select to anon, authenticated
  using (true);

grant select on public.match_events to anon, authenticated;

alter table public.match_events drop constraint if exists match_events_event_type_check;
alter table public.match_events add constraint match_events_event_type_check check (event_type in ('goal', 'own_goal'));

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

revoke all on function public.record_match_goal(uuid, uuid, text) from public;
grant execute on function public.record_match_goal(uuid, uuid, text) to authenticated;

notify pgrst, 'reload schema';
