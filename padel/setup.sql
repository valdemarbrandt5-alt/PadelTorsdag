begin;
create schema if not exists padel_private;
grant usage on schema padel_private to anon, authenticated;
alter table public.registrations add column if not exists invited_by uuid references public.players(id);
create table if not exists padel_private.profile_requests(user_id uuid primary key references auth.users(id) on delete cascade, player_id uuid not null references public.players(id), phone text, email text);
alter table padel_private.profile_requests enable row level security;
revoke all on padel_private.profile_requests from public, anon, authenticated;
create or replace function padel_private.member_id() returns uuid language sql stable security definer set search_path='' as $$ select m.player_id from public.memberships m join public.players p on p.id=m.player_id where m.user_id=auth.uid() and p.fixed_member $$;
create or replace function padel_private.available_member_names() returns table(id uuid,name text) language sql stable security definer set search_path='' as $$ select p.id,p.name from public.players p where p.fixed_member and not exists(select 1 from public.memberships m where m.player_id=p.id) order by p.name $$;
create or replace function padel_private.request_profile(p_player uuid,p_phone text) returns void language plpgsql security definer set search_path='' as $$ begin
if auth.uid() is null or exists(select 1 from public.memberships where user_id=auth.uid()) then raise exception 'Ugyldig anmodning'; end if;
if not exists(select 1 from public.players p where p.id=p_player and p.fixed_member and not exists(select 1 from public.memberships m where m.player_id=p.id)) then raise exception 'Navnet er ikke ledigt'; end if;
insert into padel_private.profile_requests(user_id,player_id,phone,email) select id,p_player,left(p_phone,40),email from auth.users where id=auth.uid() and email_confirmed_at is not null on conflict(user_id) do update set player_id=excluded.player_id,phone=excluded.phone,email=excluded.email;
if not found then raise exception 'Bekræft først din mail'; end if; end $$;
create or replace function padel_private.list_profile_requests() returns table(user_id uuid,player_id uuid,email text) language sql stable security definer set search_path='' as $$ select r.user_id,r.player_id,r.email from padel_private.profile_requests r where padel_private.member_id() is not null $$;
create or replace function padel_private.approve_profile(p_user uuid) returns void language plpgsql security definer set search_path='' as $$ declare r padel_private.profile_requests%rowtype; begin
if padel_private.member_id() is null then raise exception 'Ingen adgang'; end if;
select * into strict r from padel_private.profile_requests where user_id=p_user for update;
if not exists(select 1 from public.players where id=r.player_id and fixed_member) then raise exception 'Ikke fast medlem'; end if;
insert into public.memberships(user_id,player_id) values(r.user_id,r.player_id);
update public.players set email=r.email,phone=coalesce(nullif(r.phone,''),phone) where id=r.player_id;
delete from padel_private.profile_requests where player_id=r.player_id; end $$;
create or replace function padel_private.create_guest(p_name text) returns void language plpgsql security definer set search_path='' as $$ begin
if padel_private.member_id() is null then raise exception 'Ingen adgang'; end if;
if nullif(trim(p_name),'') is null or length(trim(p_name))>80 then raise exception 'Ugyldigt navn'; end if;
if exists(select 1 from public.players where lower(name)=lower(trim(p_name))) then raise exception 'Navnet findes allerede'; end if;
insert into public.players(name,fixed_member) values(trim(p_name),false); end $$;
create or replace function padel_private.invite_guest(p_day uuid,p_player uuid) returns void language plpgsql security definer set search_path='' as $$ declare v_member uuid:=padel_private.member_id(); begin
if v_member is null then raise exception 'Ingen adgang'; end if;
if not exists(select 1 from public.players where id=p_player and not fixed_member) then raise exception 'Ikke en gæst'; end if;
perform public.set_registration(p_day,p_player,'registered');
update public.registrations set invited_by=coalesce(invited_by,v_member) where day_id=p_day and player_id=p_player; end $$;
create or replace function public.available_member_names() returns table(id uuid,name text) language sql security invoker set search_path='' as $$ select * from padel_private.available_member_names() $$;
create or replace function public.request_profile(p_player uuid,p_phone text) returns void language sql security invoker set search_path='' as $$ select padel_private.request_profile(p_player,p_phone) $$;
create or replace function public.list_profile_requests() returns table(user_id uuid,player_id uuid,email text) language sql security invoker set search_path='' as $$ select * from padel_private.list_profile_requests() $$;
create or replace function public.approve_profile(p_user uuid) returns void language sql security invoker set search_path='' as $$ select padel_private.approve_profile(p_user) $$;
create or replace function public.create_guest(p_name text) returns void language sql security invoker set search_path='' as $$ select padel_private.create_guest(p_name) $$;
create or replace function public.invite_guest(p_day uuid,p_player uuid) returns void language sql security invoker set search_path='' as $$ select padel_private.invite_guest(p_day,p_player) $$;
do $$ declare f record; begin for f in select n.nspname,p.proname,pg_get_function_identity_arguments(p.oid) args from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','padel_private') and p.proname in ('member_id','available_member_names','request_profile','list_profile_requests','approve_profile','create_guest','invite_guest') loop execute format('revoke all on function %I.%I(%s) from public, anon, authenticated',f.nspname,f.proname,f.args); execute format('grant execute on function %I.%I(%s) to authenticated',f.nspname,f.proname,f.args); if f.proname='available_member_names' then execute format('grant execute on function %I.%I(%s) to anon',f.nspname,f.proname,f.args); end if; end loop; end $$;
notify pgrst,'reload schema';
commit;
