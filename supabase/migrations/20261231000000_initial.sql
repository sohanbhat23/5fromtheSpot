-- Run in a new Supabase SQL Editor. All application tables deny direct browser access.
-- Data belongs to the verified Auth user; server API validates ownership and payload.
begin;
create table if not exists public.account_progress (
 user_id uuid primary key references auth.users(id) on delete cascade,
 payload text not null check (octet_length(payload) <= 850000),
 updated_at text not null
);
create table if not exists public.statistics_cache (
 cache_key text primary key,
 payload text not null,
 updated_at text not null
);
create table if not exists public.research_trials (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 cohort text not null check (cohort in ('train','holdout')),
 tier text not null check (tier in ('amateur','professional')),
 forecast double precision not null check (forecast between 0.005 and 0.8),
 status text not null check (status in ('started','complete')),
 protocol text not null, model_version text not null,
 created_at text not null,
 goals integer check (goals between 0 and 20),
 check ((status='started' and goals is null) or (status='complete' and goals is not null))
);
create index if not exists research_completed_version_idx on public.research_trials(model_version, status, owner_id);
alter table public.account_progress enable row level security;
alter table public.statistics_cache enable row level security;
alter table public.research_trials enable row level security;
revoke all on public.account_progress, public.statistics_cache, public.research_trials from anon, authenticated;
grant select, insert, update, delete on public.account_progress, public.statistics_cache, public.research_trials to service_role;
commit;
