import { MessageSquareQuote, Pencil, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { RoleKey } from '../../../api/_lib/agent';
import { BUYER_MAX, MAX_STANDING, NEED_MAX, SEATS, STANDARD, isStandard, type BuyerText } from '../../../api/_lib/buyers';
import { ROLE } from '../../data/committee';
import { NEED_OWNERS } from '../../logic/brief';
import { guessOwner } from '../../logic/objection';
import { useTeam } from '../../lib/team';
import { useApp } from '../../store/app';
import { toast } from '../../store/ui';
import { Badge, Button, Field, IconButton, Modal, cx } from '../ui';

const PARTS: { key: keyof BuyerText; label: string; hint: string }[] = [
  { key: 'who', label: 'Who they are', hint: 'Their job, and the kind of company they work for.' },
  { key: 'cares', label: 'What they care about', hint: 'The things they look for first.' },
  { key: 'no', label: 'What makes them say no', hint: 'Be specific. This is the part that changes results most.' },
];

const isSeat = (r: string | null): r is RoleKey => !!r && (SEATS as string[]).includes(r);

/** The five AI buyers. One panel for the whole workspace: every page test and every statement is read by them. */
export function PanelSection({ open, onOpened }: { open: { edit: string | null; objection: boolean }; onOpened: () => void }) {
  const panel = useApp((s) => s.panel);
  const removeStanding = useApp((s) => s.removeStanding);
  const addStanding = useApp((s) => s.addStanding);
  const team = useTeam((s) => s.team?.name);
  const [editing, setEditing] = useState<RoleKey | null>(null);
  const [adding, setAdding] = useState(false);

  // A page test can send people straight to one buyer, or to the objection form.
  useEffect(() => {
    if (isSeat(open.edit)) setEditing(open.edit);
    else if (open.objection) setAdding(true);
    else return;
    onOpened();
  }, [open, onOpened]);

  return (
    <section aria-labelledby="panel-title" className="mt-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="panel-title" className="font-display text-[26px] font-extrabold leading-tight text-ember-900">{team ? `The five AI buyers of ${team}` : 'Your five AI buyers'}</h2>
          <p className="mt-1 max-w-[62ch] text-[16px] leading-relaxed text-sand-700">
            They read every page test and every positioning statement. Make them match the people you really sell to, and the results follow.{team && ' Everyone in the team shares them, so a change reaches all of you.'}
          </p>
        </div>
        <Button size="lg" icon={<MessageSquareQuote className="h-4 w-4" />} onClick={() => setAdding(true)}>Add an objection from a lost deal</Button>
      </div>

      <ul className="mt-5 divide-y divide-ember-100 border border-ember-200 bg-white shadow-card">
        {SEATS.map((role) => {
          const b = panel[role] ?? { ...STANDARD[role], v: 1, always: [] };
          return (
            <li key={role} className="grid gap-4 px-5 py-6 sm:px-6 md:grid-cols-[minmax(0,240px)_1fr] md:gap-8">
              <div>
                <h3 className="text-[18px] font-bold leading-tight text-sand-900">{ROLE[role]}</h3>
                <p className="mt-2">
                  <Badge tone={isStandard(role, b) && !b.always.length ? 'neutral' : 'ember'}>{b.v > 1 ? `Version ${b.v}` : 'Version 1, as Foil ships it'}</Badge>
                </p>
                <Button className="mt-4" icon={<Pencil className="h-4 w-4" />} aria-label={`Change ${ROLE[role]}`} onClick={() => setEditing(role)}>Change this buyer</Button>
              </div>
              <div className="min-w-0">
                <dl className="max-w-[70ch] space-y-3 text-[16px] leading-relaxed">
                  {PARTS.map((p) => (
                    <div key={p.key}>
                      <dt className="text-[14px] font-semibold text-sand-600">{p.label}</dt>
                      <dd className="[overflow-wrap:anywhere] text-sand-900">{b[p.key]}</dd>
                    </div>
                  ))}
                </dl>
                {b.always.length > 0 && (
                  <div className="mt-4 max-w-[70ch] border-l-4 border-canary-400 bg-canary-50 px-4 py-3">
                    <p className="text-[14px] font-semibold text-sand-800">Asks every page for</p>
                    <ul className="mt-1 space-y-2">
                      {b.always.map((n) => (
                        <li key={n.id} className="flex items-start justify-between gap-3">
                          <span className="min-w-0 [overflow-wrap:anywhere] text-[16px] text-sand-900">
                            {n.text}
                            {n.said && <span className="block text-[14.5px] text-sand-700">From a lost deal: <q>{n.said}</q></span>}
                          </span>
                          <IconButton
                            label={`Stop asking for: ${n.text}`}
                            onClick={() => {
                              removeStanding(role, n.id);
                              toast({ title: 'Removed', body: 'New page tests no longer ask for it.', action: { label: 'Undo', onClick: () => addStanding(role, { text: n.text, said: n.said }) } });
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </IconButton>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <EditBuyer role={editing} onClose={() => setEditing(null)} />
      <AddObjection open={adding} onClose={() => setAdding(false)} />
    </section>
  );
}

function EditBuyer({ role, onClose }: { role: RoleKey | null; onClose: () => void }) {
  const panel = useApp((s) => s.panel);
  const setBuyer = useApp((s) => s.setBuyer);
  const team = useTeam((s) => s.team?.name);
  const [f, setF] = useState<BuyerText>(STANDARD.champion);
  const [errors, setErrors] = useState<Partial<Record<keyof BuyerText, string>>>({});
  // The dialog keeps its words while it closes.
  const last = useRef<RoleKey>('champion');
  if (role) last.current = role;
  const at = last.current;

  useEffect(() => {
    if (!role) return;
    const { who, cares, no } = panel[role] ?? STANDARD[role];
    setF({ who, cares, no });
    setErrors({});
    // Only when the dialog opens, so typing is never overwritten.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  const save = (text: BuyerText, said: string) => {
    const before = useApp.getState().panel;
    setBuyer(at, text);
    if (useApp.getState().panel !== before) toast({ tone: 'success', title: said, body: 'Ask again on a page test to see what changes.' });
    onClose();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const missing = Object.fromEntries(PARTS.filter((p) => f[p.key].trim().length < 3).map((p) => [p.key, 'Write at least a few words'])) as typeof errors;
    setErrors(missing);
    const first = PARTS.find((p) => missing[p.key]);
    if (first) document.getElementById(`buyer-${first.key}`)?.focus();
    else save(f, `${ROLE[at]} saved as version ${(panel[at]?.v ?? 1) + 1}`);
  };

  return (
    <Modal
      open={!!role}
      onClose={onClose}
      width="max-w-2xl"
      title={`Change ${ROLE[at]}`}
      description={`Every page test and statement from now on uses this buyer${team ? `, for everyone in ${team}` : ''}. Results you already have stay as they are, with the version that gave them.`}
      footer={
        <>
          {panel[at] && !isStandard(at, panel[at]) && (
            <Button variant="ghost" className="mr-auto" onClick={() => save(STANDARD[at], `${ROLE[at]} is back to how Foil ships it`)}>Back to how Foil ships it</Button>
          )}
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="buyer-form">Save this buyer</Button>
        </>
      }
    >
      <form id="buyer-form" onSubmit={submit} noValidate className="space-y-5 pb-2">
        {PARTS.map((p, i) => (
          <Field key={p.key} label={p.label} htmlFor={`buyer-${p.key}`} hint={p.hint} error={errors[p.key]}>
            <textarea
              id={`buyer-${p.key}`}
              data-autofocus={i === 0 || undefined}
              rows={2}
              maxLength={BUYER_MAX}
              className={cx('input resize-y text-[16px]', errors[p.key] && 'input-error')}
              aria-invalid={!!errors[p.key] || undefined}
              value={f[p.key]}
              onChange={(e) => { setF({ ...f, [p.key]: e.target.value }); setErrors({}); }}
            />
          </Field>
        ))}
      </form>
    </Modal>
  );
}

function AddObjection({ open, onClose }: { open: boolean; onClose: () => void }) {
  const panel = useApp((s) => s.panel);
  const addStanding = useApp((s) => s.addStanding);
  const [said, setSaid] = useState('');
  const [owner, setOwner] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const count = Object.values(panel).reduce((n, b) => n + b.always.length, 0);
  const who = owner ?? guessOwner(said) ?? NEED_OWNERS[0];

  useEffect(() => {
    if (!open) return;
    setSaid('');
    setOwner(null);
    setText('');
    setError('');
  }, [open]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const need = text.trim();
    if (need.length < 5) {
      setError('Say what the page must prove, in a few words');
      return document.getElementById('obj-need')?.focus();
    }
    if (!addStanding(who as RoleKey, { text: need, ...(said.trim() ? { said: said.trim() } : {}) })) return setError(`Your buyers already ask for ${MAX_STANDING} things in every test. Remove one first.`);
    toast({ tone: 'success', title: `${ROLE[who]} now asks for this`, body: 'It is part of every page test from the next run on.' });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      width="max-w-2xl"
      title="Add an objection from a lost deal"
      description="A real no is worth more than a guess. One of your buyers will ask every page for it from now on."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" type="submit" form="objection-form" disabled={count >= MAX_STANDING}>Add it to my buyers</Button>
        </>
      }
    >
      <form id="objection-form" onSubmit={submit} noValidate className="space-y-5 pb-2">
        {count >= MAX_STANDING && <p role="status" className="border-l-4 border-canary-400 bg-canary-50 px-4 py-3 text-[15px] text-sand-900">Your buyers already ask for {MAX_STANDING} things in every test, which is the most. Remove one first.</p>}
        <Field label="What did they say?" htmlFor="obj-said" hint="Paste the words from the call or the email. They stay in your workspace and are never sent to the AI.">
          <textarea id="obj-said" data-autofocus rows={3} maxLength={BUYER_MAX} className="input resize-y text-[16px]" value={said} onChange={(e) => setSaid(e.target.value)} placeholder="Legal stopped it. They could not tell where our data would be stored." />
        </Field>
        <Field label="Who said it?" htmlFor="obj-who" hint={!owner && guessOwner(said) ? 'Foil guessed this from the words. Change it if it is wrong.' : undefined}>
          <select id="obj-who" className="input text-[16px]" value={who} onChange={(e) => setOwner(e.target.value)}>
            {NEED_OWNERS.map((r) => <option key={r} value={r}>{ROLE[r]}</option>)}
          </select>
        </Field>
        <Field label="What should your page prove?" htmlFor="obj-need" error={error} hint="Write it as something a page can answer.">
          <input id="obj-need" maxLength={NEED_MAX} className={cx('input text-[16px]', error && 'input-error')} aria-invalid={!!error || undefined} value={text} onChange={(e) => { setText(e.target.value); setError(''); }} placeholder="Customer data is stored in the EU" />
        </Field>
      </form>
    </Modal>
  );
}
