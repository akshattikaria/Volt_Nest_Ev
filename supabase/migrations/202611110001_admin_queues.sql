-- Independent prelaunch review queues. Existing dashboard callers remain compatible.
-- Ordinary authenticated clients must pass the same administrator + AAL2 check as RLS.
create index privacy_request_order on public.privacy_requests(created_at desc,id);
create index waitlist_order on public.waitlist(created_at desc,id);

create function public.prelaunch_admin_queue(
 queue_name text,page_number integer default 1,page_size integer default 20,
 search_text text default '',status_filter text default ''
) returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare
 ps integer:=page_size;pn integer:=page_number;term text:=lower(trim(search_text));
 items jsonb;total bigint;
begin
 if auth.uid() is null or not public.is_admin() then
  raise exception 'Administrator MFA required' using errcode='42501';
 end if;
 if queue_name is null or queue_name not in ('applications','privacy','waitlist')
  or pn is null or pn not between 1 and 10000 or ps is null or ps not between 1 and 50
  or search_text is null or length(search_text)>100 or status_filter is null then
  raise exception 'Invalid review queue query' using errcode='22023';
 end if;
 if (queue_name='applications' and status_filter not in ('','draft','submitted','changes_requested','approved','rejected'))
  or (queue_name='privacy' and status_filter not in ('','pending','fulfilled','rejected','cancelled'))
  or (queue_name='waitlist' and status_filter<>'') then
  raise exception 'Invalid queue status' using errcode='22023';
 end if;

 if queue_name='applications' then
  select count(*) into total from host_applications a
   where (status_filter='' or a.status=status_filter)
    and (term='' or position(term in lower(coalesce(a.details->>'name','')||' '||coalesce(a.details->>'city','')))>0);
  pn:=least(pn,greatest(1,(total+ps-1)/ps));
  select coalesce(jsonb_agg(application_json(a) order by a.updated_at desc,a.id),'[]') into items
   from (select * from host_applications a
    where (status_filter='' or a.status=status_filter)
     and (term='' or position(term in lower(coalesce(a.details->>'name','')||' '||coalesce(a.details->>'city','')))>0)
    order by a.updated_at desc,a.id limit ps offset (pn-1)*ps) a;
 elsif queue_name='privacy' then
  select count(*) into total from privacy_requests r join profiles p on p.id=r.user_id
   where (status_filter='' or r.status=status_filter)
    and (term='' or position(term in lower(r.kind||' '||r.user_id::text||' '||p.display_name||' '||p.email))>0);
  pn:=least(pn,greatest(1,(total+ps-1)/ps));
  select coalesce(jsonb_agg(jsonb_build_object(
   'id',r.id,'userId',r.user_id,'kind',r.kind,'status',r.status,'reason',r.reason,
   'resolution',r.resolution,'createdAt',r.created_at,'resolvedAt',r.resolved_at
  ) order by r.created_at desc,r.id),'[]') into items from (
   select r.* from privacy_requests r join profiles p on p.id=r.user_id
    where (status_filter='' or r.status=status_filter)
     and (term='' or position(term in lower(r.kind||' '||r.user_id::text||' '||p.display_name||' '||p.email))>0)
    order by r.created_at desc,r.id limit ps offset (pn-1)*ps
  ) r;
 else
  select count(*) into total from waitlist w
   where term='' or position(term in lower(w.email||' '||w.city||' '||w.interest))>0;
  pn:=least(pn,greatest(1,(total+ps-1)/ps));
  select coalesce(jsonb_agg(jsonb_build_object(
   'id',w.id,'email',w.email,'city',w.city,'interest',w.interest,'vehicle',w.vehicle,'createdAt',w.created_at
  ) order by w.created_at desc,w.id),'[]') into items from (
   select * from waitlist w where term='' or position(term in lower(w.email||' '||w.city||' '||w.interest))>0
    order by w.created_at desc,w.id limit ps offset (pn-1)*ps
  ) w;
 end if;
 return jsonb_build_object('queue',queue_name,'items',items,
  'pagination',jsonb_build_object('page',pn,'pageSize',ps,'total',total));
end;$$;
revoke all on function public.prelaunch_admin_queue(text,integer,integer,text,text) from public,anon,authenticated,service_role;
grant execute on function public.prelaunch_admin_queue(text,integer,integer,text,text) to authenticated;
