-- Disposable migration fixture only: never a production seed.
insert into auth.users(id,email,raw_user_meta_data) values
 ('90000000-0000-4000-a000-000000000001','legacy-driver@test.invalid','{"display_name":"Legacy driver"}'),
 ('90000000-0000-4000-a000-000000000002','legacy-host@test.invalid','{"display_name":"Legacy host"}');
insert into public.host_profiles(user_id,operator_name) values('90000000-0000-4000-a000-000000000002','Legacy host');
insert into public.charger_listings(id,host_id,name,city,area,public_lat,public_lng,description,access_conditions,slot_minutes,slot_price_paise,status)
 values('90000000-0000-4000-a000-000000000003','90000000-0000-4000-a000-000000000002','Historical disabled facility','Mumbai','Bandra',19.06,72.83,'Historical policy migration fixture only.','Historical access conditions.',120,20000,'disabled');
insert into public.bookings(id,driver_id,listing_id,starts_at,ends_at,status,total_paise,deposit_paise,commission_paise,deposit_percent,commission_percent)
 values('90000000-0000-4000-a000-000000000004','90000000-0000-4000-a000-000000000001','90000000-0000-4000-a000-000000000003','2025-01-01T06:00:00+05:30','2025-01-01T08:00:00+05:30','completed',20000,6000,2400,30,12);
insert into public.transaction_ledger(booking_id,kind,amount_paise) values
 ('90000000-0000-4000-a000-000000000004','commission',2400),
 ('90000000-0000-4000-a000-000000000004','host_earning',17600);
insert into public.host_earnings(booking_id,host_id,gross_paise,commission_paise,net_paise)
 values('90000000-0000-4000-a000-000000000004','90000000-0000-4000-a000-000000000002',20000,2400,17600);
