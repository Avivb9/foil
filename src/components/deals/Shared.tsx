import { Users } from 'lucide-react';
import { useState } from 'react';
import { shareTest, unshareTest, useTeam, type Team } from '../../lib/team';
import { relativeTime } from '../../logic/format';
import type { DraftDeal } from '../../store/deals';
import { toast } from '../../store/ui';
import { LINK } from '../result/actions';
import { Button, Modal, cx } from '../ui';

const said = (e: unknown) => (e instanceof Error ? e.message : 'Foil could not reach your team. Try again in a minute.');
export const failed = (e: unknown) => toast({ tone: 'error', title: said(e) });

/** The team owner and the person who shared a test can take it out of the team and keep it. */
export const mayUnshare = (d: DraftDeal, t: Team | null) => !!t && !!d.team && (t.me === t.owner || d.team.sharedBy === t.me);

const makePrivate = async (d: DraftDeal) => {
  try {
    await unshareTest(d);
    toast({ tone: 'success', title: `“${d.name}” is private again` });
  } catch (e) {
    failed(e);
  }
};

/** Shares a test at once. One click takes it back. */
export function ShareWithTeam({ deal, className }: { deal: DraftDeal; className: string }) {
  const [busy, setBusy] = useState(false);
  const team = useTeam((s) => s.team);
  if (!team || deal.team) return null;
  const share = async () => {
    setBusy(true);
    try {
      await shareTest(deal);
      toast({ tone: 'success', title: `Shared with ${team.name}`, body: 'Everyone in the team can open, change and test it.', action: { label: 'Undo', onClick: () => void makePrivate(deal) } });
    } catch (e) {
      failed(e);
      setBusy(false);
    }
  };
  return (
    <button type="button" className={className} disabled={busy} onClick={() => void share()}>
      <Users className="h-4 w-4" aria-hidden /> Share with {team.name}
    </button>
  );
}

/** Who shares this test, and who changed it last. */
export function SharedLine({ deal }: { deal: DraftDeal }) {
  const [asking, setAsking] = useState(false);
  const { team, offline } = useTeam();
  const m = deal.team;
  if (!m || !team) return null;
  const who = m.by === team.me ? 'you' : m.byName;
  const comments = team.comments.filter((c) => c.dealId === deal.id).length;
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[14.5px] text-sand-700">
      <span className="inline-flex items-center gap-1.5 font-semibold text-sand-900"><Users className="h-4 w-4 text-ember-700" aria-hidden /> Shared with {team.name}</span>
      {who && <span>Last changed by {who}, {relativeTime(m.at)}</span>}
      {offline && <span role="status" className="text-red-700">Foil cannot reach your team. Your changes wait in this browser.</span>}
      {mayUnshare(deal, team) && <button type="button" className={cx(LINK, 'py-1.5')} onClick={() => setAsking(true)}>Make it private</button>}
      <Modal
        open={asking}
        onClose={() => setAsking(false)}
        title={`Make “${deal.name}” private?`}
        description={<PrivateText comments={comments} />}
        footer={
          <>
            <Button variant="ghost" data-autofocus onClick={() => setAsking(false)}>Keep it shared</Button>
            <Button variant="primary" onClick={() => { setAsking(false); void makePrivate(deal); }}>Make it private</Button>
          </>
        }
      />
    </p>
  );
}

export function PrivateText({ comments }: { comments: number }) {
  return (
    <>
      It leaves everyone else’s list, and its comments are removed. You keep the test and its results.
      {comments > 0 && ` The ${comments === 1 ? 'comment on it is' : `${comments} comments on it are`} deleted.`}
    </>
  );
}
