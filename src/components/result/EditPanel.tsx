import { Loader2, Sparkles } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { EDIT_MAX, EDIT_MIN, gaps, isHeader, lineOf, placeFor } from '../../../api/_lib/edit';
import { ROLE, theBuyer } from '../../data/committee';
import { TYPED_TEXT } from '../../data/pageText';
import { ApiError, api } from '../../lib/cloud';
import { EDIT_RUNS, type BuyerResult, type SavedCopy } from '../../logic/pageTest';
import type { DraftDeal, EditDraft } from '../../store/deals';
import { Button } from '../ui';
import { ACTION, ACTION_QUIET } from './actions';

const short = (s: string, n = 90) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/**
 * One paragraph, changed here and nowhere else. The buyers read a copy of the page with
 * the new words, so nothing has to be published to find out whether they help.
 */
export function EditPanel({
  deal,
  copy,
  buyers,
  disabled,
  primary,
  left,
  onSave,
  onTest,
  onUsed,
}: {
  deal: DraftDeal;
  copy: SavedCopy;
  /** Buyers who block, most frequent first. */
  buyers: BuyerResult[];
  disabled: boolean;
  /** Is testing this edit the next step on the screen? */
  primary: boolean;
  /** Runs left this month, when known. */
  left: number | null;
  onSave: (e: EditDraft) => void;
  onTest: (e: EditDraft) => Promise<string | null>;
  onUsed: (used: number) => void;
}) {
  const id = useId();
  const needs = useMemo(() => buyers.flatMap((b) => b.needs.filter((n) => n.blocked.k > 0).map((n) => ({ ...n, owner: b.id }))), [buyers]);
  const pages = useMemo(() => (copy.vendors[0]?.pages ?? []).filter((p) => p.text), [copy]);

  /** The sentence the buyer stopped at, ready to rewrite. Without one, the best place for a new paragraph. */
  const startFor = (needId: string): EditDraft => {
    const n = needs.find((x) => x.id === needId) ?? needs[0];
    const quoted = n?.quote ? pages.map((p) => ({ url: p.url, at: lineOf(p.text!, n.quote!.text) })).find((x) => x.at) : undefined;
    if (quoted?.at) return { need: n.id, url: quoted.url, at: quoted.at, how: 'replace', text: quoted.at };
    const p = pages[0];
    return { need: n?.id ?? '', url: p?.url ?? '', at: (p && placeFor(p.text!, n?.text ?? '')) ?? '', how: 'below', text: '' };
  };

  const saved = deal.edit;
  const usable = saved && needs.some((n) => n.id === saved.need) && pages.some((p) => p.url === saved.url && p.text!.split('\n').includes(saved.at));
  const edit = usable ? saved : startFor(needs[0]?.id ?? '');
  const need = needs.find((n) => n.id === edit.need);
  const [drafting, setDrafting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!need || !pages.length) return null;

  const lines = pages.flatMap((p) => p.text!.split('\n').filter((l, i, all) => !isHeader(l) && l.length >= 12 && all.indexOf(l) === i).map((l) => ({ url: p.url, line: l })));
  const spot = Math.max(0, lines.findIndex((l) => l.url === edit.url && l.line === edit.at));
  const open = gaps(edit.text);
  const same = edit.how === 'replace' && edit.text.trim() === edit.at;
  const set = (patch: Partial<EditDraft>) => {
    setError(null);
    onSave({ ...edit, ...patch });
  };
  /** Text the customer wrote is kept. Only an untouched start follows the choice above it. */
  const untouched = same || !edit.text.trim();
  const move = (patch: Pick<EditDraft, 'how'> | Pick<EditDraft, 'url' | 'at'>) => {
    const next = { ...edit, ...patch };
    set({ ...patch, text: untouched ? (next.how === 'replace' ? next.at : '') : edit.text });
  };

  const suggest = async () => {
    setError(null);
    setDrafting(true);
    try {
      const r = await api<{ text: string; used: number }>('/api/runs/suggest', { dealId: deal.id, snapshotId: copy.id, owner: need.owner, need: need.text, current: edit.how === 'replace' ? edit.at : undefined });
      onUsed(r.used);
      set({ text: r.text });
      requestAnimationFrame(() => document.getElementById(`${id}-text`)?.focus());
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Foil could not draft a paragraph. Try again, or write it yourself.');
    } finally {
      setDrafting(false);
    }
  };

  const test = async () => {
    const text = edit.text.replace(/\s+/g, ' ').trim();
    const problem = text.length < EDIT_MIN ? 'Write at least one full sentence first.' : same ? 'This is the text already on your page. Change it, then test it.' : open.length ? `Fill in ${open.length === 1 ? 'the part' : 'the parts'} in square brackets first: ${open.join(', ')}. Say only what is true.` : null;
    if (problem) {
      setError(problem);
      document.getElementById(`${id}-text`)?.focus();
      return;
    }
    setError(null);
    setSaving(true);
    const failed = await onTest({ ...edit, text });
    setSaving(false);
    if (failed) {
      setError(failed);
      requestAnimationFrame(() => document.getElementById(`${id}-text`)?.focus());
    }
  };

  const busy = disabled || drafting || saving;
  return (
    <section aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`} className="text-[18px] font-bold text-sand-900">What to change first</h3>
      <p className="mt-1.5 max-w-[65ch] text-[16px] leading-relaxed text-sand-800">
        {need.quote ? 'Rewrite the sentence they stopped at' : `Tell ${theBuyer(need.owner)} what your page leaves out`}, then ask the same buyers. Your live page does not change.
      </p>

      {needs.length > 1 && (
        <div className="mt-4 max-w-[65ch]">
          <label htmlFor={`${id}-need`} className="block text-[15px] font-semibold text-sand-900">Answer this need</label>
          <select id={`${id}-need`} className="input mt-1 h-11 w-full" value={need.id} disabled={busy} onChange={(e) => { setError(null); onSave(startFor(e.target.value)); }}>
            {needs.map((n) => (
              <option key={n.id} value={n.id}>{ROLE[n.owner] ?? n.owner}: {short(n.text)}</option>
            ))}
          </select>
        </div>
      )}

      <div className="mt-4 max-w-[65ch] border-l-4 border-ember-200 bg-white px-4 py-3">
        <p className="text-[14px] font-semibold text-sand-600">{edit.how === 'replace' ? 'On your page now' : 'Your new paragraph goes below this one'}</p>
        <p className="mt-1 [overflow-wrap:anywhere] text-[15.5px] leading-relaxed text-sand-800">{short(edit.at, 400)}</p>
      </div>
      <details className="mt-2 max-w-[65ch]">
        <summary className="inline-flex min-h-11 cursor-pointer items-center text-[15px] font-semibold text-ember-700 underline decoration-ember-300 underline-offset-4">Change the place</summary>
        <fieldset className="mt-2" disabled={busy}>
          <legend className="sr-only">Rewrite the paragraph, or add a new one</legend>
          {(['replace', 'below'] as const).map((h) => (
            <label key={h} className="mr-6 inline-flex min-h-11 items-center gap-2 text-[15px] text-sand-900">
              <input type="radio" name={`${id}-how`} className="h-4 w-4 accent-ember-700" checked={edit.how === h} onChange={() => move({ how: h })} />
              {h === 'replace' ? 'Rewrite this paragraph' : 'Add a new one below it'}
            </label>
          ))}
        </fieldset>
        <label htmlFor={`${id}-at`} className="mt-2 block text-[15px] font-semibold text-sand-900">Paragraph on your page</label>
        <select id={`${id}-at`} className="input mt-1 h-11 w-full" value={spot} disabled={busy} onChange={(e) => { const l = lines[Number(e.target.value)]; move({ url: l.url, at: l.line }); }}>
          {lines.map((l, i) => (
            <option key={`${l.url}-${i}`} value={i}>{short(l.line)}</option>
          ))}
        </select>
      </details>

      <div className="mt-4 max-w-[65ch]">
        <label htmlFor={`${id}-text`} className="block text-[15px] font-semibold text-sand-900">Your new paragraph</label>
        <textarea
          id={`${id}-text`}
          className="input mt-1 min-h-[132px] w-full py-2.5 text-[16px] leading-relaxed"
          rows={5}
          maxLength={EDIT_MAX}
          value={edit.text}
          disabled={busy}
          placeholder={`Answer “${short(need.text, 80)}” in one or two plain sentences.`}
          aria-invalid={!!error}
          aria-describedby={`${id}-help${error ? ` ${id}-error` : ''}`}
          onChange={(e) => set({ text: e.target.value })}
        />
        <p id={`${id}-help`} className="mt-1.5 text-[14.5px] text-sand-700">
          {open.length ? `Fill in ${open.length === 1 ? 'the part' : 'the parts'} in square brackets. Your page does not say it, so Foil did not guess.` : 'Say only what is true. The buyers look for a sentence they can quote.'}
        </p>
        {TYPED_TEXT && <p className="mt-1 text-[14.5px] text-sand-700">{TYPED_TEXT}</p>}
        {error && <p id={`${id}-error`} role="alert" className="mt-2 text-[15px] font-semibold text-red-600">{error}</p>}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
        <button type="button" className={primary ? ACTION : ACTION_QUIET} disabled={busy} onClick={() => void test()}>
          {saving && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />} Test this edit
        </button>
        <Button className="min-h-11" icon={drafting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} disabled={busy} onClick={() => void suggest()}>
          {drafting ? 'Drafting a paragraph' : 'Draft it for me'}
        </Button>
      </div>
      <p className="mt-2 text-[14.5px] text-sand-700">
        A test is {EDIT_RUNS} runs, about 2 minutes. A draft counts as 1 run.{left !== null && left < EDIT_RUNS ? ` You have ${left} left this month.` : ''}
      </p>
    </section>
  );
}
