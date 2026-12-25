import { Check, Copy, ExternalLink, FileDown } from 'lucide-react';
import { useEffect, useState } from 'react';
import { LONG_LINK, pack, type Shared } from '../logic/shareLink';
import { copyText, toast } from '../store/ui';
import { Button, Modal } from './ui';

/** A link that opens for anyone, plus the two ways that need no link. */
export function ShareModal({ open, onClose, shared, onPdf, onMarkdown }: { open: boolean; onClose: () => void; shared: Shared; onPdf: () => void; onMarkdown: () => void }) {
  const [url, setUrl] = useState('');
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!open) return;
    let on = true;
    void pack(shared).then((code) => on && setUrl(`${window.location.origin}/share#r=${code}`));
    return () => { on = false; };
  }, [open, shared]);
  const copy = async () => {
    if (!(await copyText(url))) return toast({ tone: 'error', title: 'Couldn’t copy. Select the link and copy it yourself.' });
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2500);
  };
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Share this report"
      description="Anyone with this link can read the report. They do not need an account."
      footer={
        <>
          <Button variant="ghost" icon={<Copy className="h-4 w-4" />} onClick={onMarkdown}>Copy as markdown</Button>
          <Button icon={<FileDown className="h-4 w-4" />} onClick={() => { onClose(); onPdf(); }}>Download PDF</Button>
          <Button variant="primary" data-autofocus disabled={!url} icon={copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} onClick={() => void copy()}>{copied ? 'Link copied' : 'Copy link'}</Button>
        </>
      }
    >
      <div className="space-y-3 pb-2">
        <div className="flex items-center gap-2">
          <input readOnly value={url} onFocus={(e) => e.target.select()} className="input min-w-0 flex-1 text-[14px]" aria-label="Link to this report" />
          <a href={url || undefined} target="_blank" rel="noreferrer" className="inline-flex min-h-11 shrink-0 items-center gap-1.5 px-2 text-[14.5px] font-semibold text-ember-700 underline decoration-ember-300 underline-offset-4">
            Open <ExternalLink className="h-4 w-4" aria-hidden />
          </a>
        </div>
        <p role="status" className="sr-only">{copied ? 'Link copied' : ''}</p>
        <p className="text-[14.5px] leading-relaxed text-sand-700">
          The link is long because the whole report travels inside it. Foil keeps no copy of it, so you cannot take it back once you send it. Later changes here do not reach the people who have it.
        </p>
        {url.length > LONG_LINK && <p className="border-l-4 border-canary-400 bg-canary-50 px-3 py-2 text-[14.5px] text-sand-900">Some mail and chat apps cut a link this long. If it does not open for them, send the PDF.</p>}
      </div>
    </Modal>
  );
}
