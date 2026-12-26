import { Check, Copy } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RUNS, TRIAL_RUNS, runLimit } from '../../../api/_lib/plans';
import { useCloud } from '../../lib/cloud';
import { cancelInvite, closeTeam, createTeam, invite, removePerson, renameTeam, syncTeam, useTeam, useTeamReady, type Member, type Team } from '../../lib/team';
import { TEAM_PEOPLE, TEAM_TESTS } from '../../logic/flags';
import { formatDate } from '../../logic/format';
import { useApp } from '../../store/app';
import { useDeals } from '../../store/deals';
import { copyText, toast } from '../../store/ui';
import { failed } from '../deals/Shared';
import { Avatar, Badge, Button, Field, Modal, cx } from '../ui';
import { Section } from './Section';

const NAME_RULE = 'Use 2 to 60 characters.';
const okName = (n: string) => n.trim().length >= 2 && n.trim().length <= 60;

export function TeamTab() {
  const { ready, account } = useCloud();
  const teamReady = useTeamReady();
  const { team, offline } = useTeam();
  if (!ready || !teamReady) return null;
  if (team) return <TeamHome key={team.id} team={team} offline={offline} />;
  if (offline)
    return (
      <Section title="Team">
        <p role="status" className="text-[15px] text-sand-700">Foil could not reach your team. Your own page tests still work.</p>
        <Button className="mt-4" onClick={() => void syncTeam()}>Try again</Button>
      </Section>
    );
  return account?.effective === 'team' ? <CreateTeam /> : <NoTeam />;
}

/** The same four lines wherever a team is offered, so nobody has to guess what they get. */
function WhatYouShare() {
  const account = useCloud((s) => s.account);
  const runs = account?.effective === 'team' ? runLimit(account) : RUNS.team;
  return (
    <ul className="space-y-2 text-[15px] leading-relaxed text-sand-700">
      {[
        'Work on the same page tests, with changes from everyone in a few seconds.',
        'Comment on a buyer’s objection, and mark it done when it is fixed.',
        'Share one set of five buyers, so everyone tests against the same people.',
        `Use one pool of ${runs.toLocaleString('en-US')} runs a month${runs === TRIAL_RUNS ? ' during the free trial' : ''}, for up to ${TEAM_PEOPLE} people.`,
      ].map((t) => (
        <li key={t} className="flex gap-2.5"><Check className="mt-1 h-4 w-4 shrink-0 text-emerald-600" aria-hidden /> {t}</li>
      ))}
    </ul>
  );
}

function NoTeam() {
  const nav = useNavigate();
  const account = useCloud((s) => s.account);
  return (
    <Section title="Work on page tests together" description="A shared workspace comes with the Team plan. The people you invite do not need a paid plan of their own.">
      <WhatYouShare />
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Button variant="primary" size="lg" onClick={() => nav(account ? '/settings/billing' : '/start?plan=team')}>{account ? 'See the Team plan' : 'Try Team free'}</Button>
        {!account && <Button size="lg" onClick={() => nav('/signin?next=/settings/team')}>Sign in</Button>}
      </div>
      <p className="mt-5 text-[14px] text-sand-600">Were you invited? Open the link you were sent. It works for one email address.</p>
    </Section>
  );
}

function CreateTeam() {
  const company = useCloud((s) => s.account?.company ?? '');
  const [name, setName] = useState(company);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!okName(name)) return setError(NAME_RULE);
    setBusy(true);
    try {
      await createTeam(name.trim());
      toast({ tone: 'success', title: `${name.trim()} is ready`, body: 'Next, invite the first person.' });
      requestAnimationFrame(() => document.getElementById('invite-email')?.focus());
    } catch (x) {
      setError(x instanceof Error ? x.message : NAME_RULE);
      setBusy(false);
    }
  };
  return (
    <Section title="Create your team" description="Your plan includes a shared workspace. Your private tests stay private until you share them.">
      <WhatYouShare />
      <form onSubmit={submit} noValidate className="mt-6 max-w-sm">
        <Field label="Team name" htmlFor="team-name" error={error} hint="Usually your company or your product.">
          <input id="team-name" className="input h-11 text-[16px]" autoComplete="organization" value={name} aria-invalid={!!error || undefined} onChange={(e) => { setName(e.target.value); setError(null); }} />
        </Field>
        <Button type="submit" variant="primary" size="lg" className="mt-4" loading={busy}>Create the team</Button>
      </form>
      <p className="mt-4 max-w-[62ch] text-[14px] text-sand-600">The team starts with your five buyers as they are now.</p>
    </Section>
  );
}

