begin;

create table public.finance_monthly_push (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique check (length(endpoint) <= 2048 and endpoint ~ '^https://([a-z0-9-]+[.]push[.]apple[.]com|fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|[a-z0-9.-]+[.]notify[.]windows[.]com)/[^[:space:]]+$'),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth_key text not null check (auth_key ~ '^[A-Za-z0-9_-]{22}$'),
  created_at timestamptz not null default now(),
  sent_month date,
  claim_id uuid,
  claim_until timestamptz
);

create table public.finance_monthly_push_dispatch (
  secret_hash bytea primary key check (octet_length(secret_hash)=32)
);

alter table public.finance_monthly_push enable row level security;
alter table public.finance_monthly_push_dispatch enable row level security;
revoke all on public.finance_monthly_push, public.finance_monthly_push_dispatch from public, anon, authenticated;

create function public.finance_monthly_push_preference(p_endpoint text,p_action text,p_p256dh text default null,p_auth text default null)
returns boolean language plpgsql security definer set search_path=pg_catalog as $$
declare owner uuid:=auth.uid();
begin
  if owner is null then raise exception 'Inicia sesión' using errcode='42501'; end if;
  if p_action='enable' then
    insert into public.finance_monthly_push(user_id,endpoint,p256dh,auth_key)
      values(owner,p_endpoint,p_p256dh,p_auth)
      on conflict(endpoint) do update set p256dh=excluded.p256dh,auth_key=excluded.auth_key
      where finance_monthly_push.user_id=owner;
    if not found then raise exception 'La suscripción pertenece a otra sesión' using errcode='42501'; end if;
    return true;
  elsif p_action='disable' then
    delete from public.finance_monthly_push where user_id=owner and endpoint=p_endpoint;
    return false;
  elsif p_action='status' then
    return exists(select 1 from public.finance_monthly_push where user_id=owner and endpoint=p_endpoint);
  end if;
  raise exception 'Acción inválida' using errcode='22023';
end;
$$;
revoke all on function public.finance_monthly_push_preference(text,text,text,text) from public, anon;
grant execute on function public.finance_monthly_push_preference(text,text,text,text) to authenticated;

create function public.finance_monthly_push_job(
  p_secret text,p_action text,p_id uuid default null,p_month date default null,
  p_cutoff timestamptz default null,p_claim uuid default null
)
returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare result jsonb;
begin
  if length(p_secret) is distinct from 64 or not exists (
    select 1 from public.finance_monthly_push_dispatch
    where secret_hash=sha256(convert_to(p_secret,'UTF8'))
  ) then raise exception 'Acceso denegado' using errcode='42501'; end if;
  if p_action='list' then
    select coalesce(jsonb_agg(to_jsonb(x)),'[]') into result from (
      select s.id,s.sent_month,s.created_at,b.payload->'ledger' as ledger
      from public.finance_monthly_push s join public.finance_snapshots b using(user_id)
      where (p_id is null or s.id>p_id)
        and (s.sent_month is null or s.sent_month < (date_trunc('month', now() at time zone 'UTC') - interval '1 month')::date)
      order by s.id limit 25
    ) x;
  elsif p_action='claim' then
    update public.finance_monthly_push
      set claim_id=p_claim,claim_until=now()+interval '10 minutes'
      where id=p_id and created_at<p_cutoff and (sent_month is null or sent_month<p_month)
        and (claim_until is null or claim_until<now()) and p_claim is not null
      returning jsonb_build_object('endpoint',endpoint,'keys',jsonb_build_object('p256dh',p256dh,'auth',auth_key)) into result;
  elsif p_action='sent' then
    update public.finance_monthly_push set sent_month=p_month,claim_id=null,claim_until=null
      where id=p_id and claim_id=p_claim;
  elsif p_action='retry' then
    update public.finance_monthly_push set claim_id=null,claim_until=null where id=p_id and claim_id=p_claim;
  elsif p_action='expired' then
    delete from public.finance_monthly_push where id=p_id and claim_id=p_claim;
  else
    raise exception 'Acción inválida' using errcode='22023';
  end if;
  return result;
end;
$$;
revoke all on function public.finance_monthly_push_job(text,text,uuid,date,timestamptz,uuid) from public, authenticated;
grant execute on function public.finance_monthly_push_job(text,text,uuid,date,timestamptz,uuid) to anon;
commit;
