begin;
alter table nagar.complaint_media drop constraint evidence_kind, drop constraint evidence_object;
alter table nagar.complaint_media add constraint evidence_kind check (kind in ('before','before2','before3','before4','after'));
alter table nagar.complaint_media add constraint evidence_object check (
 body ~ '^KN-[A-F0-9]{8}/(before[234]?|after)-[a-f0-9]{32}\.jpg$'
 and split_part(body,'/',1)=id and split_part(split_part(body,'/',2),'-',1)=kind);
commit;
