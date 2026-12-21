create table if not exists profiles(id text primary key,role text not null check(role in ('citizen','officer','worker','admin')),password text);
create table if not exists complaints(id text primary key,owner text references profiles(id),category text not null,description text not null,x real,y real,ward text,priority text,status text,created bigint,worker text references profiles(id),vehicle integer,assessment text,fingerprint text,duplicate text,request text,unique(owner,request));
create index if not exists case_filter on complaints(ward,status,created);
create table if not exists complaint_media(id text references complaints(id),kind text,body text not null,primary key(id,kind));
create table if not exists complaint_status_history(id text references complaints(id),status text,actor text references profiles(id),note text,at bigint,seq text primary key);
create index if not exists timeline on complaint_status_history(id,at);
create table if not exists audit_logs(actor text,event text,at bigint);
create table if not exists cleanliness_scores(ward text,score real,at bigint);
create table if not exists simulation_runs(actor text,parameters text,result text,at bigint);
create table if not exists collection_schedules(ward text primary key,slot text);
create table if not exists vehicles(id integer primary key,available integer);

create table if not exists field_positions(id text primary key references complaints(id),worker text not null,x real,y real,accuracy real,at bigint);
