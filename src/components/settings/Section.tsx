import type { ReactNode } from 'react';

export function Section({ title, description, children, footer }: { title: string; description?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <section className="card">
      <div className="px-6 pb-5 pt-5">
        <h2 className="text-[17px] font-bold text-sand-900">{title}</h2>
        {description && <p className="mt-0.5 text-[13px] text-sand-500">{description}</p>}
        <div className="mt-5">{children}</div>
      </div>
      {footer && <div className="flex items-center justify-end gap-2 rounded-b-xl border-t border-sand-200/80 bg-sand-50/60 px-6 py-3">{footer}</div>}
    </section>
  );
}
