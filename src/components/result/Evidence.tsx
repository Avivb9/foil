import { useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SEATS } from '../../../api/_lib/buyers';
import { isStanding } from '../../../api/_lib/brief';
import { ROLE } from '../../data/committee';
import { answersOf, runList, verdictLabel, type NeedAnswers } from '../../logic/evidence';
import { formatDateTime } from '../../logic/format';
import type { EditTest, Run } from '../../logic/pageTest';
import type { DraftRequirement } from '../../store/deals';
import { cx } from '../ui';
import { RedCard } from './PageResult';

/** Every quote and verdict behind a result. Each claim on the Result tab links to its need here. */
export function Evidence({
  runs,
  readAt,
  asked,
  vendors,
  edits,
  runsOn,
  first,
}: {
  /** Runs on the published page. */
  runs: Run[];
  readAt: string;
  asked: DraftRequirement[];
  vendors: string[];
  /** Copies with a tested paragraph, newest first. */
  edits: EditTest[];
  runsOn: (copy: string) => Run[];
  /** The buyer to open with. */
  first: string;
}) {
  const [params, setParams] = useSearchParams();
  const buyer = SEATS.find((r) => r === params.get('buyer')) ?? first;
  const vendor = vendors.find((v) => v === params.get('vendor')) ?? vendors[0];
  const copy = edits.find((e) => e.id === params.get('copy'));
  const need = params.get('need');
  const shown = copy ? runsOn(copy.id) : runs;
  const set = (k: string, v: string) => {
    params.set('tab', 'evidence');
    params.delete('need');
    if (v) params.set(k, v);
    else params.delete(k);
    setParams(params, { replace: true });
  };
  useEffect(() => {
    if (!need) return;
    const el = document.getElementById(`need-${need}`);
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: 'center' });
  }, [need]);
  const all = useMemo(() => answersOf(shown, vendor, buyer, asked), [shown, vendor, buyer, asked]);
  const own = all.filter((n) => n.owner === buyer);
  const rest = all.filter((n) => n.owner !== buyer);
  const who = ROLE[buyer] ?? buyer;
  return (
    <section aria-labelledby="evidence-title" className="border border-ember-200 bg-white">
      <div className="px-5 py-5 sm:px-6">
        <h2 id="evidence-title" className="font-display text-[28px] font-extrabold leading-tight text-ember-900">Every answer and every quote</h2>
        <p className="mt-1.5 max-w-[68ch] text-[16px] leading-relaxed text-sand-800">
          {shown.length} {shown.length === 1 ? 'run' : 'runs'} on the pages saved {formatDateTime(readAt)}. Foil looks up each quote on the saved page. A “yes” without a real quote does not count as a yes.
        </p>
        <div className="mt-4 flex flex-wrap gap-4">
          <Pick label="Buyer" value={buyer} onChange={(v) => set('buyer', v)} options={SEATS.map((r) => [r, ROLE[r]])} />
          {vendors.length > 1 && <Pick label="Page" value={vendor} onChange={(v) => set('vendor', v)} options={vendors.map((v) => [v, v])} />}
          {edits.length > 0 && <Pick label="Copy" value={copy?.id ?? ''} onChange={(v) => set('copy', v)} options={[['', 'Published page'], ...edits.map((e): [string, string] => [e.id, e.edit.filler ? 'With the empty paragraph' : `With your edit: ${e.edit.text.slice(0, 40)}…`])]} />}
        </div>
      </div>
      <ul className="divide-y divide-ember-100 border-t border-ember-200 px-5 sm:px-6">
        {own.map((n) => <Row key={n.id} need={n} lit={n.id === need} />)}
        {!own.length && <li className="py-6 text-[16px] text-sand-800">{who} has no need of their own in this test{buyer === 'economic_buyer' ? '. They can veto the final decision' : ''}. {rest.length ? 'Their answers on the other needs are below.' : ''}</li>}
      </ul>
      {rest.length > 0 && (
        <details className="border-t border-ember-200 px-5 sm:px-6" open={rest.some((n) => n.id === need) || undefined}>
          <summary className="cursor-pointer py-4 text-[16px] font-semibold text-ember-700">What this buyer said about the other buyers’ needs</summary>
          <p className="max-w-[68ch] pb-2 text-[15px] text-sand-700">These answers shape which vendor they prefer. They never block, because each need belongs to one buyer.</p>
          <ul className="divide-y divide-ember-100">
            {rest.map((n) => <Row key={n.id} need={n} lit={n.id === need} />)}
          </ul>
        </details>
      )}
    </section>
  );
}

function Pick({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <label className="block min-w-0 text-[14px] font-semibold text-sand-700">
      {label}
      <select className="input mt-1 max-w-full sm:max-w-[320px]" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

function Row({ need, lit }: { need: NeedAnswers; lit: boolean }) {
  return (
    <li className={cx('py-6', lit && 'bg-canary-50 px-4 [margin-inline:-1rem]')}>
      <h3 id={`need-${need.id}`} tabIndex={-1} className="max-w-[65ch] text-[17px] font-semibold leading-snug text-sand-900 focus-visible:ring-0 focus-visible:ring-offset-0">
        <span className="font-normal text-sand-600">{isStanding(need.id) ? 'From a lost deal: ' : need.kind === 'deal_breaker' ? 'Deal-breaker: ' : 'Needs: '}</span>
        {need.text}
      </h3>
      <ul className="mt-3 space-y-4">
        {need.answers.map((a) => (
          <li key={`${a.verdict}-${a.runs[0]}`} className="grid gap-1.5 md:grid-cols-[minmax(0,240px)_1fr] md:gap-8">
            <div>
              <p className={cx('flex items-center gap-2 text-[15.5px] font-semibold', a.blocks ? 'text-red-600' : 'text-sand-900')}>
                {a.blocks && <RedCard />} {verdictLabel(need.kind, a.verdict)}{a.blocks ? '. Blocks' : ''}
              </p>
              <p className="text-[14px] text-sand-600">{runList(a.runs)}</p>
            </div>
            <div className="max-w-[65ch] text-[15.5px] leading-relaxed text-sand-900">
              {a.quote ? (
                <>
                  <q className={cx('box-decoration-clone px-1 py-0.5', a.found ? 'bg-canary-100' : 'bg-red-50')}>{a.quote.text}</q>
                  <p className="mt-1 text-[14px] text-sand-600 [overflow-wrap:anywhere]">{a.found ? 'Found on the page' : 'Not found on the page, so it does not count'}{a.quote.url ? `, ${a.quote.url.replace(/^https?:\/\//, '')}` : ''}</p>
                </>
              ) : (
                <p className="text-sand-700">No sentence quoted.</p>
              )}
              {a.downgraded && <p className="mt-1 text-[14.5px] text-sand-700">The buyer said yes here. Foil could not find their quote, so it counts as unanswered.</p>}
              {a.note && <p className="mt-1 text-[14.5px] text-sand-700">In the buyer’s words: {a.note}</p>}
            </div>
          </li>
        ))}
      </ul>
    </li>
  );
}