function TeamHome({ team, offline }: { team: Team; offline: boolean }) {
  const mine = team.me === team.owner;
  const owner = team.members.find((m) => m.id === team.owner);
  const live = team.tests.length;
  return (
    <>
      {offline && <p role="status" className="border-l-4 border-red-600 bg-red-50 px-4 py-3 text-[15px] text-red-800">Foil cannot reach your team right now. What you see here may be a few minutes old.</p>}
      {team.plan !== 'team' && (
        <div className="border-l-4 border-canary-400 bg-canary-50 px-4 py-3 text-[15px] text-sand-900">
          {mine ? 'Your Team plan has ended, so shared tests are paused. ' : `Shared tests are paused, because ${owner?.name ?? 'the team owner'}’s Team plan has ended. `}
          Everyone can still open them, edit them and comment.{' '}
          {mine && <Link to="/settings/billing" className="font-semibold text-ember-700 underline underline-offset-4">Renew the plan</Link>}
        </div>
      )}
      <People team={team} />
      <Section title="Shared by the team">
        <dl className="grid gap-4 sm:grid-cols-2">
          <Count label="Runs this month" now={team.used} most={team.limit} />
          <Count label="Shared page tests" now={live} most={TEAM_TESTS} />
        </dl>
        <p className="mt-4 max-w-[65ch] text-[14px] leading-relaxed text-sand-600">
          Shared tests use {mine ? 'your' : `${owner?.name ?? 'the owner'}’s`} plan. Private tests, positioning checks and reports stay with each person. The <Link to="/buyers" className="font-semibold text-ember-700 underline underline-offset-4">five buyers</Link> are the same for everyone.
        </p>
        <Link to="/deals" className="mt-3 inline-block py-1.5 text-[15px] font-semibold text-ember-700 underline underline-offset-4">Open the page tests</Link>
      </Section>
      {mine && <TeamName team={team} />}
      <Leave team={team} mine={mine} />
    </>
  );
}

function Count({ label, now, most }: { label: string; now: number; most: number }) {
  return (
    <div className="rounded-[3px] border border-sand-200 bg-white p-4">
      <dt className="text-[14px] text-sand-600">{label}</dt>
      <dd className="mt-1 text-[17px] font-semibold tabular-nums text-sand-900">{now.toLocaleString('en-US')}{most ? ` of ${most.toLocaleString('en-US')}` : ''}</dd>
    </div>
  );
}

function TeamName({ team }: { team: Team }) {
  const [name, setName] = useState(team.name);
  const [busy, setBusy] = useState(false);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!okName(name) || name.trim() === team.name) return;
    setBusy(true);
    try {
      await renameTeam(name.trim());
      toast({ tone: 'success', title: 'Team renamed' });
    } catch (x) {
      failed(x);
    }
    setBusy(false);
  };
  return (
    <Section title="Team name">
      <form onSubmit={save} noValidate className="flex max-w-md flex-wrap items-end gap-3">
        <div className="min-w-[200px] flex-1">
          <Field label="Name" htmlFor="team-rename" error={okName(name) ? null : NAME_RULE}>
            <input id="team-rename" className="input h-11 text-[16px]" value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
        </div>
        <Button type="submit" size="lg" loading={busy} disabled={!okName(name) || name.trim() === team.name}>Save</Button>
      </form>
    </Section>
  );
}

