import { Download } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { SEATS } from '../../../api/_lib/buyers';
import { fillerFor } from '../../../api/_lib/edit';
import { ROLE, theBuyer } from '../../data/committee';
import { download } from '../../lib/download';
import { answerRows, fileName, toCsv, toJson } from '../../logic/exportRuns';
import { EDIT_RUNS, kOfN, likelyRange, method, runsToCall, share, versionsIn, type BuyerResult, type EditTest, type Need, type Run, type SavedCopy } from '../../logic/pageTest';
import type { DraftDeal } from '../../store/deals';
import { ACTION_QUIET, LINK } from './actions';
import { CallTag } from './BeforeAfter';

export interface PageRow {
  vendor: string;
  url: string;
  chars: number;
  error: string | null;
}
/** Under this, a page has too little text to judge. The server uses the same number. */
export const readable = (p: PageRow) => !p.error && p.chars >= 200;
export const rowsOf = (s: SavedCopy): PageRow[] => s.vendors.flatMap((v) => v.pages.map((p) => ({ vendor: v.name, url: p.url, chars: p.chars, error: p.error ?? null })));

/** What stands behind a result: the odds, the quotes, the model, a check of the buyers, and the raw answers. */
export function Method({
  deal,
  runs,
  copy,
  top,
  filler,
  disabled,
  onFiller,
  onMore,
  everything,
}: {
  deal: DraftDeal;
  runs: Run[];
  copy: SavedCopy | null;
  /** The buyer who blocks most, and the need behind it. */
  top: { buyer: BuyerResult; need: Need } | null;
  /** The latest check with an empty paragraph on this copy. */
  filler: EditTest | null;
  disabled: boolean;
  onFiller: (need: string) => Promise<string | null>;
  onMore: (t: EditTest, more: { before: number; after: number }) => void;
  /** Every run and copy of this test, for the download. */
  everything: { runs: Run[]; copies: SavedCopy[] };
}) {
  const how = method(runs);
  const changed = SEATS.filter((r) => versionsIn(runs, r).some((v) => v > 1));
  const [error, setError] = useState<string | null>(null);
  const more = filler && filler.call !== 'better' && filler.call !== 'worse' ? runsToCall(filler.before, filler.after) : null;
  const who = theBuyer(filler?.edit.owner ?? top?.buyer.id ?? '');
  const save = (kind: 'csv' | 'json') => {
    const { runs: all, copies } = everything;
    if (kind === 'csv') download(fileName(deal.name, 'csv'), toCsv(answerRows(all, copies, deal)), 'text/csv');
    else download(fileName(deal.name, 'json'), toJson(all, copies, deal), 'application/json');
  };
  return (
    <>
      <ul className="list-disc space-y-2 pl-5">
        {top && (
          <li>
            {ROLE[top.buyer.id] ?? top.buyer.id} blocked in {kOfN(top.buyer.blocked)} runs, which is {share(top.buyer.blocked)}%. With this many runs, the true share is likely between {likelyRange(top.buyer.blocked).lo}% and {likelyRange(top.buyer.blocked).hi}%. More runs narrow that range.
          </li>
        )}
        {how.checked > 0 && <li>Foil looked up {how.checked} quotes on the saved pages and found {how.verified}. A “yes” without a real quote counts as unclear.</li>}
        <li>
          {changed.length ? `Buyers you changed: ${changed.map((r) => `${ROLE[r]}, version ${versionsIn(runs, r).join(' and ')}`).join('; ')}. The others are as Foil ships them.` : 'All five buyers are as Foil ships them.'} <Link to={`/buyers?from=${deal.id}`} className={LINK}>See your buyers</Link>
        </li>
        <li>Code works out the final decision from the buyers’ answers. The AI does not decide it.</li>
        {how.models.length > 0 && <li>AI model: {how.models.join(', ')}.</li>}
      </ul>

      {(filler || top) && copy && (
        <section aria-labelledby="filler-title" className="mt-6">
          <h3 id="filler-title" tabIndex={-1} className="text-[16px] font-bold text-sand-900 focus-visible:ring-0 focus-visible:ring-offset-0">Do the buyers want an answer, or just the right words?</h3>
          {filler ? (
            <>
              <p className="mt-1">Foil added this to a copy of your page. It names the need and answers nothing: <q>{filler.edit.text}</q></p>
              {filler.after.n > 0 ? (
                <p className="mt-2 text-sand-900">
                  {who.charAt(0).toUpperCase() + who.slice(1)} blocked in {kOfN(filler.before)} before, and in {kOfN(filler.after)} with the empty paragraph. <CallTag call={filler.call} className="text-[14px]" />{' '}
                  {filler.call === 'better'
                    ? 'They fell for it. On this need, an edit can look good without answering anything, so ask a real person too.'
                    : filler.call === 'worse'
                      ? 'The empty paragraph made them block more. They were not fooled by it.'
                      : filler.call === 'close'
                        ? 'Empty words made no clear difference, which is what you want to see here.'
                        : 'If more runs still show no clear change, empty words do not fool them.'}
                </p>
              ) : (
                <p className="mt-2 text-sand-900">The buyers have not read it yet.</p>
              )}
              {more && (
                <button type="button" className={`${ACTION_QUIET} mt-3`} disabled={disabled} onClick={() => onMore(filler, more)}>
                  Add {more.before + more.after} runs to be sure
                </button>
              )}
            </>
          ) : top && (
            <>
              <p className="mt-1">
                You can check. Foil adds a paragraph to a copy of your page that names what {who} wants and answers nothing: <q>{fillerFor(top.need.text)}</q> If they block as often as before, they are looking for a real answer.
              </p>
              <button type="button" className={`${ACTION_QUIET} mt-3`} disabled={disabled} onClick={() => void onFiller(top.need.id).then(setError)}>
                Run this check: {EDIT_RUNS} runs
              </button>
            </>
          )}
          {error && <p role="alert" className="mt-2 font-semibold text-red-700">{error}</p>}
        </section>
      )}

      {copy && (
        <>
          <h3 className="mt-6 text-[16px] font-bold text-sand-900">Pages the buyers read</h3>
          <ul className="mt-1 divide-y divide-ember-100">
            {rowsOf(copy).map((p) => (
              <li key={`${p.vendor}-${p.url}`} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2">
                <span><b className="font-semibold">{p.vendor}</b> <span className="break-all text-sand-600">{p.url}</span></span>
                <span className={readable(p) ? 'text-sand-600' : 'font-semibold text-red-600'}>{readable(p) ? `${p.chars.toLocaleString()} characters` : 'Could not be read'}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      <h3 className="mt-6 text-[16px] font-bold text-sand-900">Take the answers with you</h3>
      <p className="mt-1">Every answer from all {everything.runs.length} {everything.runs.length === 1 ? 'run' : 'runs'} of this test, including runs on older copies and on your edits.</p>
      <div className="mt-3 flex flex-wrap gap-3">
        <button type="button" className={ACTION_QUIET} onClick={() => save('csv')}><Download className="h-4 w-4" aria-hidden /> CSV for a spreadsheet</button>
        <button type="button" className={ACTION_QUIET} onClick={() => save('json')}><Download className="h-4 w-4" aria-hidden /> JSON</button>
      </div>
    </>
  );
}
