begin;
set local search_path=nagar,pg_catalog;
-- No client can grant itself an administrative role or read private evidence.
alter table profiles add constraint hosted_passwords_disabled check (password is null);
alter table complaints add constraint allowed_position check (x between 80.26 and 80.40 and y between 26.425 and 26.535);
alter table complaint_media add constraint evidence_kind check (kind in ('before','after'));
alter table complaint_media add constraint evidence_object check (
 body ~ '^KN-[A-F0-9]{8}/(before|after)-[a-f0-9]{32}\.jpg$'
 and split_part(body,'/',1)=id and split_part(split_part(body,'/',2),'-',1)=kind);
alter table complaints add constraint complaint_vehicle foreign key(vehicle) references vehicles(id);
grant update(available) on vehicles to nexus_api;
-- A restrictive policy also constrains any broad permissive policies from other apps.
create policy nagar_evidence_private on storage.objects as restrictive for all to anon,authenticated
using (bucket_id <> 'nagar-evidence') with check (bucket_id <> 'nagar-evidence');
commit;
