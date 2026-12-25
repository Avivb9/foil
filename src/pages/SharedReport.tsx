import { ArrowRight, Eye, FileDown } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { PageReportDocument } from '../components/PageReportDocument';
import { ReportDocument } from '../components/ReportDocument';
import { Button, EmptyState } from '../components/ui';
import { unpack, type Shared } from '../logic/shareLink';
import { useApp } from '../store/app';

/** A read-only report. It comes out of the link itself, or, for links from before that, out of this browser. */
export default function SharedReport() {
  const { slug } = useParams();
  const { hash } = useLocation();
  const code = /^#r=(.+)$/.exec(hash)?.[1];
  const [shared, setShared] = useState<Shared | null | 'opening'>('opening');
  useEffect(() => {
    let on = true;
    setShared('opening');
    if (code) void unpack(code).then((s) => on && setShared(s));
    else setShared(null);
    return () => { on = false; };
  }, [code]);
  const old = useApp((s) => s.reports.find((r) => r.slug === slug));
  const personas = useApp((s) => s.personas);
  const weights = useApp((s) => s.weights);
  const got = shared !== 'opening' && shared;
  useEffect(() => {
    if (got) document.title = `${got.report.title} | Foil`;
  }, [got]);

  return (
    <div className="min-h-screen bg-[#f8f9fb]">
      <header className="no-print sticky top-0 z-20 border-b border-sand-200/80 bg-[#f8f9fb]/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1040px] items-center justify-between gap-3 px-4 sm:px-8">
          <Logo />
          <div className="flex items-center gap-2">
            {(got || old) && <Button size="sm" icon={<FileDown className="h-3.5 w-3.5" />} onClick={() => window.print()}>Save PDF</Button>}
            <Link to="/" className="inline-flex h-9 items-center gap-1.5 rounded-[3px] bg-ember-700 px-3 text-[14px] font-semibold text-white hover:bg-ember-800">
              Test your own page <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>
      <main className="print-full mx-auto max-w-[1040px] px-4 pb-20 pt-8 sm:px-8">
        {got ? (
          <>
            <p className="no-print mb-4 text-[14.5px] text-sand-700">Someone sent you this report. It came inside the link: Foil keeps no copy of it and has not checked it.</p>
            {got.kind === 'page' ? <PageReportDocument report={got.report} /> : <ReportDocument report={got.report} personas={got.personas} weights={got.weights} />}
          </>
        ) : shared === 'opening' ? (
          <p role="status" className="py-16 text-[16px] text-sand-700">Opening the report…</p>
        ) : old ? (
          <ReportDocument report={old} personas={personas} weights={weights} />
        ) : (
          <div className="card">
            <EmptyState
              as="h1"
              icon={<Eye className="h-5 w-5" />}
              title="This link does not open a report"
              body="Part of the link is probably missing. Copy the whole link again, or ask the person who sent it for the PDF."
              action={<Link to="/" className="inline-flex h-11 items-center rounded-[3px] bg-ember-700 px-4 text-[15px] font-semibold text-white hover:bg-ember-800">Go to Foil</Link>}
            />
          </div>
        )}
        <p className="mt-10 text-center text-[13px] text-sand-600">Made with Foil</p>
      </main>
    </div>
  );
}
