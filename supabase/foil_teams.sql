-- Teams: several people working on the same page tests, with invites and comments.
-- NOT APPLIED. Apply it once, after reading it, with: Supabase → SQL editor, or `supabase db push`.
-- Adds five tables and their functions. Changes nothing that exists, and works with or without foil_jobs.sql.
-- To undo: drop table saas.foil_teams, saas.foil_team_members, saas.foil_team_invites, saas.foil_team_tests, saas.foil_team_comments cascade;
--          then drop every function in this file (all start with saas_foil_team, or saas.foil_).
--
-- How it works: a team belongs to one person on the Team plan, the owner. Page copies and runs of a
-- shared test are stored under the owner and come off the owner's plan, whoever starts them. So the
-- tables that hold copies and runs stay exactly as they are.

create table saas.foil_teams (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null unique references auth.users (id) on delete cascade,
  name text not null check (length(name) between 2 and 60),
  -- The team's five buyers. One set, so every test asks the same people.
  panel jsonb not null default '{}'::jsonb,
  panel_rev integer not null default 1,
  -- Goes up with every change, so a page that asks "anything new?" gets a short answer.
  rev bigint not null default 1,
  created_at timestamptz not null default now()
);
create table saas.foil_team_members (
  -- One team per person.
  user_id uuid primary key references auth.users (id) on delete cascade,
  team_id uuid not null references saas.foil_teams (id) on delete cascade,
  joined_at timestamptz not null default now()
);
create index foil_team_members_team on saas.foil_team_members (team_id);
create table saas.foil_team_invites (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references saas.foil_teams (id) on delete cascade,
  email text not null,
  -- The link holds the token. Only its hash is kept here.
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_at timestamptz
);
create index foil_team_invites_team on saas.foil_team_invites (team_id);
create table saas.foil_team_tests (
  team_id uuid not null references saas.foil_teams (id) on delete cascade,
  deal_id text not null,
  -- new: the page is still being read. live: everyone sees it. gone: no longer shared.
  state text not null default 'live' check (state in ('new', 'live', 'gone')),
  draft jsonb not null,
  rev integer not null default 1,
  shared_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (team_id, deal_id)
);
create table saas.foil_team_comments (
  id bigint generated always as identity primary key,
  team_id uuid not null,
  deal_id text not null,
  author uuid references auth.users (id) on delete set null,
  body text not null check (length(body) between 1 and 2000),
  -- What the comment is about, in the words and numbers on screen when it was written.
  about jsonb,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  foreign key (team_id, deal_id) references saas.foil_team_tests (team_id, deal_id) on delete cascade
);
create index foil_team_comments_test on saas.foil_team_comments (team_id, deal_id);

alter table saas.foil_teams enable row level security;
alter table saas.foil_team_members enable row level security;
alter table saas.foil_team_invites enable row level security;
alter table saas.foil_team_tests enable row level security;
alter table saas.foil_team_comments enable row level security;
revoke all on saas.foil_teams, saas.foil_team_members, saas.foil_team_invites, saas.foil_team_tests, saas.foil_team_comments from public, anon, authenticated;

-- ── Helpers. Nobody outside the database can call these. ───────────────────

-- The team someone is in. Every field is null when there is none.
create function saas.foil_team_of(p_user uuid) returns saas.foil_teams
language sql stable set search_path to '' as $$
  select t.* from saas.foil_teams t join saas.foil_team_members m on m.team_id = t.id where m.user_id = p_user
$$;
-- The caller's team, or a refusal.
create function saas.foil_my_team() returns saas.foil_teams
language plpgsql stable set search_path to '' as $$
declare t saas.foil_teams;
begin
  select * into t from saas.foil_team_of(auth.uid());
  if t.id is null then raise exception 'You are not in a team.'; end if;
  return t;
end $$;
create function saas.foil_team_touch(p_team uuid) returns void
language sql set search_path to '' as $$
  update saas.foil_teams set rev = rev + 1 where id = p_team
$$;
-- What the owner's plan is worth right now: free, pmm or team.
create function saas.foil_plan(p_user uuid) returns text
language sql stable set search_path to '' as $$
  select coalesce((select saas.account_json(a) ->> 'effective' from saas.accounts a where a.user_id = p_user and a.product = 'foil'), 'free')
