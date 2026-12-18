set search_path=nagar,extensions,public;
insert into cities(name,center) values ('Kanpur',st_setsrid(st_makepoint(80.33,26.48),4326));
insert into wards(name,city,boundary)
select v.name,id,st_makeenvelope(x,y,x+.07,y+.055,4326)
from cities cross join (values ('Kakadeo',80.26,26.48),('Swaroop Nagar',80.33,26.48),('Fazalganj',80.26,26.425),('Civil Lines',80.33,26.425)) v(name,x,y)
where cities.name='Kanpur';
insert into vehicles values(1,1),(2,1),(3,1);
insert into collection_schedules values ('Kakadeo','Daily · 07:00 IST'),('Swaroop Nagar','Daily · 08:00 IST'),('Fazalganj','Daily · 09:00 IST'),('Civil Lines','Daily · 10:00 IST');
