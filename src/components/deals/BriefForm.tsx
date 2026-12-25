import { Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { ROLE } from '../../data/committee';
import { MAX_NEEDS, MAX_VENDORS, NEED_OWNERS, blankNeed, checkBrief, type BriefFields } from '../../logic/brief';
import type { DraftRequirement } from '../../store/deals';
import { Button, cx } from '../ui';

const CONTEXT = [
  ['buyer', 'Who is buying', 'A 120-person software company in Europe'],
  ['need', 'What they want to do', 'Let product managers answer questions without SQL'],
  ['budget', 'Budget', '$30k to $60k a year'],
  ['statusQuo', 'What they use today', 'Dashboards kept by one analyst'],
] as const;

const REMOVE = 'press inline-flex h-11 items-center justify-center gap-2 justify-self-start rounded-[3px] pr-3 text-[15px] font-semibold text-sand-700 hover:bg-red-50 hover:text-red-600 sm:mt-[27px] sm:w-10 sm:pr-0';
const SMALL = 'block text-[14px] font-semibold text-sand-900';

function FieldError({ id, children }: { id: string; children?: string }) {
  if (!children) return null;
  return (
    <p id={id} className="mt-1 text-[14px] text-red-600">
      {children}
    </p>
  );
}

function Card({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-[3px] border border-ember-200 bg-white p-5 shadow-card sm:p-6">
      <h2 className="text-[19px] font-bold text-sand-900">{title}</h2>
      {note && <p className="mt-1 max-w-[65ch] text-[15px] text-sand-700">{note}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}

/** One form for a new page test and for editing its brief. */
export function BriefForm({ initial, submitLabel, onSave, onCancel }: { initial: BriefFields; submitLabel: string; onSave: (f: BriefFields) => void; onCancel: () => void }) {
  const [form, setForm] = useState<BriefFields>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = <K extends keyof BriefFields>(k: K, v: BriefFields[K]) => setForm((f) => ({ ...f, [k]: v }));
  const clear = (k: string) => setErrors(({ [k]: _gone, ...rest }) => rest);
  const setVendor = (i: number, patch: Partial<BriefFields['vendors'][number]>) => set('vendors', form.vendors.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const setNeed = (i: number, patch: Partial<DraftRequirement>) => set('requirements', form.requirements.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const field = (k: string) => ({ id: `bf-${k}`, 'aria-invalid': !!errors[k] || undefined, 'aria-describedby': errors[k] ? `bf-${k}-err` : undefined });
  const later = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.focus());

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const r = checkBrief(form);
    setErrors(r.errors);
    const first = Object.keys(r.errors)[0];
    if (first) {
      later(`bf-${first}`);
      return;
    }
    onSave(r.clean);
  };

  return (
    <form onSubmit={submit} noValidate className="mt-6 space-y-5">
      <Card title="Pages" note="Your page comes first. Add the competitors this buyer would compare you with, if you like. Pricing and product pages work best.">
        <div className="space-y-5">
          {form.vendors.map((v, i) => {
            const n = `v${i}-name`;
            const u = `v${i}-url`;
            const who = i === 0 ? 'Your' : `Competitor ${i}`;
            return (
              <div key={i} role="group" aria-label={i === 0 ? 'Your page' : `Competitor ${i}`} className="grid items-start gap-3 sm:grid-cols-[200px_minmax(0,1fr)_40px]">
                <div>
                  <label htmlFor={`bf-${n}`} className={SMALL}>{who} {i === 0 ? 'product' : 'name'}</label>
                  <input {...field(n)} className={cx('input mt-1.5 h-11 text-[16px]', errors[n] && 'input-error')} value={v.name} onChange={(e) => { setVendor(i, { name: e.target.value }); clear(n); }} />
                  <FieldError id={`bf-${n}-err`}>{errors[n]}</FieldError>
                </div>
                <div>
                  <label htmlFor={`bf-${u}`} className={SMALL}>{who} page address</label>
                  <input {...field(u)} inputMode="url" autoCapitalize="none" spellCheck={false} className={cx('input mt-1.5 h-11 text-[16px]', errors[u] && 'input-error')} placeholder={i === 0 ? 'acme.com/pricing' : 'competitor.com/pricing'} value={v.url} onChange={(e) => { setVendor(i, { url: e.target.value }); clear(u); }} />
                  <FieldError id={`bf-${u}-err`}>{errors[u]}</FieldError>
                </div>
                {i > 0 && (
                  <button
                    type="button"
                    aria-label={`Remove ${v.name || `competitor ${i}`}`}
                    onClick={() => { set('vendors', form.vendors.filter((_, j) => j !== i)); setErrors({}); later('bf-add-vendor'); }}
                    className={REMOVE}
                  >
                    <Trash2 className="h-4 w-4" /> <span className="sm:hidden">Remove</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-[14px] text-sand-600">To test more than one page for a vendor, separate up to three addresses with commas.</p>
        {form.vendors.length < MAX_VENDORS && (
          <Button id="bf-add-vendor" type="button" className="mt-4" icon={<Plus className="h-4 w-4" />} onClick={() => { set('vendors', [...form.vendors, { name: '', url: '' }]); later(`bf-v${form.vendors.length}-name`); }}>
            Add a competitor
          </Button>
        )}
      </Card>

      <Card title="The deal" note="The AI buyers know only what you write here. A deal you won or lost recently is a good one to describe.">
        <div>
          <label htmlFor="bf-name" className={SMALL}>Name of this test</label>
          <input {...field('name')} className={cx('input mt-1.5 h-11 text-[16px]', errors.name && 'input-error')} value={form.name} onChange={(e) => { set('name', e.target.value); clear('name'); }} />
          <FieldError id="bf-name-err">{errors.name}</FieldError>
        </div>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          {CONTEXT.map(([k, l, ph]) => (
            <div key={k}>
              <label htmlFor={`bf-${k}`} className={SMALL}>{l} <span className="font-normal text-sand-600">(optional)</span></label>
              <input id={`bf-${k}`} maxLength={300} className="input mt-1.5 h-11 text-[16px]" value={form[k]} onChange={(e) => set(k, e.target.value)} placeholder={ph} />
            </div>
          ))}
        </div>
      </Card>

      <Card title="What each buyer needs" note="Write each need the way the buyer would say it, and pick who checks it. That buyer blocks the deal when your page does not prove it.">
        <div className="space-y-5">
          {form.requirements.map((r, i) => {
            const k = `need-${r.id}`;
            return (
              <div key={r.id} role="group" aria-label={`Need ${i + 1}`} className="grid items-start gap-3 sm:grid-cols-[minmax(0,1fr)_180px_150px_40px]">
                <div>
                  <label htmlFor={`bf-${k}`} className={SMALL}>Need {i + 1}</label>
                  <input {...field(k)} maxLength={200} className={cx('input mt-1.5 h-11 text-[16px]', errors[k] && 'input-error')} placeholder={i === 0 ? 'Our data must stay in the EU' : i === 1 ? 'Our team can use it without training' : ''} value={r.text} onChange={(e) => { setNeed(i, { text: e.target.value }); clear(k); }} />
                  <FieldError id={`bf-${k}-err`}>{errors[k]}</FieldError>
                </div>
                <div>
                  <label htmlFor={`bf-${k}-owner`} className={SMALL}>Who checks it</label>
                  <select id={`bf-${k}-owner`} className="input mt-1.5 h-11 text-[16px]" value={r.owner} onChange={(e) => setNeed(i, { owner: e.target.value })}>
                    {NEED_OWNERS.map((o) => (
                      <option key={o} value={o}>{ROLE[o]}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor={`bf-${k}-kind`} className={SMALL}>How strict</label>
                  <select id={`bf-${k}-kind`} className="input mt-1.5 h-11 text-[16px]" value={r.kind} onChange={(e) => setNeed(i, { kind: e.target.value as DraftRequirement['kind'] })}>
                    <option value="must_have">Must have</option>
                    <option value="deal_breaker">Deal-breaker</option>
                  </select>
                </div>
                {form.requirements.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Remove need ${i + 1}`}
                    onClick={() => { set('requirements', form.requirements.filter((_, j) => j !== i)); setErrors({}); later('bf-add-need'); }}
                    className={REMOVE}
                  >
                    <Trash2 className="h-4 w-4" /> <span className="sm:hidden">Remove</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
        {form.requirements.length < MAX_NEEDS && (
          <Button id="bf-add-need" type="button" className="mt-4" icon={<Plus className="h-4 w-4" />} onClick={() => { const next = blankNeed(form.requirements); set('requirements', [...form.requirements, next]); later(`bf-need-${next.id}`); }}>
            Add a need
          </Button>
        )}
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="press inline-flex h-12 items-center justify-center bg-canary-300 px-6 font-display text-[20px] font-bold text-ember-900 ring-2 ring-ember-900 hover:bg-ember-900 hover:text-canary-300">
          {submitLabel}
        </button>
        <Button variant="ghost" type="button" onClick={onCancel}>Cancel</Button>
        {Object.keys(errors).length > 0 && (
          <p role="alert" className="text-[15px] font-semibold text-red-600">
            {Object.keys(errors).length === 1 ? 'One field needs your attention.' : `${Object.keys(errors).length} fields need your attention.`}
          </p>
        )}
      </div>
    </form>
  );
}
