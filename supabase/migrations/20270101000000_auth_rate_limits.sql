-- Server-only, durable fixed-window authentication quotas. No raw email or IP stored.
begin;
create table if not exists public.auth_rate_limits (
  scope text not null, subject_hash text not null,
  bucket_start timestamptz not null, hits integer not null check (hits > 0),
  primary key (scope, subject_hash, bucket_start)
);
create index if not exists auth_rate_limits_expiry on public.auth_rate_limits(bucket_start);
alter table public.auth_rate_limits enable row level security;
revoke all on public.auth_rate_limits from public, anon, authenticated;
grant select, insert, update, delete on public.auth_rate_limits to service_role;

create or replace function public.consume_auth_rate_limit(p_action text, p_email_hash text, p_ip_hash text)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  t timestamptz := clock_timestamp();
  item record;
  bucket timestamptz;
  changed integer;
  retry_seconds integer := 0;
begin
  if p_action is null or p_action not in ('otp','verify') or
     p_email_hash is null or p_email_hash !~ '^[0-9a-f]{64}$' or
     p_ip_hash is null or p_ip_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid quota request';
  end if;
  -- Bounded expiry cleanup; skip busy rows rather than holding up sign-in.
  delete from public.auth_rate_limits where (scope,subject_hash,bucket_start) in
    (select scope,subject_hash,bucket_start from public.auth_rate_limits
     where bucket_start < t - interval '1 hour' order by bucket_start
     limit 100 for update skip locked);
  begin
    -- Fixed ordering avoids lock cycles. Roll back all increments if a quota is full.
    for item in select * from (values
      (p_action||':email',p_email_hash,900,case when p_action='otp' then 3 else 10 end),
      (p_action||':ip',p_ip_hash,600,case when p_action='otp' then 10 else 40 end),
      (p_action||':global','global',600,case when p_action='otp' then 120 else 600 end)
    ) as quota(scope, subject_hash, seconds, maximum)
    loop
      bucket := to_timestamp(floor(extract(epoch from t)/item.seconds)*item.seconds);
      insert into public.auth_rate_limits as limits(scope,subject_hash,bucket_start,hits)
      values(item.scope,item.subject_hash,bucket,1)
      on conflict (scope,subject_hash,bucket_start) do update set hits=limits.hits+1
      where limits.hits < item.maximum;
      get diagnostics changed = row_count;
      if changed=0 then
        retry_seconds := greatest(1,ceil(extract(epoch from bucket + make_interval(secs=>item.seconds) - t))::integer);
        raise exception using errcode='P0001',message='auth_quota_exceeded';
      end if;
    end loop;
  exception when raise_exception then
    if sqlerrm <> 'auth_quota_exceeded' then raise; end if;
    return retry_seconds;
  end;
  return 0;
end;
$$;
revoke all on function public.consume_auth_rate_limit(text,text,text) from public, anon, authenticated;
grant execute on function public.consume_auth_rate_limit(text,text,text) to service_role;
commit;
