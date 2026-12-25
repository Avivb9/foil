import { ArrowLeft, Copy, FileDown, FileSearch, Link2, Target, Trash2 } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { PageReportDocument } from '../components/PageReportDocument';
import { ReportDocument, useReportData } from '../components/ReportDocument';
import { ShareModal } from '../components/ShareModal';
import { Button, Modal } from '../components/ui';
import { reportToMarkdown } from '../logic/markdown';
import { pageReportToMarkdown, type PageReport } from '../logic/pageReport';
import type { Shared } from '../logic/shareLink';
import type { Report } from '../logic/types';
import { useApp } from '../store/app';
import { useDeals } from '../store/deals';
import { copyText, toast } from '../store/ui';
import NotFound from './NotFound';

export default function ReportView() {
  const { id } = useParams();
  const report = useApp((s) => s.reports.find((r) => r.id === id));
  const page = useApp((s) => s.pageReports.find((r) => r.id === id));
  if (page) return <PageView key={page.id} report={page} />;
  if (report) return <PositioningView key={report.id} report={report} />;
  return <NotFound title="Report not found" body="It may have been deleted. Reports you make from a page test or a positioning check appear under Reports." />;
}

function PageView({ report }: { report: PageReport }) {
  const exists = useDeals((s) => s.drafts.some((d) => d.id === report.dealId));
  const shared = useMemo<Shared>(() => ({ kind: 'page', report }), [report]);
  return (
    <Frame
      id={report.id}
      title={report.title}
      fallback={`${report.result.vendor} page test`}
      source={exists ? { to: `/deals/${report.dealId}`, label: 'Open the test', icon: <FileSearch className="h-3.5 w-3.5" /> } : null}
      stays="The page test it came from stays."
      shared={shared}
      markdown={() => pageReportToMarkdown(report)}
    >
      <PageReportDocument report={report} />
    </Frame>
  );
}

function PositioningView({ report }: { report: Report }) {
  const personas = useApp((s) => s.personas);
  const weights = useApp((s) => s.weights);
  const exists = useApp((s) => s.spars.some((x) => x.id === report.sparId));
  const data = useReportData(report, personas, weights);
  const shared = useMemo<Shared>(() => ({ kind: 'positioning', report, personas: data.panel, weights }), [report, data.panel, weights]);
  return (
    <Frame
      id={report.id}
      title={report.title}
      fallback={`${report.snapshot.company} positioning report`}
      source={exists ? { to: `/positioning/${report.sparId}`, label: 'Open the check', icon: <Target className="h-3.5 w-3.5" /> } : null}
      stays="The check it came from stays."
      shared={shared}
      markdown={() => reportToMarkdown(report, data.result, data.objections, data.panel, data.rewrite, weights)}
    >
      <ReportDocument report={report} personas={personas} weights={weights} />
    </Frame>
  );
}

function Frame({ id, title, fallback, source, stays, shared, markdown, children }: { id: string; title: string; fallback: string; source: { to: string; label: string; icon: ReactNode } | null; stays: string; shared: Shared; markdown: () => string; children: ReactNode }) {
  const deleteReport = useApp((s) => s.deleteReport);
  const renameReport = useApp((s) => s.renameReport);
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const shareOpen = params.has('share');
  const setShareOpen = (on: boolean) => setParams(on ? { share: '1' } : {}, { replace: true });
  const [deleteOpen, setDeleteOpen] = useState(false);

  const copyMarkdown = async () => {
    const ok = await copyText(markdown());
    toast(ok ? { tone: 'success', title: 'Copied as markdown', body: 'Paste it into a doc or a chat.' } : { tone: 'error', title: 'Couldn’t copy. Try the PDF instead.' });
  };
  const downloadPdf = () => {
    toast({ tone: 'info', title: 'Choose “Save as PDF”', body: 'Your browser’s print window opens now.' });
    window.setTimeout(() => window.print(), 700);
  };

  return (
    <div className="print-full mx-auto max-w-[1040px] px-4 pb-24 pt-6 sm:px-8">
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link to="/reports" className="flex min-h-11 items-center gap-1.5 text-[14px] font-medium text-sand-600 hover:text-sand-900">
          <ArrowLeft className="h-4 w-4" /> All reports
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {source && <Button size="sm" variant="ghost" icon={source.icon} onClick={() => nav(source.to)}>{source.label}</Button>}
          <Button size="sm" icon={<Copy className="h-3.5 w-3.5" />} onClick={() => void copyMarkdown()}>Copy as markdown</Button>
          <Button size="sm" icon={<FileDown className="h-3.5 w-3.5" />} onClick={downloadPdf}>Download PDF</Button>
          <Button size="sm" variant="primary" icon={<Link2 className="h-3.5 w-3.5" />} onClick={() => setShareOpen(true)}>Share</Button>
          <Button size="sm" variant="ghost" className="text-red-600 hover:bg-red-50" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => setDeleteOpen(true)} aria-label="Delete report" />
        </div>
      </div>

      <div className="no-print mb-4">
        <label htmlFor="report-title" className="text-[14px] font-semibold text-sand-700">Report title</label>
        <input id="report-title" value={title} maxLength={160} onChange={(e) => renameReport(id, e.target.value)} onBlur={(e) => !e.target.value.trim() && renameReport(id, fallback)} className="input mt-1" />
      </div>

      {children}
      <p className="print-only mt-6 text-center text-xs text-sand-500">Made with Foil</p>

      <ShareModal open={shareOpen} onClose={() => setShareOpen(false)} shared={shared} onPdf={downloadPdf} onMarkdown={() => void copyMarkdown()} />
      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete this report?"
        description={`This removes the report for good. ${stays} Links you already sent keep working.`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>Cancel</Button>
            <Button variant="danger" data-autofocus onClick={() => { deleteReport(id); toast({ title: 'Report deleted' }); nav('/reports'); }}>Delete report</Button>
          </>
        }
      />
    </div>
  );
}
