import { X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { addComment, deleteComment, resolveComment, useTeam } from '../../lib/team';
import { formatDateTime, relativeTime } from '../../logic/format';
import { aboutLine, type CommentAbout, type TeamComment } from '../../logic/team';
import type { DraftDeal } from '../../store/deals';
import { toast } from '../../store/ui';
import { LINK } from '../result/actions';
import { Avatar, Button, Modal, cx, modKey } from '../ui';

const MAX = 2000;
/** What someone started to write, per test. It is still there when they come back to the page. */
const started = new Map<string, string>();
const said = (e: unknown) => (e instanceof Error ? e.message : 'Foil could not reach your team. Try again in a minute.');

/** Takes the reader and the keyboard to a comment. */
export function goToComment(id: number) {
  const el = document.getElementById(`comment-${id}`);
  const more = el?.closest('details');
  if (more) more.open = true;
  el?.focus({ preventScroll: true });
  el?.scrollIntoView({ block: 'center' });
}

export function Comments({ deal, about, onAbout, open }: { deal: DraftDeal; about: CommentAbout | null; onAbout: (a: CommentAbout | null) => void; open: number | null }) {
  const team = useTeam((s) => s.team);
  const [body, setBody] = useState(started.get(deal.id) ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [doomed, setDoomed] = useState<TeamComment | null>(null);
  const all = (team?.comments ?? []).filter((c) => c.dealId === deal.id);
  const now = all.filter((c) => !c.resolvedAt);
  const done = all.filter((c) => c.resolvedAt);

  // A link from the bell opens the page on that comment, once.
  const arrived = useRef<number | null>(null);
  const here = open !== null && all.some((c) => c.id === open);
  useEffect(() => {
    if (!here || arrived.current === open) return;
    arrived.current = open;
    goToComment(open!);
  }, [here, open]);

  if (!team) return null;

  const write = (v: string) => {
    setBody(v);
    setErr(null);
    started.set(deal.id, v);
  };
  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    if (!body.trim()) {
      setErr('Write something first.');
      return document.getElementById('comment-body')?.focus();
    }
    setBusy(true);
    setErr(null);
    try {
      await addComment(deal.id, body.trim(), about);
      write('');
      onAbout(null);
    } catch (x) {
      setErr(said(x));
    }
    setBusy(false);
  };
  /** The comment moves or goes away, and the button that was pressed with it. */
  const act = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      requestAnimationFrame(() => document.getElementById('comments-title')?.focus({ preventScroll: true }));
    } catch (x) {
      toast({ tone: 'error', title: said(x) });
    }
  };

  const one = (c: TeamComment) => {
    const mine = c.author === team.me;
    return (
      <li key={c.id} id={`comment-${c.id}`} tabIndex={-1} className="flex gap-3 px-5 py-4 focus-visible:ring-inset sm:px-6">
        <Avatar name={c.name} size={32} />
        <div className="min-w-0 flex-1">
          <p className="text-[14.5px] text-sand-600">
            <span className="font-semibold text-sand-900">{mine ? 'You' : c.name}</span> <time dateTime={c.at} title={formatDateTime(c.at)}>{relativeTime(c.at)}</time>
          </p>
          {c.about && <p className="mt-1 border-l-4 border-ember-200 pl-3 text-[14.5px] text-sand-700">{aboutLine(c.about)}</p>}
          <p className="mt-1.5 max-w-[65ch] whitespace-pre-wrap break-words text-[16px] leading-relaxed text-sand-900">{c.body}</p>
          <div className="mt-1 flex flex-wrap gap-x-5 text-[14.5px]">
            <button type="button" className={cx(LINK, 'min-h-9')} onClick={() => void act(() => resolveComment(c.id, !c.resolvedAt))}>{c.resolvedAt ? 'Open again' : 'Mark as resolved'}<span className="sr-only">, comment by {mine ? 'you' : c.name}</span></button>
            {(mine || team.me === team.owner) && <button type="button" className={cx(LINK, 'min-h-9')} onClick={() => setDoomed(c)}>Delete<span className="sr-only"> comment by {mine ? 'you' : c.name}</span></button>}
          </div>
        </div>
      </li>
    );
  };

  return (
    <section aria-labelledby="comments-title" className="mt-10">
      <h2 id="comments-title" tabIndex={-1} className="text-[19px] font-bold text-sand-900 focus:outline-none">Comments</h2>
      {all.length === 0 && <p className="mt-1 max-w-[65ch] text-[15.5px] leading-relaxed text-sand-700">Say what you would change, or ask {team.members.length > 1 ? 'your team' : 'the people you invite'} a question. They see it under the bell the next time they open Foil.</p>}
      <div className="mt-3 border border-ember-200 bg-white">
        {now.length > 0 && <ul className="divide-y divide-ember-100 border-b border-ember-200">{now.map(one)}</ul>}
        <form onSubmit={(e) => void send(e)} noValidate className="p-5 sm:p-6">
          {about && (
            <p className="mb-3 flex items-start justify-between gap-3 border-l-4 border-canary-400 bg-canary-50 py-1 pl-3 text-[14.5px] text-sand-900">
              <span className="py-1.5">About: {aboutLine(about)}</span>
              <button type="button" onClick={() => onAbout(null)} aria-label="Comment on the whole test instead" className="flex h-9 w-9 shrink-0 items-center justify-center text-sand-600 hover:text-sand-900"><X className="h-4 w-4" aria-hidden /></button>
            </p>
          )}
          <label htmlFor="comment-body" className="text-[15px] font-semibold text-sand-900">Add a comment</label>
          <textarea
            id="comment-body"
            rows={3}
            maxLength={MAX}
            className={cx('input mt-1.5 h-auto py-2.5 text-[16px] leading-relaxed', err && 'input-error')}
            value={body}
            onChange={(e) => write(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void send(); }}
            aria-invalid={!!err || undefined}
            aria-describedby={err ? 'comment-err' : undefined}
          />
          {err && <p id="comment-err" role="alert" className="mt-1 text-[14.5px] text-red-600">{err}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button type="submit" loading={busy}>Add comment</Button>
            <span className="hidden text-[13.5px] text-sand-600 sm:inline">{modKey} Enter works too</span>
          </div>
        </form>
        {done.length > 0 && (
          <details className="border-t border-ember-200">
            <summary className="cursor-pointer px-5 py-3 text-[15px] font-semibold text-ember-700 sm:px-6">{done.length} resolved {done.length === 1 ? 'comment' : 'comments'}</summary>
            <ul className="divide-y divide-ember-100 border-t border-ember-100">{done.map(one)}</ul>
          </details>
        )}
      </div>
      <Modal
        open={!!doomed}
        onClose={() => setDoomed(null)}
        title="Delete this comment?"
        description="It goes away for everyone, and you cannot get it back."
        footer={
          <>
            <Button variant="ghost" data-autofocus onClick={() => setDoomed(null)}>Keep it</Button>
            <Button variant="danger" onClick={() => { const c = doomed!; setDoomed(null); void act(() => deleteComment(c.id)); }}>Delete</Button>
          </>
        }
      />
    </section>
  );
}
