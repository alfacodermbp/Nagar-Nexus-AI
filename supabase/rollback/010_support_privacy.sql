do $$ begin if exists(select 1 from nagar.complaint_media where kind like 'support%') then raise exception 'Archive private support photos before reverting'; end if; end $$;
create or replace function nagar.evidence_allowed(path text, operation text)
returns boolean language sql stable security definer set search_path='' as $$
 select
 (operation='read' and exists (
   select 1 from nagar.complaint_media m
   join nagar.complaints c on c.id=m.id
   join nagar.profiles p on p.id=auth.uid()::text
   where m.body=path and ((p.role='admin' or (p.role='officer' and not exists (select 1 from nagar.operator_wards ow where ow.actor=p.id and ow.ward is distinct from c.ward))) or
   (p.role='citizen' and c.owner=p.id) or (p.role='worker' and c.worker=p.id))
 ))
 or (operation in ('write','read','undo') and exists (
    select 1 from nagar.evidence_permits t where t.object_name=path
    and t.uploader=auth.uid() and t.expires>now()
 ) and not exists(select 1 from nagar.complaint_media m where m.body=path))
$$;