$$;
create function saas.foil_name(p_user uuid) returns text
language sql stable set search_path to '' as $$
  select coalesce(
    (select nullif(trim(a.name), '') from saas.accounts a where a.user_id = p_user and a.product = 'foil'),
    (select split_part(u.email, '@', 1) from auth.users u where u.id = p_user),
    'Someone who left')
$$;
-- Copies one test's page copies and runs to another person. What they already have stays as it is.
-- A copy's id starts with eight characters of its holder's id, so the ids change with the holder.
create function saas.foil_copy_test(p_from uuid, p_to uuid, p_deal text) returns void
language plpgsql set search_path to '' as $$
declare a text := left(p_from::text, 8) || ':'; b text := left(p_to::text, 8) || ':';
begin
  insert into saas.foil_snapshots (id, user_id, deal_id, payload, created_at)
  select b || substr(s.id, 10), p_to, s.deal_id,
    s.payload || jsonb_build_object('id', b || substr(s.id, 10))
      || case when s.payload ->> 'parentId' like a || '%' then jsonb_build_object('parentId', b || substr(s.payload ->> 'parentId', 10)) else '{}'::jsonb end,
    s.created_at
  from saas.foil_snapshots s where s.user_id = p_from and s.deal_id = p_deal and s.id like a || '%'
  on conflict (id) do nothing;
  insert into saas.foil_runs (user_id, deal_id, snapshot_id, variant, payload, created_at)
  select p_to, r.deal_id, b || substr(r.snapshot_id, 10), r.variant, r.payload || jsonb_build_object('snapshotId', b || substr(r.snapshot_id, 10)), r.created_at
  from saas.foil_runs r
  where r.user_id = p_from and r.deal_id = p_deal and r.snapshot_id like a || '%'
    and not exists (select 1 from saas.foil_runs x where x.user_id = p_to and x.deal_id = p_deal and x.created_at = r.created_at)
  order by r.id;
end $$;

-- ── The team itself ────────────────────────────────────────────────────────

-- Everything the app shows about the caller's team. With the mark of the last answer, only what is new is sent.
create function public.saas_foil_team(p_mark text default null) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare t saas.foil_teams; plan text; trial boolean; used integer; work jsonb; mark text;
begin
  select * into t from saas.foil_team_of(auth.uid());
  if t.id is null then return null; end if;
  plan := saas.foil_plan(t.owner);
  -- A free trial without a subscription includes fewer runs (TRIAL_RUNS in api/_lib/plans.ts).
  trial := exists (select 1 from saas.accounts a where a.user_id = t.owner and a.product = 'foil' and a.status = 'trialing' and a.current_period_end is null);
  used := coalesce((select u.units from saas.usage u where u.user_id = t.owner and u.product = 'foil' and u.period = to_char(now() at time zone 'utc', 'YYYY-MM')), 0);
  -- How many copies and runs each shared test has. When a number goes up, an open test loads the new ones.
  select coalesce(jsonb_object_agg(x.deal_id,
      (select count(*) from saas.foil_runs r where r.user_id = t.owner and r.deal_id = x.deal_id)
    + (select count(*) from saas.foil_snapshots s where s.user_id = t.owner and s.deal_id = x.deal_id)), '{}'::jsonb)
  into work from saas.foil_team_tests x where x.team_id = t.id and x.state = 'live';
  mark := md5(concat_ws('|', t.id, t.rev, plan, trial, used, work));
  if mark = p_mark then return jsonb_build_object('mark', mark, 'same', true); end if;
  return jsonb_build_object(
    'mark', mark, 'id', t.id, 'name', t.name, 'me', auth.uid(), 'owner', t.owner, 'plan', plan, 'trial', trial, 'used', used, 'work', work,
    'panel', t.panel, 'panelRev', t.panel_rev,
    'members', (select jsonb_agg(jsonb_build_object('id', m.user_id, 'name', saas.foil_name(m.user_id), 'email', u.email, 'joinedAt', m.joined_at) order by m.joined_at)
      from saas.foil_team_members m join auth.users u on u.id = m.user_id where m.team_id = t.id),
    'invites', case when t.owner <> auth.uid() then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'email', i.email, 'expiresAt', i.expires_at) order by i.created_at)
      from saas.foil_team_invites i where i.team_id = t.id and i.used_at is null), '[]'::jsonb) end,
    'tests', coalesce((select jsonb_agg(jsonb_build_object('id', x.deal_id, 'draft', x.draft, 'rev', x.rev, 'sharedBy', x.shared_by, 'by', x.updated_by, 'byName', saas.foil_name(x.updated_by), 'at', x.updated_at) order by x.updated_at desc)
      from saas.foil_team_tests x where x.team_id = t.id and x.state = 'live'), '[]'::jsonb),
    'comments', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'dealId', c.deal_id, 'author', c.author, 'name', saas.foil_name(c.author), 'body', c.body, 'about', c.about, 'at', c.created_at, 'resolvedAt', c.resolved_at) order by c.id)
      from (select c.* from saas.foil_team_comments c join saas.foil_team_tests x on x.team_id = c.team_id and x.deal_id = c.deal_id and x.state = 'live'
        where c.team_id = t.id order by c.id desc limit 500) c), '[]'::jsonb));
