import { Pencil } from 'lucide-react';
import { Link } from 'react-router-dom';
import { isStanding } from '../../../api/_lib/brief';
import { ROLE } from '../../data/committee';
import type { DraftDeal, DraftRequirement } from '../../store/deals';
import { ACTION_QUIET, LINK } from './actions';

/** Everything the buyers were told. They judge the page against this, so it explains their answers. */
export function TheDeal({ deal, asked }: { deal: DraftDeal; asked: DraftRequirement[] }) {
  const edit = `/deals/${deal.id}/edit`;
  const facts: [string, string, string][] = [
    ['Who buys', deal.buyer, ''],
    ['What they need', deal.need, ''],
    ['Budget', deal.budget, 'Not filled in. With a budget, the finance and economic buyers can judge your price.'],
    ['What they use today', deal.statusQuo, 'Not filled in. With it, the buyers can weigh your page against changing nothing.'],
  ];
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <section aria-labelledby="deal-facts" className="border border-ember-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="deal-facts" className="font-display text-[26px] font-extrabold leading-tight text-ember-900">The deal</h2>
          <Link to={edit} className={ACTION_QUIET}><Pencil className="h-4 w-4" aria-hidden /> Edit</Link>
        </div>
        <dl className="mt-4 space-y-4">
          {facts.map(([k, v, empty]) => (
            <div key={k}>
              <dt className="text-[14px] font-semibold text-sand-600">{k}</dt>
              <dd className="mt-0.5 text-[16px] leading-relaxed text-sand-900">{v || <span className="text-sand-700">{empty || 'Not filled in.'}</span>}</dd>
            </div>
          ))}
          <div>
            <dt className="text-[14px] font-semibold text-sand-600">Pages in this test</dt>
            {deal.vendors.filter((v) => v.name).map((v) => (
              <dd key={v.name} className="mt-0.5 text-[16px] text-sand-900"><b className="font-semibold">{v.name}</b> <span className="break-all text-sand-700">{v.url}</span></dd>
            ))}
          </div>
        </dl>
        <p className="mt-5 text-[14.5px] leading-relaxed text-sand-700">If you change the deal, the buyers have to be asked again. Change it back, and the earlier result returns.</p>
      </section>
      <section aria-labelledby="deal-needs" className="border border-ember-200 bg-white p-5 sm:p-6">
        <h2 id="deal-needs" className="font-display text-[26px] font-extrabold leading-tight text-ember-900">What each buyer needs</h2>
        <p className="mt-1 text-[15.5px] leading-relaxed text-sand-700">Each need belongs to one buyer. Only that buyer can block on it.</p>
        <ul className="mt-3 divide-y divide-ember-100">
          {asked.map((r) => (
            <li key={r.id} className="py-3.5">
              <p className="text-[14.5px] text-sand-600">
                <span className="font-semibold text-sand-900">{ROLE[r.owner] ?? r.owner}</span> · {isStanding(r.id) ? 'from a lost deal, asked in every test' : r.kind === 'deal_breaker' ? <span className="font-semibold text-red-600">deal-breaker</span> : 'must have'}
              </p>
              <p className="mt-0.5 text-[16px] leading-relaxed text-sand-900">{r.text}</p>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[15px]"><Link to={`/buyers?from=${deal.id}`} className={LINK}>See who the five buyers are</Link></p>
      </section>
    </div>
  );
}
