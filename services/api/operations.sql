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


create table if not exists sky_sessions(id text primary key, actor text, source text, device text, mission text, cid text, ward text, model text, state text, at bigint, config text, tracking text);
create table if not exists sky_samples(session text, at bigint, latency double precision, objects integer, primary key(session,at));
create table if not exists sky_findings(id text primary key, session text, at bigint, ward text, cid text, alert text, evidence text, detail text, reviewer text, state text);
create index if not exists sky_recent on sky_findings(ward,at);
create table if not exists sky_clock(id integer primary key,state text,tick bigint,idx integer);
