import { CheckCheck, Lock, Sparkles } from 'lucide-react';
import type { Phase } from '../../shared/types';
import { phaseLabel } from '../../shared/schedule';

export function PhasePill({ phase, tone = 'dark' }: { phase: Phase; tone?: 'dark' | 'light' }) {
  const Icon = phase === 'nominations' ? Sparkles : phase === 'final' ? CheckCheck : Lock;
  return (
    <span className={`phase-pill phase-pill--${phase} phase-pill--${tone}`}>
      <Icon size={14} aria-hidden="true" />
      {phaseLabel(phase)}
    </span>
  );
}
