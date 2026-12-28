import { useEffect, useState } from 'react';
import { Heart, Sparkles } from 'lucide-react';
import type { Phase, VoterQuestionView } from '../../shared/types';
import { QuestionCard } from './QuestionCard';

interface SurpriseMessageStageProps {
  question: VoterQuestionView;
  phase: Phase;
  onNominate: (questionId: string, text: string) => Promise<void>;
  onVote: (questionId: string, optionId: string, kind: 'person' | 'choice' | 'final') => Promise<void>;
}

type Stage = 'falling' | 'transforming' | 'ready';

const FALL_MS = 1600;
const TRANSFORM_MS = 900;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Última pregunta (sorpresa): una carta cae desde el cielo, se transforma en
 * la pantalla de captura y entonces aparece el formulario del mensaje.
 */
export function SurpriseMessageStage({
  question,
  phase,
  onNominate,
  onVote,
}: SurpriseMessageStageProps) {
  const [stage, setStage] = useState<Stage>(() => (prefersReducedMotion() ? 'ready' : 'falling'));

  useEffect(() => {
    if (stage === 'ready') return undefined;
    if (prefersReducedMotion()) {
      setStage('ready');
      return undefined;
    }
    const toTransforming = window.setTimeout(() => setStage('transforming'), FALL_MS);
    const toReady = window.setTimeout(
      () => setStage('ready'),
      FALL_MS + TRANSFORM_MS,
    );
    return () => {
      window.clearTimeout(toTransforming);
      window.clearTimeout(toReady);
    };
    // Solo debe correr una vez al montar la etapa; el componente se remonta por key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (stage === 'ready') {
    return (
      <div className="surprise-reveal">
        <QuestionCard
          index={0}
          question={question}
          phase={phase}
          onNominate={onNominate}
          onVote={onVote}
        />
      </div>
    );
  }

  return (
    <div className={`surprise-stage surprise-stage--${stage}`} role="status" aria-live="polite">
      <div className="surprise-stage__glow" aria-hidden="true" />
      <div className="surprise-stage__stars" aria-hidden="true">
        <Sparkles size={14} />
        <Sparkles size={9} />
        <Sparkles size={12} />
      </div>
      <div className="surprise-paper" aria-hidden="true">
        <span className="surprise-paper__eyebrow">Family Awards 2026</span>
        <span className="surprise-paper__icon">
          <Heart size={22} />
        </span>
        <strong className="surprise-paper__title">Una última sorpresa</strong>
        <span className="surprise-paper__line" />
        <span className="surprise-paper__line surprise-paper__line--short" />
        <span className="surprise-paper__seal">
          <Sparkles size={12} />
        </span>
      </div>
      <p className="surprise-stage__caption">
        {stage === 'falling'
          ? 'Una carta cae desde el cielo…'
          : 'La carta se transforma en tu última pregunta…'}
      </p>
    </div>
  );
}
