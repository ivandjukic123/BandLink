begin;
create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;
select cron.schedule('bandlink-close-expired-shows', '* * * * *', 'select public.bandlink_close_expired_shows()');
select public.bandlink_close_expired_shows();
commit;
