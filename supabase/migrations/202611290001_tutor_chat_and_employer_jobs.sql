-- Tutor chat + employer job postings. Additive only: no existing row, policy
-- or earlier migration is changed.

-- 1. A chat reply can carry something Clario made on request (summary, chart,
--    plan or slides). The artifact stays in generated_artifacts; the message
--    just points at it.
alter table public.chat_messages
  add column if not exists artifact_id uuid references public.generated_artifacts (id) on delete set null;

create index if not exists chat_messages_artifact_idx
  on public.chat_messages (artifact_id) where artifact_id is not null;

-- 2. Jobs posted by companies on Clario. Any signed-in user can read open
--    postings (they are shown to job seekers); only the poster can change them.
create table if not exists public.employer_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  company text not null check (char_length(company) between 1 and 120),
  title text not null check (char_length(title) between 1 and 120),
  location text not null default '' check (char_length(location) <= 120),
  remote boolean not null default false,
  job_type text not null default 'full-time' check (job_type in ('full-time', 'part-time', 'contract', 'internship')),
  description text not null check (char_length(description) between 1 and 6000),
  apply_url text not null check (char_length(apply_url) <= 500),
  skills text[] not null default '{}',
  salary text not null default '' check (char_length(salary) <= 80),
  status text not null default 'active' check (status in ('active', 'closed')),
  created_at timestamptz not null default now()
);

create index if not exists employer_jobs_status_created_idx
  on public.employer_jobs (status, created_at desc);
create index if not exists employer_jobs_user_created_idx
  on public.employer_jobs (user_id, created_at desc);

alter table public.employer_jobs enable row level security;

revoke all on public.employer_jobs from anon;
grant select, insert, update, delete on public.employer_jobs to authenticated;

create policy "employer_jobs_read_open_or_own"
  on public.employer_jobs
  for select
  to authenticated
  using (status = 'active' or user_id = (select auth.uid()));

create policy "employer_jobs_insert_own"
  on public.employer_jobs
  for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy "employer_jobs_update_own"
  on public.employer_jobs
  for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "employer_jobs_delete_own"
  on public.employer_jobs
  for delete
  to authenticated
  using (user_id = (select auth.uid()));
