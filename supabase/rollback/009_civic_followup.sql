-- Retain all follow-up rows and uploaded evidence on rollback.
begin;
set local search_path=nagar;
alter table proof_hashes rename to archived_009_proof_hashes;
alter table shared_cases rename to archived_009_shared_cases;
alter table pickup_log rename to archived_009_pickup_log;
alter table rain_readings rename to archived_009_rain_readings;
alter table separate_reports rename to archived_009_separate_reports;
alter table civic_support rename to archived_009_civic_support;
alter table rain_checks rename to archived_009_rain_checks;
alter table asset_cases rename to archived_009_asset_cases;
alter table civic_assets rename to archived_009_civic_assets;
-- Preserve the widened path guard if extra photos have been stored.
do $$ begin
if not exists(select 1 from complaint_media where kind ~ '^(rain|support|cleanup)') then
alter table complaint_media drop constraint evidence_kind, drop constraint evidence_object;
alter table complaint_media add constraint evidence_kind check(kind in ('before','before2','before3','before4','after'));
alter table complaint_media add constraint evidence_object check(body ~ '^KN-[A-F0-9]{8}/(before[234]?|after)-[a-f0-9]{32}\.jpg$' and split_part(body,'/',1)=id and split_part(split_part(body,'/',2),'-',1)=kind);
end if;
end $$;
commit;
