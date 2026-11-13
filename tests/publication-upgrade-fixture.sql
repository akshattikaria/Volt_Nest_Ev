-- Disposable fixture inserted after v2 exists and before publication migration.
-- It deliberately represents a previously disabled, linked application.
insert into public.host_applications(id,owner_id,listing_id,status,details)
 values('90000000-0000-4000-a000-000000000005',
 '90000000-0000-4000-a000-000000000002','90000000-0000-4000-a000-000000000003',
 'approved','{"name":"Historical disabled linked application"}');
