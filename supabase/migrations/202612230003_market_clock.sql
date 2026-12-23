-- Only public instrument codes leave Supabase. Never schedule writes to individual ledgers here.
begin;
create extension if not exists pg_cron;
create extension if not exists pg_net;
create schema if not exists finance_market;
revoke all on schema finance_market from public,anon,authenticated;
create table if not exists finance_market.requests(
  id bigint primary key, code text not null, requested_at timestamptz not null default now()
);
create table if not exists finance_market.latest(
  code text primary key, data jsonb not null, requested_at timestamptz not null
);
create or replace function public.finance_market_prices()
returns jsonb language sql stable security definer set search_path=pg_catalog as $$
  select coalesce(jsonb_object_agg(code,data),'{}'::jsonb) from finance_market.latest
  where requested_at > now() - interval '7 days';
$$;
revoke all on function public.finance_market_prices() from public;
grant execute on function public.finance_market_prices() to authenticated;
create or replace function finance_market.tick() returns void
language plpgsql set search_path=pg_catalog as $$
declare
  t timestamp := now() at time zone 'Europe/Berlin';
  r record;
  q jsonb;
  instrument text;
begin
  for r in select a.*,b.status_code,b.content from finance_market.requests a
    join net._http_response b on b.id=a.id order by a.requested_at
  loop
    if r.status_code=200 then
      begin
        q := r.content::jsonb;
        if q->>'code'=r.code and q->>'currency'='EUR' and jsonb_typeof(q->'value')='number'
          and (q->>'value')::numeric>0 and (q->>'date')::date<=t::date then
          insert into finance_market.latest values(r.code,q,r.requested_at)
          on conflict(code) do update set data=excluded.data,requested_at=excluded.requested_at
          where excluded.data->>'date'>=finance_market.latest.data->>'date'
            and excluded.requested_at>finance_market.latest.requested_at;
        end if;
      exception when data_exception then null;
      end;
    end if;
    delete from finance_market.requests where id=r.id;
  end loop;
  delete from finance_market.requests where requested_at<now()-interval '15 minutes';
  foreach instrument in array array['BTC','IE00B4ND3602','IE00BYX5NX33','IE00B42W4L06','IE000QAZP7L2'] loop
    if instrument='IE00B4ND3602' then
      continue when extract(isodow from t)>5 or t::time not between time '09:00' and time '17:45'
        or mod(extract(minute from t)::int,5)<>0;
    elsif instrument<>'BTC' then
      continue when mod(extract(minute from t)::int,30)<>0;
    end if;
    insert into finance_market.requests(id,code) values(
      net.http_get(url:='https://finanzas-martiinbz.vercel.app/api/cotizacion?latest=1&code='||instrument,
        timeout_milliseconds:=15000),instrument);
  end loop;
end;
$$;
revoke all on function finance_market.tick() from public,anon,authenticated;
select cron.schedule('finance-market-clock','* * * * *','select finance_market.tick()');
commit;
