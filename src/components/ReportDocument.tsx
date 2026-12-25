import { AlertOctagon, AlertTriangle, CircleDot } from 'lucide-react';
import { useMemo } from 'react';
import { composeStatement } from '../logic/compose';
import { diffWords } from '../logic/diff';
import { formatDate } from '../logic/format';
import { generateObjections } from '../logic/objections';
import { rewritePositioning } from '../logic/rewrite';
import { COMPONENT_LABELS, scoreBand, scoreSnapshot } from '../logic/scoring';
import { kOfN } from '../logic/pageTest';
import { readStatementResult } from '../logic/statement';
import type { Persona, Report, Weights } from '../logic/types';
import { ROLE } from '../data/committee';
import { Answers } from './spar/Answers';
import { ScoreRing } from './spar/bits';
import { ComponentBars, ScoreRadar } from './spar/charts';
import { DiffView, PersonaCard, PreviewLegend, StatementPreview } from './spar/panels';
import { Badge } from './ui';

export function useReportData(report: Report, personas: Persona[], weights: Weights) {
  return useMemo(() => {
    const s = report.snapshot;
    const panel = s.personaIds.map((id) => personas.find((p) => p.id === id)).filter(Boolean) as Persona[];
    const list = panel.length ? panel : personas.filter((p) => p.enabled);
    const result = scoreSnapshot(s, weights);
    const objections = generateObjections(s.company, s.fields, s.mode, list, weights);
    const rewrite = rewritePositioning(s.company, s.fields);
    return { result, objections, panel: list, rewrite };
  }, [report, personas, weights]);
}

export function ReportDocument({ report, personas, weights }: { report: Report; personas: Persona[]; weights: Weights }) {
  const { result, objections, panel, rewrite } = useReportData(report, personas, weights);
  const s = report.snapshot;
  const counts = {
    dealbreaker: objections.filter((o) => o.severity === 'dealbreaker').length,
    serious: objections.filter((o) => o.severity === 'serious').length,
    minor: objections.filter((o) => o.severity === 'minor').length,
  };
  const ai = report.reads?.length ? readStatementResult(report.reads, report.reads[0]) : null;
  const weakest = (Object.keys(result.components) as (keyof typeof result.components)[]).sort((a, b) => result.components[a].score - result.components[b].score)[0];

  return (
    <article className="space-y-6">
      <header className="card overflow-hidden">
        <div className="border-b border-ember-200/80 bg-ember-900 px-6 py-6 text-sand-50 sm:px-8">
          <p className="text-[14px] font-semibold text-ember-200">Positioning report</p>
          <h1 className="mt-2 font-display text-[34px] font-extrabold leading-tight text-white">{report.title}</h1>
          <p className="mt-2 text-sm text-ember-200">
            {s.company} · {s.mode} readers · checked {formatDate(s.at)} · prepared by {report.createdBy}
          </p>
        </div>
        <div className="grid gap-6 px-6 py-6 sm:px-8 md:grid-cols-[auto_1fr]">
          <div className="flex items-center gap-5">
            <ScoreRing score={result.overall} size={128} />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Summary icon={<AlertOctagon className="h-4 w-4 text-red-600" />} label="Deal-breakers" value={counts.dealbreaker} />
            <Summary icon={<AlertTriangle className="h-4 w-4 text-amber-600" />} label="Serious" value={counts.serious} />
            <Summary icon={<CircleDot className="h-4 w-4 text-sand-500" />} label="Minor" value={counts.minor} />
            <p className="text-[13.5px] leading-relaxed text-sand-700 sm:col-span-3">
              <span className="font-semibold text-sand-900">Verdict: {scoreBand(result.overall).label}.</span> The weakest part is{' '}
              <span className="font-semibold">{COMPONENT_LABELS[weakest].toLowerCase()}</span> ({result.components[weakest].score}/100):{' '}
              {result.components[weakest].explanation.charAt(0).toLowerCase() + result.components[weakest].explanation.slice(1)}
            </p>
          </div>
        </div>
      </header>

      <section className="card p-6 sm:p-8">
        <p className="label mb-3">Positioning statement as tested</p>
        <StatementPreview company={s.company} fields={s.fields} />
        <div className="mt-4 border-t border-sand-200/80 pt-3">
          <PreviewLegend />
        </div>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <div className="card p-6">
          <p className="label">Shape of the positioning</p>
          <ScoreRadar result={result} />
        </div>
        <div className="card p-6">
          <p className="label mb-4">Score by part</p>
          <ComponentBars result={result} weights={weights} />
        </div>
      </section>

      {ai && (
        <section className="border border-ember-200 bg-white">
          <div className="border-b border-ember-200 px-5 py-5 sm:px-6">
            <h2 className="font-display text-[24px] font-bold text-ember-900">What the AI buyers said</h2>
            <p className="mt-1 max-w-[70ch] text-[15.5px] text-sand-800">
              {ai.buyers[0].stops.k ? `${ROLE[ai.buyers[0].id] ?? ai.buyers[0].id} stops reading in ${kOfN(ai.buyers[0].stops)}.` : 'No buyer stops reading.'} Five AI buyers read this statement {ai.reads.length === 1 ? 'once' : `${ai.reads.length} times`}.
            </p>
          </div>
          <Answers result={ai} />
        </section>
      )}

      <section>
        <h2 className="mb-3 font-display text-[24px] font-bold text-ember-900">What the quick check found</h2>
        <div className="space-y-4">
          {objections.map((o) => {
            const p = panel.find((x) => x.id === o.personaId);
            return p ? <PersonaCard key={o.personaId} persona={p} objection={o} /> : null;
          })}
        </div>
      </section>

      <section className="card p-6 sm:p-8">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="font-display text-[24px] font-bold text-ember-900">Suggested rewrite</h2>
          {rewrite.placeholders > 0 && <Badge tone="amber">{rewrite.placeholders} gaps to fill</Badge>}
        </div>
        <div className="rounded-[3px] bg-sand-50 p-4">
          <DiffView ops={diffWords(composeStatement(s.company, s.fields), rewrite.statement)} />
        </div>
        <ul className="mt-4 grid gap-x-6 gap-y-1.5 text-[13px] text-sand-600 md:grid-cols-2">
          {rewrite.changes.slice(0, 8).map((c, i) => (
            <li key={i}>
              <span className="font-semibold text-sand-800">{COMPONENT_LABELS[c.component]}:</span> {c.note}
            </li>
          ))}
        </ul>
      </section>
    </article>
  );
}

function Summary({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <div className="rounded-[3px] border border-sand-200 bg-white px-4 py-3">
      <p className="flex items-center gap-1.5 text-[12px] font-medium text-sand-500">
        {icon}
        {label}
      </p>
      <p className="display mt-1 text-2xl font-semibold">{value}</p>
    </div>
  );
}
