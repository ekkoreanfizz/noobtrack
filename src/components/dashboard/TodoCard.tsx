import { useState } from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import type { TabId } from '@/components/Sidebar';
import type { Todo } from '@/todos';
import { DashCard, DashTitle } from '@/components/dashboard/DashCard';

/** « À faire »: the two first points, the others behind « Tout voir ». */
export default function TodoCard({ todos, go }: { todos: Todo[]; go: (t: TabId) => void }) {
  const [all, setAll] = useState(false);
  const shown = all ? todos : todos.slice(0, 2);
  return (
    <DashCard label="À faire">
      <DashTitle
        title={<>À faire {todos.length > 0 && <span className="num rounded-full bg-bg-hover px-2 py-px text-xs font-semibold text-ink-muted">{todos.length}</span>}</>}
        right={todos.length > 2 && <button type="button" onClick={() => setAll((v) => !v)} aria-expanded={all} className="text-[13px] font-semibold text-brand hover:underline">{all ? 'Réduire' : 'Tout voir ›'}</button>} />
      {todos.length === 0 && <p className="mt-3 text-sm text-ink-muted">Tout est à jour, rien d’urgent.</p>}
      <div className="mt-1">
        {shown.map((t, i) => (
          <div key={t.id} className={`grid grid-cols-[30px_minmax(0,1fr)_auto] items-center gap-3 py-2.5 ${i ? 'border-t-[1.5px] border-line-soft' : ''}`}>
            <span aria-hidden="true" className={`grid h-[30px] w-[30px] place-items-center rounded-lg ${t.kind === 'warn' ? 'bg-warn-bg text-accent-amber' : 'bg-bg-hover text-brand'}`}>
              {t.kind === 'warn' ? <AlertTriangle size={14} /> : <Info size={14} />}
            </span>
            <div className="min-w-0"><div className="text-sm font-semibold text-ink">{t.title}</div><div className="text-[13px] text-ink-muted">{t.detail}</div></div>
            <button type="button" onClick={() => go(t.go)} className="whitespace-nowrap rounded-full bg-bg-hover px-3 py-1 text-[12.5px] font-semibold text-brand hover:bg-line">{t.cta}</button>
          </div>
        ))}
      </div>
    </DashCard>
  );
}
