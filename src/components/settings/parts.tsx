/* eslint-disable react-refresh/only-export-components */
import type { ReactNode } from 'react';
import { DASH_FRAME } from '@/components/dashboard/DashCard';

/** Pieces shared by the cards of Réglages › Général. */
export const card = `${DASH_FRAME} p-6`;
export const row = 'flex items-center justify-between gap-4 border-b border-line py-3 text-[14px] text-ink';
export function Switch({ label, on, disabled, onChange }: { label: string; on: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)} className={`relative h-[22px] w-[38px] shrink-0 rounded-full transition disabled:opacity-40 ${on ? 'bg-brand' : 'bg-line-strong'}`}>
      <span className={`absolute top-[3px] h-4 w-4 rounded-full bg-white transition-all ${on ? 'right-[3px]' : 'left-[3px]'}`} />
    </button>
  );
}
export const Head = ({ title, right }: { title: string; right: ReactNode }) => <div className="flex items-center justify-between gap-3 pb-1"><h2 className="text-[15px] font-semibold text-ink">{title}</h2>{right}</div>;
