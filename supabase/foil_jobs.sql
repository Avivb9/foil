-- Background page tests: a run list that carries on when the browser tab is closed.
-- NOT APPLIED. Apply it once, after reading it, with: Supabase → SQL editor, or `supabase db push`.
-- Adds one table and five functions, and one schedule. Changes nothing that exists.
-- To undo: select cron.unschedule('foil-jobs'); drop table saas.foil_jobs cascade; drop the five functions.

create table saas.foil_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  deal_id text not null,
  status text not null default 'running' check (status in ('running', 'done', 'stopped', 'failed')),
  queue jsonb not null,
  done integer not null default 0,
  misses integer not null default 0,
  -- Every time a run is handed out. A job that keeps crashing ends instead of using up the plan.
  claims integer not null default 0,
  error text,
  payload jsonb not null,
  origin text not null,
  -- Lets the schedule work on this job, and nothing else.
  token uuid not null default gen_random_uuid(),
  -- Who is doing a run right now. When the time passes, someone else may take over.
  lease uuid,
  lease_until timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table saas.foil_jobs enable row level security;
revoke all on saas.foil_jobs from public, anon, authenticated;
-- One test at a time for each page test, however many tabs are open.
create unique index foil_jobs_one_running on saas.foil_jobs (user_id, deal_id) where status = 'running';
create index foil_jobs_due on saas.foil_jobs (lease_until) where status = 'running';

create function saas.foil_job_json(j saas.foil_jobs) returns jsonb
language sql stable set search_path to '' as $$
  select jsonb_build_object('id', j.id, 'dealId', j.deal_id, 'status', j.status, 'done', j.done, 'total', jsonb_array_length(j.queue), 'error', j.error, 'by', j.payload->>'by')
$$;

-- Starts a job, or returns the one already running for this page test.
create function public.saas_foil_job_start(p_secret text, p_user uuid, p_deal text, p_origin text, p_queue jsonb, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare j saas.foil_jobs;
begin
  perform saas.check_secret('foil', p_secret);
  if jsonb_array_length(p_queue) not between 1 and 40 then raise exception 'bad queue'; end if;
  insert into saas.foil_jobs (user_id, deal_id, queue, payload, origin) values (p_user, p_deal, p_queue, p_payload, p_origin)
  on conflict (user_id, deal_id) where status = 'running' do nothing returning * into j;
  if j.id is null then
    select * into j from saas.foil_jobs where user_id = p_user and deal_id = p_deal and status = 'running';
  end if;
  return saas.foil_job_json(j);
end $$;

-- Takes the next run of a job for 130 seconds: longer than one server call may last.
create function public.saas_foil_job_claim(p_secret text, p_id uuid, p_user uuid, p_token uuid) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare j saas.foil_jobs;
begin
  perform saas.check_secret('foil', p_secret);
  update saas.foil_jobs set status = 'failed', error = 'Foil could not finish this test. Finished runs are saved.', updated_at = now()
  where id = p_id and status = 'running' and lease_until <= now() and claims >= jsonb_array_length(queue) + 6;
  update saas.foil_jobs set lease = gen_random_uuid(), lease_until = now() + interval '130 seconds', claims = claims + 1, updated_at = now()
  where id = p_id and status = 'running' and lease_until <= now() and (user_id = p_user or token = p_token)
  returning * into j;
  if j.id is null then return null; end if;
  return saas.foil_job_json(j) || jsonb_build_object('userId', j.user_id, 'lease', j.lease, 'misses', j.misses, 'origin', j.origin, 'queue', j.queue, 'payload', j.payload);
end $$;

-- Ends a run. Two misses in a row, or one that cannot be fixed by waiting, end the job.
create function public.saas_foil_job_report(p_secret text, p_id uuid, p_lease uuid, p_error text, p_final boolean) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare j saas.foil_jobs;
begin
  perform saas.check_secret('foil', p_secret);
  update saas.foil_jobs set
    done = done + case when p_error is null then 1 else 0 end,
    misses = case when p_error is null then 0 else misses + 1 end,
    error = p_error,
    status = case
      when status <> 'running' then status
      when p_error is null and done + 1 >= jsonb_array_length(queue) then 'done'
      when p_error is not null and (p_final or misses >= 1) then 'failed'
      else 'running' end,
    -- After a miss, wait a little before the next try.
    lease = null, lease_until = now() + case when p_error is null then interval '0' else interval '20 seconds' end, updated_at = now()
  where id = p_id and lease = p_lease
  returning * into j;
  if j.id is null then select * into j from saas.foil_jobs where id = p_id; end if;
  return saas.foil_job_json(j);
end $$;

-- The signed-in customer: the latest job of one page test, and a way to stop it.
create function public.saas_foil_job(p_deal text) returns jsonb
language sql stable security definer set search_path to '' as $$
  select saas.foil_job_json(j) from saas.foil_jobs j where j.user_id = auth.uid() and j.deal_id = p_deal order by j.created_at desc limit 1
$$;
create function public.saas_foil_job_stop(p_id uuid) returns void
language sql security definer set search_path to '' as $$
  update saas.foil_jobs set status = 'stopped', updated_at = now() where id = p_id and user_id = auth.uid() and status = 'running'
$$;

revoke all on function saas.foil_job_json(saas.foil_jobs) from public;
revoke all on function public.saas_foil_job(text), public.saas_foil_job_stop(uuid) from public, anon;
grant execute on function public.saas_foil_job(text), public.saas_foil_job_stop(uuid) to authenticated;
-- The server calls these with the publishable key; the secret inside is what lets it in.
grant execute on function public.saas_foil_job_start(text, uuid, text, text, jsonb, jsonb), public.saas_foil_job_claim(text, uuid, uuid, uuid), public.saas_foil_job_report(text, uuid, uuid, text, boolean) to anon, authenticated;

-- Every minute: wake jobs nobody has worked on for 30 seconds, five at a time. An open page keeps its own job busy.
select cron.schedule('foil-jobs', '* * * * *', $cron$
  select net.http_post(
    url := j.origin || '/api/runs/step',
    body := jsonb_build_object('jobId', j.id, 'token', j.token),
    headers := '{"Content-Type": "application/json"}'::jsonb,
    timeout_milliseconds := 2000)
  from (
    select id, token, origin from saas.foil_jobs
    where status = 'running' and lease_until < now() - interval '30 seconds'
    order by lease_until limit 5
  ) j
$cron$);