function People({ team }: { team: Team }) {
  const mine = team.me === team.owner;
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<{ link: string; email: string; sent: boolean } | null>(null);
  const [leaving, setLeaving] = useState<Member | null>(null);
  const now = Date.now();
  const open = team.invites.filter((i) => Date.parse(i.expiresAt) > now);
  const full = team.members.length + open.length >= TEAM_PEOPLE;

  const send = async (to: string) => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to.trim())) return setError('Enter a full email address, such as dana@acme.com.');
    setBusy(true);
    setError(null);
    try {
      setMade(await invite(to.trim()));
      setEmail('');
      requestAnimationFrame(() => document.getElementById('invite-made')?.focus());
    } catch (x) {
      setError(x instanceof Error ? x.message : 'Foil could not make the invite. Try again in a minute.');
    }
    setBusy(false);
  };

  return (
    <Section title="People" description={`${team.members.length} of up to ${TEAM_PEOPLE}`}>
      {mine && team.plan === 'team' && (
        <div className="mb-6">
          <form onSubmit={(e) => { e.preventDefault(); void send(email); }} noValidate className="flex max-w-xl flex-wrap items-end gap-3">
            <div className="min-w-[220px] flex-1">
              <label htmlFor="invite-email" className="mb-1.5 block text-[14px] font-semibold text-sand-800">Invite by email</label>
              <input id="invite-email" type="email" autoComplete="off" placeholder="dana@acme.com" className="input h-11 text-[16px]" disabled={full} value={email} aria-invalid={!!error || undefined} aria-describedby="invite-note" onChange={(e) => { setEmail(e.target.value); setError(null); }} />
            </div>
            <Button type="submit" variant="primary" size="lg" loading={busy} disabled={full}>Invite</Button>
          </form>
          <p id="invite-note" role={error ? 'alert' : undefined} className={cx('mt-1.5 text-[14px]', error ? 'font-medium text-red-600' : 'text-sand-600')}>
            {error ?? (full ? `Your team is full. It holds ${TEAM_PEOPLE} people, open invites included.` : 'They do not need a paid plan.')}
          </p>
          {made && (
            <div id="invite-made" tabIndex={-1} role="status" className="mt-4 border-l-4 border-canary-400 bg-canary-50 px-4 py-3 text-[15px] text-sand-900 outline-none">
              <p className="font-semibold">{made.sent ? `Foil emailed the invite to ${made.email}.` : `The invite for ${made.email} is ready. Send them this link.`}</p>
              <p className="mt-1 text-[14px] text-sand-700">{made.sent ? 'You can also send the link yourself. ' : ''}It works once, for 7 days, and only for that email address.</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <input readOnly aria-label="Invite link" className="input h-11 min-w-0 flex-1 basis-[220px] text-[14px]" value={made.link} onFocus={(e) => e.target.select()} />
                <Button size="lg" icon={<Copy className="h-4 w-4" />} onClick={() => void copyText(made.link).then((ok) => toast(ok ? { tone: 'success', title: 'Link copied' } : { tone: 'error', title: 'Your browser blocked copying. Select the link and copy it.' }))}>Copy link</Button>
              </div>
            </div>
          )}
        </div>
      )}
      <ul className="divide-y divide-sand-200 border-y border-sand-200">
        {team.members.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
            <Avatar name={m.name} size={36} color="#213588" />
            <div className="min-w-0 flex-1 basis-[180px]">
              <p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold text-sand-900"><span className="[overflow-wrap:anywhere]">{m.name}{m.id === team.me && ' (you)'}</span>{m.id === team.owner && <Badge>Owner</Badge>}</p>
              <p className="truncate text-[14px] text-sand-600">{m.email}</p>
            </div>
            {mine && m.id !== team.owner && <Button aria-label={`Remove ${m.name}`} onClick={() => setLeaving(m)}>Remove</Button>}
          </li>
        ))}
        {team.invites.map((i) => {
          const over = Date.parse(i.expiresAt) <= now;
          return (
            <li key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
              <Avatar name={i.email} size={36} color="#8a92a6" />
              <div className="min-w-0 flex-1 basis-[180px]">
                <p className="truncate text-[15px] font-semibold text-sand-900">{i.email}</p>
                <p className="text-[14px] text-sand-600">{over ? 'The invite ran out' : `Invited. The link works until ${formatDate(i.expiresAt)}.`}</p>
              </div>
              {team.plan === 'team' && <Button disabled={busy || (over && full)} aria-label={`New link for ${i.email}`} onClick={() => void send(i.email)}>New link</Button>}
              <Button variant="ghost" aria-label={`Cancel the invite for ${i.email}`} onClick={() => void cancelInvite(i.id).then(() => { if (made?.email === i.email) setMade(null); toast({ title: 'Invite cancelled' }); }, failed)}>Cancel</Button>
            </li>
          );
        })}
      </ul>
      {!mine && <p className="mt-4 text-[14px] text-sand-600">{team.members.find((m) => m.id === team.owner)?.name ?? 'The team owner'} invites and removes people.</p>}
      <Sure
        open={!!leaving}
        title={`Remove ${leaving?.name ?? ''} from the team?`}
        body="Shared tests leave their list right away. Tests that were theirs before they shared them stay with them, and with the team."
        keep="Keep them"
        act="Remove"
        onClose={() => setLeaving(null)}
        onSure={async () => {
          await removePerson(leaving!.id);
          toast({ title: `${leaving!.name} is no longer in the team` });
        }}
      />
    </Section>
  );
}

