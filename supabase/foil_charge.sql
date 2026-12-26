-- Charging: test limits on the server, deleting a test for real, a monthly limit on AI spending,
-- and a way to see how many people get how far.
-- NOT APPLIED. Apply it once, after reading it, with: Supabase → SQL editor, or `supabase db push`.
-- Adds two tables and five functions. Changes nothing that exists, and works with or without foil_jobs.sql and foil_teams.sql.
-- To undo: drop table saas.foil_ai_spend, saas.foil_addresses;
--          drop function public.saas_foil_server_tests, public.saas_foil_test_delete, public.saas_foil_server_spend, public.saas_foil_address_entered, saas.foil_funnel;
--
-- After applying it, set VITE_CHARGE=on and FOIL_AI_BUDGET_USD on Vercel, and redeploy. See “The AI bill” in LAUNCH.md.

-- ── Page tests ─────────────────────────────────────────────────────────────

-- How many other page tests this person has open: the ones with at least one run. A draft that nobody kept
-- has none, so it never takes up a place that the customer cannot see.
-- Null when the test asked about already has a run, because a test that was started may always go on.
create function public.saas_foil_server_tests(p_secret text, p_user uuid, p_deal text) returns integer
language plpgsql security definer set search_path to '' as $$
declare shared text[] := '{}'; n integer;
begin
  perform saas.check_secret('foil', p_secret);
  if exists (select 1 from saas.foil_runs r where r.user_id = p_user and r.deal_id = p_deal) then return null; end if;
  -- Shared tests have a limit of their own, in foil_teams.sql.
  if to_regclass('saas.foil_team_tests') is not null then
    execute 'select coalesce(array_agg(x.deal_id), ''{}'') from saas.foil_team_tests x join saas.foil_teams t on t.id = x.team_id where t.owner = $1 or x.shared_by = $1' into shared using p_user;
  end if;
  select count(distinct r.deal_id) into n from saas.foil_runs r where r.user_id = p_user and r.deal_id <> all (shared);
  return n;
end $$;

-- Deletes one of the caller's own tests: its page copies, and with them its runs, and any run list.
-- Returns how many copies there were.
create function public.saas_foil_test_delete(p_deal text) returns integer
language plpgsql security definer set search_path to '' as $$
declare me uuid := auth.uid(); held boolean := false; n integer;
begin
  if me is null then raise exception 'not signed in' using errcode = '42501'; end if;
  -- The copies of a shared test are kept under the team owner, and the whole team reads them.
  if to_regclass('saas.foil_team_tests') is not null then
    execute 'select exists (select 1 from saas.foil_team_tests x join saas.foil_teams t on t.id = x.team_id where t.owner = $1 and x.deal_id = $2 and x.state <> ''gone'')' into held using me, p_deal;
    if held then raise exception 'This test is shared with your team. Remove it for everyone, or make it private first.'; end if;
  end if;
  if to_regclass('saas.foil_jobs') is not null then
    execute 'delete from saas.foil_jobs where user_id = $1 and deal_id = $2' using me, p_deal;
  end if;
  delete from saas.foil_snapshots s where s.user_id = me and s.deal_id = p_deal;
  get diagnostics n = row_count;
  return n;
end $$;

-- ── AI spending ────────────────────────────────────────────────────────────

create table saas.foil_ai_spend (
  -- 'YYYY-MM', in UTC, like the monthly runs.
  month text primary key check (month ~ '^\d{4}-\d{2}$'),
  -- Millionths of a dollar.
  micros bigint not null default 0,
  calls bigint not null default 0,
  updated_at timestamptz not null default now()
);
alter table saas.foil_ai_spend enable row level security;
revoke all on saas.foil_ai_spend from public, anon, authenticated;

