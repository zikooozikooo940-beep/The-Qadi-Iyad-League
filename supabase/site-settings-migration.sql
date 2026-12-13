-- Run once in the Supabase SQL Editor to enable admin-controlled maintenance mode.
create table if not exists public.site_settings (
  id boolean primary key default true check (id = true),
  maintenance_enabled boolean not null default false,
  maintenance_message text not null default 'نعمل على تحديث الموقع، سنعود قريباً.',
  updated_at timestamptz not null default now()
);

alter table public.site_settings add column if not exists maintenance_until timestamptz;

insert into public.site_settings (id) values (true) on conflict (id) do nothing;

alter table public.site_settings enable row level security;

drop policy if exists "public read site settings" on public.site_settings;
create policy "public read site settings"
  on public.site_settings for select to anon, authenticated using (true);

drop policy if exists "admins manage site settings" on public.site_settings;
create policy "admins manage site settings"
  on public.site_settings for all to authenticated
  using (public.is_league_admin()) with check (public.is_league_admin());

grant select on public.site_settings to anon, authenticated;
grant update on public.site_settings to authenticated;

notify pgrst, 'reload schema';
