insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('charger-photos','charger-photos',true,5242880,array['image/jpeg','image/png','image/webp']) on conflict(id) do nothing;
create policy own_charger_photo_insert on storage.objects for insert to authenticated with check(bucket_id='charger-photos' and (storage.foldername(name))[1]=auth.uid()::text);
create policy charger_photo_public_read on storage.objects for select to anon,authenticated using(bucket_id='charger-photos');
create policy own_charger_photo_delete on storage.objects for delete to authenticated using(bucket_id='charger-photos' and (storage.foldername(name))[1]=auth.uid()::text);
-- No update policy: immutable random object keys. Operators review/remove inappropriate media.