-- With a cap: takes p_micros out of the month's budget, or returns -1 and takes nothing.
-- Without a cap: corrects an amount taken earlier, once the real cost is known.
create function public.saas_foil_server_spend(p_secret text, p_month text, p_micros bigint, p_cap bigint) returns bigint
language plpgsql security definer set search_path to '' as $$
declare n bigint;
begin
  perform saas.check_secret('foil', p_secret);
  if p_cap is null then
    update saas.foil_ai_spend x set micros = greatest(0, x.micros + p_micros), updated_at = now() where x.month = p_month returning x.micros into n;
    return coalesce(n, 0);
  end if;
  if p_micros < 0 then raise exception 'bad amount'; end if;
  insert into saas.foil_ai_spend (month) values (p_month) on conflict (month) do nothing;
  -- One statement, so two calls at the same moment cannot both take the last of the budget.
  update saas.foil_ai_spend x set micros = x.micros + p_micros, calls = x.calls + 1, updated_at = now()
  where x.month = p_month and x.micros + p_micros <= p_cap returning x.micros into n;
  return coalesce(n, -1);
end $$;

-- ── How far people get ─────────────────────────────────────────────────────

-- Page addresses entered before signing up: one number a day, and nothing about who or which page.
create table saas.foil_addresses (
  day date primary key,
  n integer not null default 0
);
alter table saas.foil_addresses enable row level security;
revoke all on saas.foil_addresses from public, anon, authenticated;

create function public.saas_foil_address_entered() returns void
language plpgsql security definer set search_path to '' as $$
begin
  -- Anyone can call this, so one day can never hold more than a number that is clearly wrong.
  insert into saas.foil_addresses as x (day, n) values ((now() at time zone 'utc')::date, 1)
  on conflict (day) do update set n = least(x.n + 1, 100000);
end $$;

-- For the SQL editor: select * from saas.foil_funnel('2027-01-01');
-- Everything except the first line is worked out from what Foil keeps anyway, so nobody is tracked for it.
-- Each line counts people who signed up between the two dates, and how far they have got by now.
-- Someone who deleted all their tests counts as signed up only. Work on a shared test counts for the team owner.
create function saas.foil_funnel(p_from date, p_to date default current_date) returns table (step text, n bigint)
language sql stable set search_path to '' as $$
  with people as (
    select a.user_id, a.status, a.stripe_customer_id, a.stripe_subscription_id from saas.accounts a
    where a.product = 'foil' and a.created_at >= p_from and a.created_at < p_to + 1
  ), runs as (
    select r.user_id, r.variant, count(*) as k from saas.foil_runs r join people p on p.user_id = r.user_id group by r.user_id, r.snapshot_id, r.variant
  )
  select 'address_entered (times, before signing up)', coalesce(sum(x.n), 0)::bigint from saas.foil_addresses x where x.day between p_from and p_to
  union all select 'signed_up', count(*) from people
  union all select 'page_read', count(distinct s.user_id) from saas.foil_snapshots s join people p on p.user_id = s.user_id
  union all select 'brief_accepted (first run)', count(distinct r.user_id) from runs r
  union all select 'quick_read_done (3 runs on one copy)', count(distinct r.user_id) from runs r where r.variant <> 'edit' and r.k >= 3
  union all select 'edit_tested', count(distinct r.user_id) from runs r where r.variant = 'edit'
  union all select 'checkout_started', count(*) from people p where p.stripe_customer_id is not null
  union all select 'paid (paying now)', count(*) from people p where p.stripe_subscription_id is not null and p.status in ('active', 'past_due')
$$;

-- ── Who may call what ──────────────────────────────────────────────────────
revoke all on function saas.foil_funnel(date, date) from public, anon, authenticated;
revoke all on function public.saas_foil_test_delete(text) from public, anon;
grant execute on function public.saas_foil_test_delete(text) to authenticated;
-- Only a caller that knows the server's secret gets past the first line of these two.
revoke all on function public.saas_foil_server_tests(text, uuid, text), public.saas_foil_server_spend(text, text, bigint, bigint) from public;
grant execute on function public.saas_foil_server_tests(text, uuid, text), public.saas_foil_server_spend(text, text, bigint, bigint) to anon, authenticated;
revoke all on function public.saas_foil_address_entered() from public;
grant execute on function public.saas_foil_address_entered() to anon, authenticated;
