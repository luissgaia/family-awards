import { Check, CheckCheck, Sparkles, Trophy } from 'lucide-react';
import type { Phase } from '../../shared/types';
import { SCHEDULE_LABELS } from '../lib/format';

type StepState = 'done' | 'active' | 'waiting';

export function PhaseTimeline({ phase, tone = 'light' }: { phase: Phase; tone?: 'light' | 'dark' }) {
  const steps: Array<{ title: string; caption: string; state: StepState; icon: typeof Sparkles }> = [
    {
      title: 'Postulaciones',
      caption: `Hasta el ${SCHEDULE_LABELS.nominationsCloseDate}`,
      state: phase === 'nominations' ? 'active' : 'done',
      icon: Sparkles,
    },
    {
      title: 'Votación final',
      caption: `${SCHEDULE_LABELS.finalRange}`,
      state: phase === 'final' ? 'active' : phase === 'closed' ? 'done' : 'waiting',
      icon: CheckCheck,
    },
    {
      title: 'Resultados',
      caption: 'En la celebración familiar',
      state: phase === 'closed' ? 'active' : 'waiting',
      icon: Trophy,
    },
  ];

  return (
    <ol className={`phase-timeline phase-timeline--${tone}`} aria-label="Etapas de la votación">
      {steps.map((step) => {
        const Icon = step.icon;
        return (
          <li key={step.title} className={`phase-step phase-step--${step.state}`}>
            <span className="phase-step__dot" aria-hidden="true">
              {step.state === 'done' ? <Check size={15} /> : <Icon size={15} />}
            </span>
            <span className="phase-step__text">
              <strong>{step.title}</strong>
              <small>{step.caption}</small>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
