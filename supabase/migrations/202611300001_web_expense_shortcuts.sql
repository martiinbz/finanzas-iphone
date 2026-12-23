begin;

create table if not exists public.finance_expense_keys (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  account_id uuid not null,
  token_hash bytea not null unique
);
alter table public.finance_expense_keys enable row level security;
revoke all on public.finance_expense_keys from public, anon, authenticated;

create or replace function public.finance_expense_key(p_action text, p_account uuid default null)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  owner uuid := auth.uid();
  token text;
  selected uuid;
begin
  if owner is null then
    raise exception 'Inicia sesión en Finanzas.' using errcode='42501';
  end if;
  if p_action = 'status' then
    select account_id into selected from public.finance_expense_keys where owner_id=owner;
    return jsonb_build_object('account', selected);
  elsif p_action = 'revoke' then
    delete from public.finance_expense_keys where owner_id=owner;
    return jsonb_build_object('account', null);
  elsif p_action is distinct from 'create' then
    raise exception 'Acción no válida.' using errcode='22023';
  end if;
  if p_account is null or not exists (
    select 1 from public.finance_snapshots s,
    lateral jsonb_array_elements(s.payload#>'{ledger,accounts}') a
    where s.user_id=owner and lower(a->>'id')=p_account::text and a->>'isArchived'='false'
  ) then
    raise exception 'Sincroniza una cuenta activa antes de vincular el atajo.' using errcode='22023';
  end if;
  token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.finance_expense_keys(owner_id,account_id,token_hash)
    values(owner,p_account,sha256(convert_to(token,'UTF8')))
    on conflict(owner_id) do update set account_id=excluded.account_id,token_hash=excluded.token_hash;
  return jsonb_build_object('account',p_account,'token',token);
end;
$$;

create or replace function public.finance_expense_shortcut(
  p_token text, p_action text, p_category uuid default null, p_amount bigint default null,
  p_concept text default null, p_day date default null, p_request uuid default null
) returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  link public.finance_expense_keys%rowtype;
  snap public.finance_snapshots%rowtype;
  account jsonb;
  category jsonb;
  options jsonb;
  expense jsonb;
  previous jsonb;
  book_zone text;
  concept text := btrim(p_concept);
begin
  if p_token is null or length(p_token)<>64 or p_token !~ '^[0-9a-f]+$' then
    raise exception 'Clave inválida o revocada.' using errcode='42501';
  end if;
  if p_action not in ('options','register') or p_action is null then
    raise exception 'Acción no válida.' using errcode='22023';
  end if;
  select * into link from public.finance_expense_keys
    where token_hash=sha256(convert_to(p_token,'UTF8')) for share;
  if not found then
    raise exception 'Clave inválida o revocada.' using errcode='42501';
  end if;
  if p_action='register' then
    select * into snap from public.finance_snapshots where user_id=link.owner_id for update;
  else
    select * into snap from public.finance_snapshots where user_id=link.owner_id;
  end if;
  select a into account from jsonb_array_elements(snap.payload#>'{ledger,accounts}') a
    where lower(a->>'id')=link.account_id::text and a->>'isArchived'='false';
  if account is null then
    raise exception 'La cuenta del atajo ya no está activa. Vuelve a vincularlo en Finanzas.' using errcode='22023';
  end if;
  book_zone := coalesce(snap.payload#>>'{ledger,timeZoneIdentifier}','GMT');

  if p_action='options' then
    select coalesce(jsonb_agg(jsonb_build_object('id',c->>'id','name',c->>'name') order by c->>'name',c->>'id'),'[]'::jsonb)
      into options from jsonb_array_elements(snap.payload#>'{ledger,categories}') c where c->>'kind'='expense';
    return jsonb_build_object('categories',options,'requestId',gen_random_uuid(),
      'today',(clock_timestamp() at time zone book_zone)::date);
  end if;

  if p_request is null or p_category is null or p_amount is null or p_amount not between 1 and 1000000000000
     or concept is null or char_length(concept) not between 1 and 300 or p_day is null
     or p_day not between date '0001-01-01' and date '5138-11-16'
     or p_day < ((account->>'openingDate')::timestamptz at time zone book_zone)::date then
    raise exception 'Importe, concepto o fecha no válidos para esta cuenta.' using errcode='22023';
  end if;
  select c into category from jsonb_array_elements(snap.payload#>'{ledger,categories}') c
    where lower(c->>'id')=p_category::text and c->>'kind'='expense';
  if category is null then
    raise exception 'La categoría de gasto ya no existe.' using errcode='22023';
  end if;
  expense := jsonb_build_object('id',p_request,'kind','expense','amount',p_amount,
    'accountID',account->>'id','categoryID',category->>'id','concept',concept,'note','',
    'date',to_char((p_day::timestamp at time zone book_zone) at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"'));
  select e into previous from jsonb_array_elements(snap.payload#>'{ledger,entries}') e
    where lower(e->>'id')=p_request::text;
  if previous is not null then
    if previous=expense then return jsonb_build_object('saved',true); end if;
    raise exception 'Esta petición ya se utilizó.' using errcode='22023';
  end if;
  if jsonb_array_length(snap.payload#>'{ledger,entries}')>=100000 then
    raise exception 'El libro alcanzó el límite de movimientos.' using errcode='22023';
  end if;
  update public.finance_snapshots set
    payload=jsonb_set(snap.payload,'{ledger,entries}',(snap.payload#>'{ledger,entries}') || jsonb_build_array(expense)),
    revision=snap.revision+1,request_id=gen_random_uuid(),updated_at=clock_timestamp()
    where user_id=link.owner_id;
  return jsonb_build_object('saved',true);
end;
$$;

revoke all on function public.finance_expense_key(text,uuid) from public, anon;
grant execute on function public.finance_expense_key(text,uuid) to authenticated;
revoke all on function public.finance_expense_shortcut(text,text,uuid,bigint,text,date,uuid) from public, authenticated;
grant execute on function public.finance_expense_shortcut(text,text,uuid,bigint,text,date,uuid) to anon;
commit;
