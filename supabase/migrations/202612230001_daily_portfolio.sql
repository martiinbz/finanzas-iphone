begin;
-- Same server-only job secret as monthly notifications. No direct table grants.
create or replace function public.finance_daily_job(
  p_secret text, p_after uuid default null, p_owner uuid default null,
  p_revision bigint default null, p_rows jsonb default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare result jsonb;
begin
  if length(p_secret) is distinct from 64 or not exists (
    select 1 from public.finance_monthly_push_dispatch
    where secret_hash=sha256(convert_to(p_secret,'UTF8'))
  ) then raise exception 'Acceso denegado' using errcode='42501'; end if;
  if p_owner is null then
    select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]') into result from (
      select user_id as id,revision,jsonb_build_object(
        'assets',inv->'assets','history',jsonb_build_array(inv->'history'->-1),
        'daily',case when inv->'daily'->-1 is null then '[]'::jsonb else jsonb_build_array(inv->'daily'->-1) end
      ) as portfolio
      from public.finance_snapshots s
      cross join lateral (select s.payload#>'{ledger,investments}' as inv) q
      where (p_after is null or user_id>p_after) and inv->'assets'->0 is not null
      and inv->'history'->0 is not null
      order by user_id limit 20
    ) x;
    return result;
  end if;
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 367
    or exists(select from jsonb_array_elements(p_rows) r where r->>'date' is null or
      jsonb_typeof(r->'positions') is distinct from 'array')
    then raise exception 'Cierre no válido'; end if;
  update public.finance_snapshots s set
    payload=jsonb_set(s.payload,'{ledger,investments,daily}',(
      select jsonb_agg(entry order by entry->>'date') from (
        select distinct on (r->>'date') r as entry
        from jsonb_array_elements(coalesce(s.payload#>'{ledger,investments,daily}','[]'::jsonb)||p_rows) r
        order by r->>'date', (r->>'source'='scheduled') desc
      ) merged
    )), revision=s.revision+1,request_id=gen_random_uuid(),updated_at=clock_timestamp()
  where s.user_id=p_owner and s.revision=p_revision and s.payload#>'{ledger,investments,assets}' is not null;
  return to_jsonb(found);
end;
$$;
revoke all on function public.finance_daily_job(text,uuid,uuid,bigint,jsonb) from public;
grant execute on function public.finance_daily_job(text,uuid,uuid,bigint,jsonb) to anon,authenticated;
commit;
