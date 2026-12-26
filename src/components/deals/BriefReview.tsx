import { ArrowRight, Loader2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ROLE } from '../../data/committee';
import { checkBrief, type BriefFields } from '../../logic/brief';
import { shortPage } from '../../logic/firstPage';
import { QUICK_RUNS } from '../../logic/pageTest';
import type { DraftDeal } from '../../store/deals';
import { cx } from '../ui';

const ABOUT = [
  ['buyer', 'Who is buying'],
  ['need', 'What they want to do'],
  ['budget', 'Budget'],
  ['statusQuo', 'What they use today'],
] as const;

const ROW = 'grid gap-1.5 py-2.5 sm:grid-cols-[190px_minmax(0,1fr)] sm:items-center sm:gap-6';
// The margin keeps a focused field clear of the bar at the bottom.
const FIELD = 'input h-11 scroll-mb-36 text-[16px]';

/** The drafted brief: every line filled in and editable, with one button. Edits are kept as you type. */
export function BriefReview({ deal, busy, onChange, onRun }: { deal: DraftDeal; busy: boolean; onChange: (f: BriefFields) => void; onRun: (f: BriefFields) => void }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { id: _id, createdAt: _c, updatedAt: _u, drafted: _d, buyers: _b, team: _t, ...f } = deal;

  // The draft arrives on its own, so tell keyboard and screen reader users where they are.
  useEffect(() => document.getElementById('review-title')?.focus({ preventScroll: true }), []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const r = checkBrief(f);
    setErrors(r.errors);
    const first = Object.keys(r.errors)[0];
    if (first) requestAnimationFrame(() => document.getElementById(`br-${first}`)?.focus());
    else onRun(r.clean);
  };

  return (
    <form
      onSubmit={submit}
      // Runs count against the plan, so only the button starts them, never Enter in a field.
      onKeyDown={(e) => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault(); }}
      noValidate aria-labelledby="review-title" className="mt-8 rounded-[3px] border border-ember-200 bg-white shadow-card">
      <div className="p-5 sm:p-6">
        <h2 id="review-title" tabIndex={-1} className="font-display text-[28px] font-extrabold leading-tight text-ember-900 focus-visible:ring-0 focus-visible:ring-offset-0">Does this sound like your buyer?</h2>
        <p className="mt-2 max-w-[62ch] text-[16px] leading-relaxed text-sand-800">
          Foil drafted this from <span className="break-all font-semibold">{shortPage(f.vendors[0]?.url ?? '')}</span>. It is a guess. Fix anything that is wrong, because the AI buyers judge your page against these lines.
        </p>

        <h3 className="mt-6 text-[17px] font-bold text-sand-900">The company</h3>
        <div className="mt-1 divide-y divide-ember-100">
          {ABOUT.map(([k, l]) => (
            <div key={k} className={ROW}>
              <label htmlFor={`br-${k}`} className="text-[15px] font-semibold text-sand-700">{l}</label>
              <input id={`br-${k}`} maxLength={300} className={FIELD} value={f[k]} onChange={(e) => onChange({ ...f, [k]: e.target.value })} />
            </div>
          ))}
        </div>

        <h3 className="mt-6 text-[17px] font-bold text-sand-900">What each buyer needs</h3>
        <p className="mt-1 max-w-[62ch] text-[15px] text-sand-700">Each buyer blocks the deal if your page does not prove their line. Clear a line to leave it out.</p>
        <div className="mt-1 divide-y divide-ember-100">
          {f.requirements.map((r, i) => {
            const k = `need-${r.id}`;
            return (
              <div key={r.id} className={ROW}>
                <label htmlFor={`br-${k}`} className="text-[15px] font-semibold text-sand-700">
                  {ROLE[r.owner] ?? r.owner}
                  {r.kind === 'deal_breaker' && <span className="block text-[13.5px] font-normal text-red-700">Deal-breaker</span>}
                </label>
                <div>
                  <input
                    id={`br-${k}`}
                    maxLength={200}
                    className={cx(FIELD, errors[k] && 'input-error')}
                    aria-invalid={!!errors[k] || undefined}
                    aria-describedby={errors[k] ? `br-${k}-err` : undefined}
                    value={r.text}
                    onChange={(e) => { onChange({ ...f, requirements: f.requirements.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) }); setErrors({}); }}
                  />
                  {errors[k] && <p id={`br-${k}-err`} role="alert" className="mt-1 text-[14px] text-red-600">{errors[k]}</p>}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="border-t border-ember-200 bg-canary-50 p-5 sm:sticky sm:bottom-0 sm:px-6 sm:py-4">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <button type="submit" disabled={busy} className="press inline-flex min-h-12 items-center justify-center gap-2 bg-canary-300 px-6 py-2 font-display text-[20px] font-bold text-ember-900 ring-2 ring-ember-900 hover:bg-ember-900 hover:text-canary-300 disabled:cursor-not-allowed">
            Looks right, ask the buyers {busy ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <ArrowRight className="h-5 w-5" aria-hidden />}
          </button>
          <Link to={`/deals/${deal.id}/edit`} className="py-2 text-[15px] font-semibold text-ember-700 underline decoration-ember-300 underline-offset-4 hover:decoration-ember-700">
            More options: pages, competitors, who checks what
          </Link>
        </div>
        <p className="mt-2 text-[14.5px] text-sand-700">First a quick read: {QUICK_RUNS} runs, about 20 seconds each.</p>
      </div>
    </form>
  );
}