function Leave({ team, mine }: { team: Team; mine: boolean }) {
  const [asking, setAsking] = useState(false);
  const others = team.members.length - 1;
  const changed = useApp((s) => !!s.shared);
  const own = useDeals((s) => s.drafts.filter((d) => d.team?.own).length);
  return (
    <Section
      title={mine ? 'Close the team' : 'Leave the team'}
      description={mine ? 'You keep every shared test and its results. Everyone else loses access.' : 'You lose access to the shared tests. Tests that were yours before you shared them stay in your list.'}
    >
      <Button variant="danger" onClick={() => setAsking(true)}>{mine ? 'Close the team' : `Leave ${team.name}`}</Button>
      <Sure
        open={asking}
        title={mine ? `Close ${team.name}?` : `Leave ${team.name}?`}
        body={
          mine
            ? `All shared tests become your private tests, with the results so far. ${others ? `${others === 1 ? 'One person loses' : `${others} people lose`} access. ` : ''}The comments and open invites are deleted. This cannot be undone.`
            : `The shared tests leave your list. ${own ? `You keep ${own === 1 ? 'the one test' : `the ${own} tests`} that ${own === 1 ? 'was' : 'were'} yours before. ` : ''}${changed ? 'The buyers you had before you joined come back. ' : ''}To return, you need a new invite.`
        }
        keep={mine ? 'Keep the team' : 'Stay'}
        act={mine ? 'Close the team' : 'Leave'}
        onClose={() => setAsking(false)}
        onSure={async () => {
          await (mine ? closeTeam() : removePerson(team.me));
          toast({ title: mine ? `${team.name} is closed` : `You left ${team.name}` });
        }}
      />
    </Section>
  );
}

/** Asks once before something that others will notice. Stays open until it worked. */
function Sure({ open, title, body, keep, act, onClose, onSure }: { open: boolean; title: string; body: string; keep: string; act: string; onClose: () => void; onSure: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose()}
      title={title}
      description={body}
      footer={
        <>
          <Button variant="ghost" data-autofocus disabled={busy} onClick={onClose}>{keep}</Button>
          <Button
            variant="danger"
            loading={busy}
            onClick={() => {
              setBusy(true);
              void onSure().then(onClose, failed).finally(() => setBusy(false));
            }}
          >
            {act}
          </Button>
        </>
      }
    />
  );
}