end $$;

create function public.saas_foil_team_create(p_name text, p_panel jsonb) returns void
language plpgsql security definer set search_path to '' as $$
declare new_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first.'; end if;
  if saas.foil_plan(auth.uid()) <> 'team' then raise exception 'A shared workspace needs the Team plan.'; end if;
  if exists (select 1 from saas.foil_team_members m where m.user_id = auth.uid()) then raise exception 'You are already in a team.'; end if;
  if length(trim(p_name)) not between 2 and 60 then raise exception 'Give your team a name of 2 to 60 characters.'; end if;
  if jsonb_typeof(p_panel) <> 'object' or pg_column_size(p_panel) > 20000 then raise exception 'Foil could not read your buyers. Try again.'; end if;
  insert into saas.foil_teams (owner, name, panel) values (auth.uid(), trim(p_name), p_panel) returning id into new_id;
  insert into saas.foil_team_members (user_id, team_id) values (auth.uid(), new_id);
end $$;

create function public.saas_foil_team_rename(p_name text) returns void
language plpgsql security definer set search_path to '' as $$
declare t saas.foil_teams := saas.foil_my_team();
begin
  if t.owner <> auth.uid() then raise exception 'Only the team owner can rename the team.'; end if;
  if length(trim(p_name)) not between 2 and 60 then raise exception 'Give your team a name of 2 to 60 characters.'; end if;
  update saas.foil_teams set name = trim(p_name), rev = rev + 1 where id = t.id;
end $$;

-- The owner removes anyone else; anyone else can only leave. Shared tests stay with the team.
create function public.saas_foil_team_remove(p_user uuid) returns void
language plpgsql security definer set search_path to '' as $$
declare t saas.foil_teams := saas.foil_my_team();
begin
  if p_user = t.owner then raise exception 'The owner cannot leave. Close the team instead.'; end if;
  if auth.uid() not in (t.owner, p_user) then raise exception 'Only the team owner can remove people.'; end if;
  delete from saas.foil_team_members where user_id = p_user and team_id = t.id;
  perform saas.foil_team_touch(t.id);
end $$;

-- Copies and runs were the owner's all along, so the owner keeps every test. Comments go with the team.
create function public.saas_foil_team_close() returns void
language plpgsql security definer set search_path to '' as $$
declare t saas.foil_teams := saas.foil_my_team();
begin
  if t.owner <> auth.uid() then raise exception 'Only the team owner can close the team.'; end if;
  delete from saas.foil_teams where id = t.id;
end $$;

-- ── Invites ────────────────────────────────────────────────────────────────

