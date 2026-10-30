-- Run in the SQL editor as project owner. Everything below rolls back, including test users.
begin;
insert into auth.users(id,email,aud,role,created_at,updated_at)
values
 ('f1000000-0000-0000-0000-000000000001','finanzas-rls-a@example.invalid','authenticated','authenticated',now(),now()),
 ('f1000000-0000-0000-0000-000000000002','finanzas-rls-b@example.invalid','authenticated','authenticated',now(),now());

set local role authenticated;
set local request.jwt.claims = '{"sub":"f1000000-0000-0000-0000-000000000001","role":"authenticated"}';
do $$
declare
  body jsonb := '{"version":1,"ledger":{"accounts":[],"categories":[],"entries":[],"timeZoneIdentifier":"Europe/Madrid"}}';
  result public.finance_snapshots%rowtype;
begin
  select * into result from public.put_finance_snapshot(auth.uid(),body,0,'f2000000-0000-0000-0000-000000000001');
  assert result.revision = 1, 'First revision must be one';
  select * into result from public.put_finance_snapshot(auth.uid(),body,0,'f2000000-0000-0000-0000-000000000001');
  assert result.revision = 1, 'Retry must be idempotent';
  begin
    perform public.put_finance_snapshot(auth.uid(),body,0,'f2000000-0000-0000-0000-000000000002');
    raise exception 'Stale revision was accepted';
  exception when serialization_failure then null;
  end;
  begin
    perform public.put_finance_snapshot('f1000000-0000-0000-0000-000000000002',body,0,'f2000000-0000-0000-0000-000000000003');
    raise exception 'Spoofed user ID was accepted';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.finance_snapshots(user_id,payload,revision,request_id)
      values(auth.uid(),body,9,gen_random_uuid());
    raise exception 'Direct insert bypassed CAS';
  exception when insufficient_privilege then null;
  end;
  assert (select count(*) from public.finance_snapshots) = 1, 'Owner cannot read own book';
end $$;

set local request.jwt.claims = '{"sub":"f1000000-0000-0000-0000-000000000002","role":"authenticated"}';
do $$
begin
  assert (select count(*) from public.finance_snapshots) = 0, 'User B read user A';
  begin
    update public.finance_snapshots set revision = 100 where user_id = 'f1000000-0000-0000-0000-000000000001';
    raise exception 'Direct update bypassed CAS';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
do $$
begin
  begin
    perform 1 from public.finance_snapshots;
    raise exception 'Anonymous read was accepted';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.put_finance_snapshot('f1000000-0000-0000-0000-000000000001','{}',0,gen_random_uuid());
    raise exception 'Anonymous RPC was accepted';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
rollback;
select 'PASS: owner read, cross-user isolation, anonymous denial, idempotency, CAS, spoofing and direct-write denial' as verification;
