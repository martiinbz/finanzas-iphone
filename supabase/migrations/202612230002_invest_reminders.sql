begin;
alter table public.finance_monthly_push add column if not exists investment_sent date;
create or replace function public.finance_investment_push_job(
  p_secret text,p_action text,p_id uuid default null,p_month date default null,
  p_cutoff timestamptz default null,p_claim uuid default null
) returns jsonb language plpgsql security definer set search_path=pg_catalog as $$
declare result jsonb;
begin
  if length(p_secret) is distinct from 64 or not exists (
    select 1 from public.finance_monthly_push_dispatch
    where secret_hash=sha256(convert_to(p_secret,'UTF8'))
  ) then raise exception 'Acceso denegado' using errcode='42501'; end if;
  if p_action='list' then
    select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]') into result from (
      select s.id,s.investment_sent,b.payload#>'{ledger,investments}' as portfolio
      from public.finance_monthly_push s join public.finance_snapshots b using(user_id)
      where (p_id is null or s.id>p_id) and b.payload#>'{ledger,investments,assets,0}' is not null
      order by s.id limit 25
    ) x;
  elsif p_action='claim' then
    update public.finance_monthly_push set claim_id=p_claim,claim_until=now()+interval '10 minutes'
      where id=p_id and (investment_sent is null or investment_sent<p_month)
        and (claim_until is null or claim_until<now()) and p_claim is not null
      returning jsonb_build_object('endpoint',endpoint,'keys',jsonb_build_object('p256dh',p256dh,'auth',auth_key)) into result;
  elsif p_action='sent' then
    update public.finance_monthly_push set investment_sent=p_month,claim_id=null,claim_until=null
      where id=p_id and claim_id=p_claim;
  elsif p_action in ('expired','retry') then
    return public.finance_monthly_push_job(p_secret,p_action,p_id,p_month,p_cutoff,p_claim);
  else raise exception 'Acción inválida'; end if;
  return result;
end;
$$;
revoke all on function public.finance_investment_push_job(text,text,uuid,date,timestamptz,uuid) from public,authenticated;
grant execute on function public.finance_investment_push_job(text,text,uuid,date,timestamptz,uuid) to anon;
commit;
