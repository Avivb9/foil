import { FileSearch, FileText, Link2, MoreHorizontal, Search, Target, Trash2 } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ScorePill } from '../components/spar/bits';
import { Avatar, Badge, Button, EmptyState, IconButton, Menu, Modal } from '../components/ui';
import { formatDateTime, relativeTime } from '../logic/format';
import { generateObjections } from '../logic/objections';
import { headline } from '../logic/pageReport';
import { isEarly } from '../logic/pageTest';
import { scoreSnapshot } from '../logic/scoring';
import type { Persona } from '../logic/types';
import { useApp } from '../store/app';
import { toast } from '../store/ui';

interface Item {
  id: string;
  kind: 'page' | 'positioning';
  title: string;
  about: string;
  createdAt: string;
  createdBy: string;
  body: ReactNode;
}

/** Every saved result, from page tests and positioning checks, newest first. */
export default function Reports() {
  const reports = useApp((s) => s.reports);
  const pageReports = useApp((s) => s.pageReports);
  const personas = useApp((s) => s.personas);
  const weights = useApp((s) => s.weights);
  const deleteReport = useApp((s) => s.deleteReport);
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [toDelete, setToDelete] = useState<string | null>(null);

  const items = useMemo<Item[]>(() => {
    const pages = pageReports.map((r): Item => ({
      id: r.id,
      kind: 'page',
      title: r.title,
      about: `Page test of ${r.result.vendor}`,
      createdAt: r.createdAt,
      createdBy: r.createdBy,
      body: (
        <>
          <p className="text-[15.5px] leading-snug text-sand-900">{headline(r.result)}</p>
          {isEarly(r.result.n) && <Badge tone="amber" className="mt-2">Early read</Badge>}
        </>
      ),
    }));
    const checks = reports.map((r): Item => {
      const panel = r.snapshot.personaIds.map((id) => personas.find((p) => p.id === id)).filter(Boolean) as Persona[];
      const deal = generateObjections(r.snapshot.company, r.snapshot.fields, r.snapshot.mode, panel, weights).filter((o) => o.severity === 'dealbreaker').length;
      return {
        id: r.id,
        kind: 'positioning',
        title: r.title,
        about: `Positioning check of ${r.snapshot.company}`,
        createdAt: r.createdAt,
        createdBy: r.createdBy,
        body: (
          <div className="flex items-center justify-between">
            <ScorePill score={scoreSnapshot(r.snapshot, weights).overall} />
            {deal > 0 ? <Badge tone="red">{deal} deal-breaker{deal > 1 ? 's' : ''}</Badge> : <Badge tone="green">No deal-breakers</Badge>}
          </div>
        ),
      };
    });
    return [...pages, ...checks].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [reports, pageReports, personas, weights]);
  const rows = items.filter((r) => `${r.title} ${r.about} ${r.createdBy}`.toLowerCase().includes(q.trim().toLowerCase()));

  return (
    <div className="mx-auto max-w-[1240px] px-4 pb-20 pt-8 sm:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[36px] font-extrabold leading-tight text-ember-900">Reports</h1>
          <p className="mt-1 max-w-[62ch] text-[15px] text-sand-600">A report keeps a result as it was that day. Send it as a link that opens without an account, or as a PDF.</p>
        </div>
        {items.length > 0 && (
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-sand-600" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search reports" className="input pl-9" aria-label="Search reports" />
          </div>
        )}
      </div>

      <ul className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((r) => (
          <li key={r.id} className="card group relative flex flex-col p-5 transition hover:border-sand-300 hover:shadow-lift">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[3px] bg-ember-50 text-ember-600 ring-1 ring-ember-200">
                {r.kind === 'page' ? <FileSearch className="h-5 w-5" aria-hidden /> : <Target className="h-5 w-5" aria-hidden />}
              </span>
              <div className="min-w-0 flex-1">
                <h2>
                  <Link to={`/reports/${r.id}`} className="line-clamp-2 break-words font-semibold leading-snug text-sand-900 after:absolute after:inset-0 group-hover:text-ember-700">{r.title}</Link>
                </h2>
                <p className="mt-0.5 text-[13.5px] text-sand-600">{r.about}</p>
              </div>
              <div className="relative z-10">
                <Menu
                  align="right"
                  width="w-48"
                  trigger={({ toggle }) => (
                    <IconButton label={`Actions for ${r.title}`} onClick={toggle} className="h-9 w-9">
                      <MoreHorizontal className="h-4 w-4" />
                    </IconButton>
                  )}
                  items={[
                    { label: 'Open report', icon: <FileText className="h-4 w-4" />, onSelect: () => nav(`/reports/${r.id}`) },
                    { label: 'Share', icon: <Link2 className="h-4 w-4" />, onSelect: () => nav(`/reports/${r.id}?share=1`) },
                    { divider: true, label: '' },
                    { label: 'Delete', icon: <Trash2 className="h-4 w-4" />, danger: true, onSelect: () => setToDelete(r.id) },
                  ]}
                />
              </div>
            </div>
            <div className="mb-4 mt-4 flex-1">{r.body}</div>
            <div className="flex items-center gap-2 border-t border-sand-200/80 pt-3 text-[13px] text-sand-600">
              <Avatar name={r.createdBy} size={20} />
              <span className="min-w-0 flex-1 truncate">{r.createdBy}</span>
              <span title={formatDateTime(r.createdAt)}>{relativeTime(r.createdAt)}</span>
            </div>
          </li>
        ))}
      </ul>
      {rows.length === 0 && (
        <div className="card mt-2">
          <EmptyState
            icon={<FileText className="h-5 w-5" />}
            title={q ? `No reports match “${q}”` : 'No reports yet'}
            body={q ? 'Try the company name instead.' : 'Open a page test and choose Share. Foil saves the result here, and gives you a link to send. Positioning checks can be saved the same way.'}
            action={q ? <Button onClick={() => setQ('')}>Clear search</Button> : <Button variant="primary" onClick={() => nav('/deals')}>Go to page tests</Button>}
          />
        </div>
      )}

      <Modal
        open={!!toDelete}
        onClose={() => setToDelete(null)}
        title="Delete this report?"
        description="This removes the report for good. The test it came from stays, and links you already sent keep working."
        footer={
          <>
            <Button variant="ghost" onClick={() => setToDelete(null)}>Cancel</Button>
            <Button
              variant="danger"
              data-autofocus
              onClick={() => {
                if (toDelete) deleteReport(toDelete);
                setToDelete(null);
                toast({ title: 'Report deleted' });
              }}
            >
              Delete report
            </Button>
          </>
        }
      />
    </div>
  );
}
