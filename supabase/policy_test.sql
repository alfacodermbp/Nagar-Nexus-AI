-- Run as migration owner in an isolated Supabase project.
begin;
do $$
declare t record;
begin
 for t in select * from pg_tables where schemaname='nagar' loop
   if not t.rowsecurity or has_table_privilege('anon',format('nagar.%I',t.tablename),'select') or has_table_privilege('authenticated',format('nagar.%I',t.tablename),'insert') then
     raise exception 'Unexpected access on %', t.tablename;
   end if;
 end loop;
 if has_table_privilege('nexus_api','nagar.audit_logs','delete') then
   raise exception 'Audit deletion enabled';
 end if;
end $$;
rollback;
