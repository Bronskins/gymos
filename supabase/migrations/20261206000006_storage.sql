-- =============================================================================
-- GymOS · 0006 · Storage
-- Buckets and object policies. Object paths are tenant-prefixed:
--   gym-media/<gym_id>/...                 (logos, covers, exercise media; public read)
--   avatars/<user_id>/...                  (profile pictures; public read)
--   progress-photos/<gym_id>/<user_id>/... (private; member + gym managers + assigned trainers)
-- =============================================================================

create or replace function private.try_uuid(p text)
returns uuid language plpgsql immutable set search_path = '' as $$
begin
  return p::uuid;
exception when others then
  return null;
end;
$$;
grant execute on function private.try_uuid(text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('gym-media', 'gym-media', true, 20971520,
   array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'video/mp4', 'video/webm']),
  ('avatars', 'avatars', true, 2097152, array['image/png', 'image/jpeg', 'image/webp']),
  ('progress-photos', 'progress-photos', false, 8388608, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy "gym-media staff insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'gym-media' and private.is_gym_staff(private.try_uuid((storage.foldername(name))[1])));
create policy "gym-media staff update" on storage.objects for update to authenticated
  using (bucket_id = 'gym-media' and private.is_gym_staff(private.try_uuid((storage.foldername(name))[1])));
create policy "gym-media staff delete" on storage.objects for delete to authenticated
  using (bucket_id = 'gym-media' and private.is_gym_staff(private.try_uuid((storage.foldername(name))[1])));

create policy "avatars owner insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars owner update" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars owner delete" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "progress-photos read" on storage.objects for select to authenticated
  using (bucket_id = 'progress-photos'
         and private.can_view_member(private.try_uuid((storage.foldername(name))[1]),
                                     private.try_uuid((storage.foldername(name))[2])));
create policy "progress-photos member insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'progress-photos'
              and (storage.foldername(name))[2] = (select auth.uid())::text
              and private.is_gym_member(private.try_uuid((storage.foldername(name))[1])));
create policy "progress-photos member delete" on storage.objects for delete to authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[2] = (select auth.uid())::text);
