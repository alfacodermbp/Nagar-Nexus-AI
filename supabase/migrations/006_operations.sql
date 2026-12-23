begin;
set local search_path=nagar,extensions,public;
create table if not exists civic_events(id text primary key,source text,kind text,at bigint,city text,ward text,x double precision,y double precision,asset text,severity text,origin text,state text);
create index if not exists civic_events_recent on civic_events(at,ward);
create table if not exists case_intake(id text primary key references complaints(id),channel text,lang text,quality text,deadline bigint,ref text unique,pin text,failures integer default 0,locked bigint default 0);
create table if not exists operator_wards(actor text primary key references profiles(id),ward text not null);
create table if not exists drone_telemetry(device text,mission text,at bigint,received bigint,origin text,x double precision,y double precision,battery integer,payload text,primary key(device,at));
create index if not exists sky_mission on drone_telemetry(mission,at);
create table if not exists drone_inspections(id text primary key,device text,mission text,at bigint,cid text references complaints(id),slot text,actor text,observation text,analysis text,state text);
create table if not exists transit_feeds(id text primary key,at bigint,payload text);
create table if not exists transit_vehicle_positions(id text,at bigint,route text,origin text,payload text,primary key(id,at));
create table if not exists transit_decisions(id text primary key,at bigint,actor text,route text,proposal text,origin text);
create table if not exists ivr_sessions(id text primary key,owner text,at bigint,step integer,payload text);
create table if not exists ivr_events(id text,step integer,at bigint,state text,response text,primary key(id,step));
create table if not exists civic_limits(id text primary key,until_at bigint,n integer);
create table if not exists civic_alerts(id text primary key,grouping text unique,title text,ward text,severity text,origin text,state text,asset text,at bigint,seen bigint,total integer,assignee text,public integer default 0);
create index if not exists alerts_recent on civic_alerts(ward,state,seen);
create table if not exists alert_actions(id text primary key,alert text,actor text,at bigint,state text,note text);
create table if not exists notification_subscriptions(actor text primary key,ward text);
create table if not exists notification_outbox(id text primary key,alert text,channel text,state text,attempt integer,due bigint);
create table if not exists notification_attempts(id text primary key,job text,at bigint,result text);
create index if not exists due_jobs on notification_outbox(state,due);
create index if not exists sky_spatial on drone_telemetry using gist (st_setsrid(st_makepoint(x,y),4326));
create index if not exists event_spatial on civic_events using gist (st_setsrid(st_makepoint(x,y),4326));
alter table civic_events enable row level security;
revoke all on civic_events from anon, authenticated, public;
create policy nexus_ops on civic_events to nexus_api using(true) with check(true);
grant select,insert,update,delete on civic_events to nexus_api;
alter table case_intake enable row level security;
revoke all on case_intake from anon, authenticated, public;
create policy nexus_ops on case_intake to nexus_api using(true) with check(true);
grant select,insert,update,delete on case_intake to nexus_api;
alter table operator_wards enable row level security;
revoke all on operator_wards from anon, authenticated, public;
create policy nexus_ops on operator_wards to nexus_api using(true) with check(true);
grant select on operator_wards to nexus_api;
alter table drone_telemetry enable row level security;
revoke all on drone_telemetry from anon, authenticated, public;
create policy nexus_ops on drone_telemetry to nexus_api using(true) with check(true);
grant select,insert,update,delete on drone_telemetry to nexus_api;
alter table drone_inspections enable row level security;
revoke all on drone_inspections from anon, authenticated, public;
create policy nexus_ops on drone_inspections to nexus_api using(true) with check(true);
grant select,insert,update,delete on drone_inspections to nexus_api;
alter table transit_feeds enable row level security;
revoke all on transit_feeds from anon, authenticated, public;
create policy nexus_ops on transit_feeds to nexus_api using(true) with check(true);
grant select,insert,update,delete on transit_feeds to nexus_api;
alter table transit_vehicle_positions enable row level security;
revoke all on transit_vehicle_positions from anon, authenticated, public;
create policy nexus_ops on transit_vehicle_positions to nexus_api using(true) with check(true);
grant select,insert,update,delete on transit_vehicle_positions to nexus_api;
alter table transit_decisions enable row level security;
revoke all on transit_decisions from anon, authenticated, public;
create policy nexus_ops on transit_decisions to nexus_api using(true) with check(true);
grant select,insert on transit_decisions to nexus_api;
alter table ivr_sessions enable row level security;
revoke all on ivr_sessions from anon, authenticated, public;
create policy nexus_ops on ivr_sessions to nexus_api using(true) with check(true);
grant select,insert,update,delete on ivr_sessions to nexus_api;
alter table ivr_events enable row level security;
revoke all on ivr_events from anon, authenticated, public;
create policy nexus_ops on ivr_events to nexus_api using(true) with check(true);
grant select,insert,update,delete on ivr_events to nexus_api;
alter table civic_limits enable row level security;
revoke all on civic_limits from anon, authenticated, public;
create policy nexus_ops on civic_limits to nexus_api using(true) with check(true);
grant select,insert,update,delete on civic_limits to nexus_api;
alter table civic_alerts enable row level security;
revoke all on civic_alerts from anon, authenticated, public;
create policy nexus_ops on civic_alerts to nexus_api using(true) with check(true);
grant select,insert,update,delete on civic_alerts to nexus_api;
alter table alert_actions enable row level security;
revoke all on alert_actions from anon, authenticated, public;
create policy nexus_ops on alert_actions to nexus_api using(true) with check(true);
grant select,insert on alert_actions to nexus_api;
alter table notification_subscriptions enable row level security;
revoke all on notification_subscriptions from anon, authenticated, public;
create policy nexus_ops on notification_subscriptions to nexus_api using(true) with check(true);
grant select,insert,update,delete on notification_subscriptions to nexus_api;
alter table notification_outbox enable row level security;
revoke all on notification_outbox from anon, authenticated, public;
create policy nexus_ops on notification_outbox to nexus_api using(true) with check(true);
grant select,insert,update,delete on notification_outbox to nexus_api;
alter table notification_attempts enable row level security;
revoke all on notification_attempts from anon, authenticated, public;
create policy nexus_ops on notification_attempts to nexus_api using(true) with check(true);
grant select,insert on notification_attempts to nexus_api;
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
commit;
