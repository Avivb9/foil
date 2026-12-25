import { ROLE } from '../data/committee';
import { formatDate } from '../logic/format';
import type { PageReport } from '../logic/pageReport';
import { CALL, isEarly, kOfN, likelyRange, share } from '../logic/pageTest';
import { CallTag } from './result/BeforeAfter';
import { PageResult } from './result/PageResult';

/** A page test result to read, print or send. Page addresses are text on purpose: a shared report can come from anyone. */
export function PageReportDocument({ report }: { report: PageReport }) {
  const r = report.result;
  const top = r.buyers[0]?.blocked.k ? r.buyers[0] : null;
  return (
    <article className="space-y-6">
      <header className="bg-ember-900 px-6 py-6 text-white sm:px-8">
        <p className="text-[14px] font-semibold text-ember-200">Page test report</p>
        <h1 className="mt-2 break-words font-display text-[34px] font-extrabold leading-tight">{report.title}</h1>
        <p className="mt-2 text-[14.5px] text-ember-200">
          {r.n} {r.n === 1 ? 'run' : 'runs'} · pages read {formatDate(r.readAt)} · prepared by {report.createdBy || 'a Foil user'}
        </p>
      </header>

      <PageResult
        vendor={r.vendor}
        n={r.n}
        vendors={r.vendors}
        none={r.none}
        noneWhy={r.noneWhy}
        buyers={r.buyers}
        kinds={r.kinds}
        early={isEarly(r.n)}
        versus={r.versus}
        versions={r.versions}
        how={
          <ul className="list-disc space-y-2 pl-5">
            <li>In each run, five AI buyers read the saved pages on their own. Code works out the final decision from their answers. The AI does not decide it.</li>
            {top && <li>{ROLE[top.id] ?? top.id} blocked in {kOfN(top.blocked)} runs, which is {share(top.blocked)}%. With this many runs, the true share is likely between {likelyRange(top.blocked).lo}% and {likelyRange(top.blocked).hi}%.</li>}
            {r.checked > 0 && <li>Foil looked up {r.checked} quotes on the saved pages and found {r.verified}. A “yes” without a real quote counts as unclear.</li>}
            {r.filler && <li>A check of the buyers: a paragraph that names the need and answers nothing. Blocked in {kOfN(r.filler.before)} before it and {kOfN(r.filler.after)} with it. {CALL[r.filler.call]}.</li>}
            {r.models.length > 0 && <li>AI model: {r.models.join(', ')}.</li>}
          </ul>
        }
      />

      {r.edit && (
        <section className="border border-ember-200 bg-white p-6">
          <h2 className="font-display text-[24px] font-bold text-ember-900">A paragraph tested before publishing</h2>
          <p className="mt-2 max-w-[70ch] text-[16px] leading-relaxed text-sand-900">
            {ROLE[r.edit.owner] ?? r.edit.owner}, on “{r.edit.need}”: blocked in {kOfN(r.edit.before)} on the published page, and in {kOfN(r.edit.after)} with the new paragraph. <CallTag call={r.edit.call} className="text-[14.5px]" />
          </p>
          <blockquote className="mt-4 max-w-[70ch] border-l-4 border-canary-400 bg-canary-50 px-4 py-3 text-[16px] leading-relaxed text-sand-900 [overflow-wrap:anywhere]">{r.edit.text}</blockquote>
          <p className="mt-2 text-[14.5px] text-sand-600">{r.edit.how === 'replace' ? 'It replaced this paragraph' : 'It went under this paragraph'}: {r.edit.at}</p>
        </section>
      )}

      <section className="grid gap-x-10 gap-y-6 border border-ember-200 bg-white p-6 md:grid-cols-2">
        <div>
          <h2 className="font-display text-[24px] font-bold text-ember-900">The deal</h2>
          <dl className="mt-3 space-y-3 text-[15.5px] leading-relaxed">
            {([['Who buys', r.brief.buyer], ['What they need', r.brief.need], ['Budget', r.brief.budget], ['What they use today', r.brief.statusQuo]] as const).filter(([, v]) => v).map(([k, v]) => (
              <div key={k}>
                <dt className="text-[14px] font-semibold text-sand-600">{k}</dt>
                <dd className="text-sand-900">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div>
          <h2 className="font-display text-[24px] font-bold text-ember-900">Pages the buyers read</h2>
          <ul className="mt-3 space-y-2 text-[15.5px]">
            {r.pages.map((p) => (
              <li key={`${p.vendor}-${p.url}`}><b className="font-semibold text-sand-900">{p.vendor}</b> <span className="break-all text-sand-700">{p.url}</span></li>
            ))}
          </ul>
        </div>
      </section>
      <p className="max-w-[75ch] text-[14.5px] leading-relaxed text-sand-700">The buyers are AI. They show where a page leaves a buyer without an answer. They do not predict what a real buyer will do.</p>
    </article>
  );
}
