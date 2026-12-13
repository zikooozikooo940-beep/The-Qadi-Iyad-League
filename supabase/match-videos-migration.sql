-- Run once in the Supabase SQL Editor to enable admin uploads and public playback.
alter table public.matches add column if not exists video_url text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('match-videos', 'match-videos', true, 52428800, array['video/mp4','video/webm','video/quicktime'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "public read match videos" on storage.objects;
create policy "public read match videos"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'match-videos');

drop policy if exists "league admins upload match videos" on storage.objects;
create policy "league admins upload match videos"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'match-videos' and public.is_league_admin());

drop policy if exists "league admins update match videos" on storage.objects;
create policy "league admins update match videos"
  on storage.objects for update to authenticated
  using (bucket_id = 'match-videos' and public.is_league_admin())
  with check (bucket_id = 'match-videos' and public.is_league_admin());

drop policy if exists "league admins delete match videos" on storage.objects;
create policy "league admins delete match videos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'match-videos' and public.is_league_admin());