-- Returns the token once. Asking again for the same address replaces the older link.
create function public.saas_foil_team_invite(p_email text) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare
  t saas.foil_teams := saas.foil_my_team();
  mail text := lower(trim(p_email));
  token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if t.owner <> auth.uid() then raise exception 'Only the team owner can invite people.'; end if;
  if saas.foil_plan(t.owner) <> 'team' then raise exception 'Inviting people needs the Team plan.'; end if;
  if mail !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' or length(mail) > 200 then raise exception 'Enter a full email address, such as dana@acme.com.'; end if;
  perform 1 from saas.foil_teams where id = t.id for update;
  if exists (select 1 from saas.foil_team_members m join auth.users u on u.id = m.user_id where m.team_id = t.id and lower(u.email) = mail) then
    raise exception 'That person is already in your team.';
  end if;
  -- Foil sends email from its own address, so nobody gets to send a lot of it.
  if (select count(*) from saas.foil_team_invites i where i.team_id = t.id and i.created_at > now() - interval '1 day') >= 30 then
    raise exception 'That is a lot of invites for one day. Try again tomorrow.';
  end if;
  -- An older link to this address stops working. The row stays, so it still counts towards the day.
  update saas.foil_team_invites set used_at = now() where team_id = t.id and email = mail and used_at is null;
  if (select count(*) from saas.foil_team_members m where m.team_id = t.id)
   + (select count(*) from saas.foil_team_invites i where i.team_id = t.id and i.used_at is null and i.expires_at > now()) >= 10 then
    raise exception 'A team holds up to 10 people, open invites included.';
  end if;
  insert into saas.foil_team_invites (team_id, email, token_hash) values (t.id, mail, encode(sha256(convert_to(token, 'UTF8')), 'hex'));
  perform saas.foil_team_touch(t.id);
  return jsonb_build_object('token', token, 'email', mail, 'team', t.name, 'by', saas.foil_name(t.owner));
end $$;

create function public.saas_foil_team_uninvite(p_id uuid) returns void
language plpgsql security definer set search_path to '' as $$
declare t saas.foil_teams := saas.foil_my_team();
begin
  if t.owner <> auth.uid() then raise exception 'Only the team owner can cancel an invite.'; end if;
  update saas.foil_team_invites set used_at = now() where id = p_id and team_id = t.id and used_at is null;
  perform saas.foil_team_touch(t.id);
end $$;

-- What the join page shows before anyone signs in: whose team, and a hint of the invited address.
create function public.saas_foil_team_invite_look(p_token text) returns jsonb
language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('team', t.name, 'by', saas.foil_name(t.owner), 'open', i.used_at is null and i.expires_at > now(),
    'email', left(i.email, 1) || '…@' || split_part(i.email, '@', 2),
    'mine', coalesce((select lower(u.email) = i.email from auth.users u where u.id = auth.uid()), false),
    'member', exists (select 1 from saas.foil_team_members m where m.team_id = t.id and m.user_id = auth.uid()))
  from saas.foil_team_invites i join saas.foil_teams t on t.id = i.team_id
  where i.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
$$;

create function public.saas_foil_team_join(p_token text) returns void
language plpgsql security definer set search_path to '' as $$
declare i saas.foil_team_invites; mail text;
begin
  -- An address counts only once its owner has clicked the link Foil sent to it.
  select lower(u.email) into mail from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null;
  if mail is null then raise exception 'Sign in first.'; end if;
  select * into i from saas.foil_team_invites where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  if i.id is null or i.used_at is not null or i.expires_at <= now() then raise exception 'This invite no longer works. Ask for a new one.'; end if;
  if i.email <> mail then raise exception 'This invite is for another email address.'; end if;
  if exists (select 1 from saas.foil_team_members m where m.user_id = auth.uid()) then raise exception 'You are already in a team. Leave it first, then open this link again.'; end if;
  perform 1 from saas.foil_teams where id = i.team_id for update;
  if (select count(*) from saas.foil_team_members m where m.team_id = i.team_id) >= 10 then raise exception 'This team is full. It holds up to 10 people.'; end if;
  update saas.foil_team_invites set used_at = now() where id = i.id and used_at is null;
  if not found then raise exception 'This invite no longer works. Ask for a new one.'; end if;
  insert into saas.foil_team_members (user_id, team_id) values (auth.uid(), i.team_id);
  perform saas.foil_team_touch(i.team_id);
end $$;

-- ── Shared tests ───────────────────────────────────────────────────────────

