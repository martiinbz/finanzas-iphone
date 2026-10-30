begin;

create table if not exists public.finance_snapshots (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null,
  revision bigint not null check (revision > 0),
  request_id uuid not null,
  updated_at timestamptz not null default clock_timestamp(),
  constraint finance_payload_size check (octet_length(payload::text) <= 25000000),
  constraint finance_payload_version check (payload->>'version' = '1')
);

alter table public.finance_snapshots enable row level security;
revoke all on table public.finance_snapshots from public, anon, authenticated;
grant select on table public.finance_snapshots to authenticated;
drop policy if exists finance_owner_read on public.finance_snapshots;
create policy finance_owner_read on public.finance_snapshots for select
  to authenticated using ((select auth.uid()) = user_id);

-- Only the authenticated CAS operation can write; clients cannot bypass revision checks.
create or replace function public.put_finance_snapshot(
  p_user_id uuid, p_payload jsonb, p_expected_revision bigint, p_request_id uuid
) returns setof public.finance_snapshots
language plpgsql security definer set search_path = pg_catalog
as $$
declare
  owner_id uuid := auth.uid();
  current_row public.finance_snapshots%rowtype;
  book jsonb;
begin
  if owner_id is null or owner_id is distinct from p_user_id then
    raise exception 'Acceso denegado al libro de otro usuario' using errcode = '42501';
  end if;
  if p_expected_revision is null or p_expected_revision < 0 or p_expected_revision >= 9223372036854775807
     or p_request_id is null then
    raise exception 'Revisión o identificador de petición no válido' using errcode = '22023';
  end if;
  book := p_payload->'ledger';
  if p_payload is null or jsonb_typeof(p_payload) <> 'object'
     or p_payload->>'version' is distinct from '1'
     or jsonb_typeof(book) is distinct from 'object'
     or jsonb_typeof(book->'accounts') is distinct from 'array'
     or jsonb_typeof(book->'categories') is distinct from 'array'
     or jsonb_typeof(book->'entries') is distinct from 'array'
     or octet_length(p_payload::text) > 25000000 then
    raise exception 'Formato de libro no válido' using errcode = '22023';
  end if;
  if jsonb_array_length(book->'accounts') > 10000
     or jsonb_array_length(book->'categories') > 10000
     or jsonb_array_length(book->'entries') > 100000 then
    raise exception 'Demasiados registros' using errcode = '22023';
  end if;

  select * into current_row from public.finance_snapshots where user_id = owner_id for update;
  if found then
    if current_row.request_id = p_request_id then
      if current_row.payload is distinct from p_payload then
        raise exception 'Petición reutilizada con otros datos' using errcode = '22023';
      end if;
      return next current_row;
      return;
    end if;
    if current_row.revision <> p_expected_revision then
      raise exception 'revision_conflict' using errcode = '40001';
    end if;
    update public.finance_snapshots
      set payload = p_payload, revision = current_row.revision + 1,
          request_id = p_request_id, updated_at = clock_timestamp()
      where user_id = owner_id returning * into current_row;
  else
    if p_expected_revision <> 0 then
      raise exception 'revision_conflict' using errcode = '40001';
    end if;
    insert into public.finance_snapshots(user_id, payload, revision, request_id)
      values(owner_id, p_payload, 1, p_request_id)
      on conflict(user_id) do nothing returning * into current_row;
    if not found then
      raise exception 'revision_conflict' using errcode = '40001';
    end if;
  end if;
  return next current_row;
end;
$$;

revoke all on function public.put_finance_snapshot(uuid,jsonb,bigint,uuid) from public, anon;
grant execute on function public.put_finance_snapshot(uuid,jsonb,bigint,uuid) to authenticated;

comment on table public.finance_snapshots is 'Private per-user finance books. Writes require authenticated compare-and-swap RPC.';
comment on function public.put_finance_snapshot(uuid,jsonb,bigint,uuid) is 'Owner-only, idempotent, atomic snapshot save with optimistic concurrency.';

commit;
