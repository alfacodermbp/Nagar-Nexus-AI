begin;
-- Tokens identify people. Only API-approved paths receive short-lived write permissions.
create table nagar.evidence_permits(
 object_name text primary key, uploader uuid not null, expires timestamptz not null default now()+interval '2 minutes'
);
alter table nagar.evidence_permits enable row level security;
create policy backend on nagar.evidence_permits to nexus_api using(true) with check(true);
grant select,insert,delete on nagar.evidence_permits to nexus_api;

create function nagar.evidence_allowed(path text, operation text)
returns boolean language sql stable security definer set search_path='' as $$
 select
 (operation='read' and exists (
   select 1 from nagar.complaint_media m
   join nagar.complaints c on c.id=m.id
   join nagar.profiles p on p.id=auth.uid()::text
   where m.body=path and (p.role in ('officer','admin') or
   (p.role='citizen' and c.owner=p.id) or (p.role='worker' and c.worker=p.id))
 ))
 or (operation in ('write','read','undo') and exists (
    select 1 from nagar.evidence_permits t where t.object_name=path
    and t.uploader=auth.uid() and t.expires>now()
 ) and not exists(select 1 from nagar.complaint_media m where m.body=path))
$$;
revoke all on function nagar.evidence_allowed(text,text) from public;
grant execute on function nagar.evidence_allowed(text,text) to authenticated;

-- Retain a restrictive guard even when other applications have permissive policies.
alter policy nagar_evidence_private on storage.objects to anon;
create policy nagar_read_guard on storage.objects as restrictive for select to authenticated
using(bucket_id <> 'nagar-evidence' or nagar.evidence_allowed(name,'read'));
create policy nagar_insert_guard on storage.objects as restrictive for insert to authenticated
with check(bucket_id <> 'nagar-evidence' or nagar.evidence_allowed(name,'write'));
create policy nagar_update_guard on storage.objects as restrictive for update to authenticated
using(bucket_id <> 'nagar-evidence') with check(bucket_id <> 'nagar-evidence');
create policy nagar_delete_guard on storage.objects as restrictive for delete to authenticated
using(bucket_id <> 'nagar-evidence' or nagar.evidence_allowed(name,'undo'));
create policy nagar_read on storage.objects for select to authenticated
using(bucket_id='nagar-evidence' and nagar.evidence_allowed(name,'read'));
create policy nagar_insert on storage.objects for insert to authenticated
with check(bucket_id='nagar-evidence' and nagar.evidence_allowed(name,'write'));
create policy nagar_undo on storage.objects for delete to authenticated
using(bucket_id='nagar-evidence' and nagar.evidence_allowed(name,'undo'));
commit;