-- Saves a shared test. p_rev is the version the change was made on; 0 shares the test for the first time.
-- When someone else saved in between, nothing is written and their version comes back.
create function public.saas_foil_team_put(p_deal text, p_draft jsonb, p_rev integer, p_new boolean default false) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare me uuid := auth.uid(); t saas.foil_teams := saas.foil_my_team(); x saas.foil_team_tests;
begin
  if p_deal !~ '^[\w-]{2,80}$' or jsonb_typeof(p_draft) <> 'object' or pg_column_size(p_draft) > 60000 then raise exception 'Foil could not save this test for your team.'; end if;
  perform 1 from saas.foil_teams where id = t.id for update;
  select * into x from saas.foil_team_tests where team_id = t.id and deal_id = p_deal;
  if x.deal_id is null or x.state = 'gone' then
    if p_rev <> 0 then return jsonb_build_object('ok', false, 'gone', true); end if;
    if (select count(*) from saas.foil_team_tests y where y.team_id = t.id and y.state = 'live') >= 10 then raise exception 'Your team holds 10 page tests. Remove one first.'; end if;
    if me <> t.owner then
      -- Without this, a member who learns the id of one of the owner's private tests could share it and read it.
      -- Someone who shared this test before may share it again: what the owner holds of it came from them.
      if (x.deal_id is null or x.shared_by is distinct from me) and exists (select 1 from saas.foil_snapshots s where s.user_id = t.owner and s.deal_id = p_deal) then raise exception 'Only the team owner can share this test.'; end if;
      -- What was tested before sharing comes along. The person who shares it keeps theirs.
      perform saas.foil_copy_test(me, t.owner, p_deal);
    end if;
    delete from saas.foil_team_tests y where y.team_id = t.id and y.state = 'new' and y.shared_by = me and y.updated_at < now() - interval '1 day';
    insert into saas.foil_team_tests (team_id, deal_id, state, draft, rev, shared_by, updated_by)
    values (t.id, p_deal, case when p_new then 'new' else 'live' end, p_draft, 1, me, me)
    on conflict (team_id, deal_id) do update set state = excluded.state, draft = excluded.draft, rev = foil_team_tests.rev + 1, shared_by = me, updated_by = me, updated_at = now()
    returning * into x;
  elsif x.rev <> p_rev then
    return jsonb_build_object('ok', false, 'rev', x.rev, 'draft', x.draft, 'by', x.updated_by, 'byName', saas.foil_name(x.updated_by), 'at', x.updated_at, 'sharedBy', x.shared_by);
  else
    -- A page that only notes the latest result is not an edit, so the name of the last person to edit stays.
    update saas.foil_team_tests y set state = 'live', draft = p_draft, rev = y.rev + 1,
      updated_by = case when y.state = 'live' and y.draft - 'last' = p_draft - 'last' then y.updated_by else me end,
      updated_at = case when y.state = 'live' and y.draft - 'last' = p_draft - 'last' then y.updated_at else now() end
    where y.team_id = t.id and y.deal_id = p_deal returning * into x;
  end if;
  perform saas.foil_team_touch(t.id);
  return jsonb_build_object('ok', true, 'rev', x.rev, 'by', x.updated_by, 'byName', saas.foil_name(x.updated_by), 'at', x.updated_at);
end $$;

-- Takes a test out of the team. With p_keep it goes back to being the private test of the person who asks,
-- which only the owner and the person who shared it may do. Without it, the test is removed for everyone,
-- and its copies and runs are deleted. Someone else who shared it keeps what they had before.
create function public.saas_foil_team_drop(p_deal text, p_keep boolean) returns void
language plpgsql security definer set search_path to '' as $$
declare me uuid := auth.uid(); t saas.foil_teams := saas.foil_my_team(); x saas.foil_team_tests;
begin
  perform 1 from saas.foil_teams where id = t.id for update;
  select * into x from saas.foil_team_tests where team_id = t.id and deal_id = p_deal and state <> 'gone';
  if x.deal_id is null then return; end if;
  if p_keep and me <> t.owner then
    if x.shared_by is distinct from me then raise exception 'Only the owner, or the person who shared this test, can make it private.'; end if;
    -- Everything goes back to them, and nothing of it stays behind with the owner. Runs go with their copies.
    perform saas.foil_copy_test(t.owner, me, p_deal);
    delete from saas.foil_snapshots where user_id = t.owner and deal_id = p_deal;
  elsif not p_keep then
    if me = t.owner or x.shared_by is distinct from t.owner then delete from saas.foil_snapshots where user_id = t.owner and deal_id = p_deal; end if;
    if me <> t.owner and x.shared_by = me then delete from saas.foil_snapshots where user_id = me and deal_id = p_deal; end if;
  end if;
  delete from saas.foil_team_comments where team_id = t.id and deal_id = p_deal;
  update saas.foil_team_tests set state = 'gone', updated_by = me, updated_at = now() where team_id = t.id and deal_id = p_deal;
  perform saas.foil_team_touch(t.id);
