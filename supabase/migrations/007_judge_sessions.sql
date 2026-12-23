begin;
create table nagar.judge_sessions (
 id text primary key, expires bigint not null, body bytea not null
);
create index judge_expiry on nagar.judge_sessions(expires);
alter table nagar.judge_sessions enable row level security;
revoke all on nagar.judge_sessions from public,anon,authenticated;
grant select,insert,update,delete on nagar.judge_sessions to nexus_api;
create policy judge_backend on nagar.judge_sessions for all to nexus_api using(true) with check(true);
commit;
