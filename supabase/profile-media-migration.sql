-- Run once in Supabase SQL Editor to add profile and match video fields.
alter table public.players
  add column if not exists appearances integer not null default 0 check (appearances >= 0),
  add column if not exists minutes_played integer not null default 0 check (minutes_played >= 0);

alter table public.matches
  add column if not exists video_url text;