end $$;

-- The team's buyers, saved the same way as a test.
create function public.saas_foil_team_panel(p_panel jsonb, p_rev integer) returns jsonb
language plpgsql security definer set search_path to '' as $$
declare t saas.foil_teams := saas.foil_my_team();
begin
  if jsonb_typeof(p_panel) <> 'object' or pg_column_size(p_panel) > 20000 then raise exception 'Foil could not save your team’s buyers.'; end if;
  update saas.foil_teams set panel = p_panel, panel_rev = panel_rev + 1, rev = rev + 1 where id = t.id and panel_rev = p_rev returning * into t;
  if found then return jsonb_build_object('ok', true, 'rev', t.panel_rev); end if;
  select * into t from saas.foil_team_of(auth.uid());
  return jsonb_build_object('ok', false, 'rev', t.panel_rev, 'panel', t.panel);
end $$;

-- The copies and runs of a shared test, in the same shape as saas_foil_runs.
create function public.saas_foil_team_runs(p_deal text) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare t saas.foil_teams := saas.foil_my_team();
begin
  if not exists (select 1 from saas.foil_team_tests x where x.team_id = t.id and x.deal_id = p_deal and x.state <> 'gone') then raise exception 'This test is not shared with you.'; end if;
  return jsonb_build_object(
    'snapshots', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'createdAt', s.created_at, 'vendors', s.payload->'vendors') order by s.created_at) from saas.foil_snapshots s where s.user_id = t.owner and s.deal_id = p_deal), '[]'::jsonb),
    'runs', coalesce((select jsonb_agg(r.payload || jsonb_build_object('id', r.id, 'snapshotId', r.snapshot_id, 'variant', r.variant, 'createdAt', r.created_at) order by r.id) from saas.foil_runs r where r.user_id = t.owner and r.deal_id = p_deal), '[]'::jsonb));
end $$;

-- A background test on a shared page test: anyone in the team sees it and can stop it.
create function public.saas_foil_team_job(p_deal text) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare t saas.foil_teams := saas.foil_my_team();
begin
  if to_regclass('saas.foil_jobs') is null or not exists (select 1 from saas.foil_team_tests x where x.team_id = t.id and x.deal_id = p_deal and x.state <> 'gone') then return null; end if;
  return (select saas.foil_job_json(j) from saas.foil_jobs j where j.user_id = t.owner and j.deal_id = p_deal order by j.created_at desc limit 1);
end $$;
create function public.saas_foil_team_job_stop(p_id uuid) returns void
language plpgsql security definer set search_path to '' as $$
declare t saas.foil_teams := saas.foil_my_team();
begin
  if to_regclass('saas.foil_jobs') is null then return; end if;
  update saas.foil_jobs j set status = 'stopped', updated_at = now()
  where j.id = p_id and j.user_id = t.owner and j.status = 'running'
    and exists (select 1 from saas.foil_team_tests x where x.team_id = t.id and x.deal_id = j.deal_id and x.state <> 'gone');
end $$;

-- ── Comments ───────────────────────────────────────────────────────────────

