begin;
create table nagar.field_positions (
 id text primary key references nagar.complaints(id) on delete cascade,
 worker text not null references nagar.profiles(id),
 x double precision not null check (x between 80.26 and 80.4),
 y double precision not null check (y between 26.425 and 26.535),
 accuracy double precision not null check(accuracy between 0 and 500),
 at bigint not null
);
alter table nagar.field_positions enable row level security;
revoke all on nagar.field_positions from public, anon, authenticated;
grant select,insert,update,delete on nagar.field_positions to nexus_api;
create policy backend on nagar.field_positions to nexus_api using(true) with check(true);
create index field_positions_age on nagar.field_positions(at);
commit;