create function public.saas_foil_team_comment(p_deal text, p_body text, p_about jsonb default null) returns bigint
language plpgsql security definer set search_path to '' as $$
declare t saas.foil_teams := saas.foil_my_team(); n bigint;
begin
  if not exists (select 1 from saas.foil_team_tests x where x.team_id = t.id and x.deal_id = p_deal and x.state = 'live') then raise exception 'This test is no longer shared.'; end if;
  if length(trim(p_body)) not between 1 and 2000 then raise exception 'A comment holds up to 2,000 characters.'; end if;
  if p_about is not null and pg_column_size(p_about) > 2000 then raise exception 'Foil could not save this comment. Try again.'; end if;
  insert into saas.foil_team_comments (team_id, deal_id, author, body, about) values (t.id, p_deal, auth.uid(), trim(p_body), p_about) returning id into n;
  perform saas.foil_team_touch(t.id);
  return n;
end $$;
create function public.saas_foil_team_comment_done(p_id bigint, p_done boolean) returns void
language plpgsql security definer set search_path to '' as $$
declare t saas.foil_teams := saas.foil_my_team();
begin
  update saas.foil_team_comments set resolved_at = case when p_done then now() end where id = p_id and team_id = t.id;
  perform saas.foil_team_touch(t.id);
end $$;
create function public.saas_foil_team_comment_delete(p_id bigint) returns void
language plpgsql security definer set search_path to '' as $$
declare t saas.foil_teams := saas.foil_my_team();
begin
  delete from saas.foil_team_comments where id = p_id and team_id = t.id and (author = auth.uid() or t.owner = auth.uid());
  perform saas.foil_team_touch(t.id);
end $$;

-- ── For the server ─────────────────────────────────────────────────────────

-- Whose plan and storage a test uses: the team owner's when it is shared with the caller, else nobody's.
create function public.saas_foil_team_holder(p_secret text, p_user uuid, p_deal text) returns uuid
language plpgsql stable security definer set search_path to '' as $$
begin
  perform saas.check_secret('foil', p_secret);
  return (select t.owner from saas.foil_teams t
    join saas.foil_team_members m on m.team_id = t.id and m.user_id = p_user
    join saas.foil_team_tests x on x.team_id = t.id and x.deal_id = p_deal and x.state <> 'gone');
end $$;

revoke all on function saas.foil_team_of(uuid), saas.foil_my_team(), saas.foil_team_touch(uuid), saas.foil_plan(uuid), saas.foil_name(uuid), saas.foil_copy_test(uuid, uuid, text) from public;
revoke all on function public.saas_foil_team(text), public.saas_foil_team_create(text, jsonb), public.saas_foil_team_rename(text), public.saas_foil_team_remove(uuid), public.saas_foil_team_close(),
  public.saas_foil_team_invite(text), public.saas_foil_team_uninvite(uuid), public.saas_foil_team_join(text), public.saas_foil_team_put(text, jsonb, integer, boolean), public.saas_foil_team_drop(text, boolean),
  public.saas_foil_team_panel(jsonb, integer), public.saas_foil_team_runs(text), public.saas_foil_team_job(text), public.saas_foil_team_job_stop(uuid),
  public.saas_foil_team_comment(text, text, jsonb), public.saas_foil_team_comment_done(bigint, boolean), public.saas_foil_team_comment_delete(bigint) from public, anon;
grant execute on function public.saas_foil_team(text), public.saas_foil_team_create(text, jsonb), public.saas_foil_team_rename(text), public.saas_foil_team_remove(uuid), public.saas_foil_team_close(),
  public.saas_foil_team_invite(text), public.saas_foil_team_uninvite(uuid), public.saas_foil_team_join(text), public.saas_foil_team_put(text, jsonb, integer, boolean), public.saas_foil_team_drop(text, boolean),
  public.saas_foil_team_panel(jsonb, integer), public.saas_foil_team_runs(text), public.saas_foil_team_job(text), public.saas_foil_team_job_stop(uuid),
  public.saas_foil_team_comment(text, text, jsonb), public.saas_foil_team_comment_done(bigint, boolean), public.saas_foil_team_comment_delete(bigint) to authenticated;
-- The join page opens before sign-in. The server calls the last one with the publishable key; the secret inside is what lets it in.
grant execute on function public.saas_foil_team_invite_look(text), public.saas_foil_team_holder(text, uuid, text) to anon, authenticated;
