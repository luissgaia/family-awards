import type { CSSProperties } from 'react';
import { Star } from 'lucide-react';

const EXPLOSION_STARS = [
  { x: '-150px', y: '-110px', size: 27, color: '#ffd44d', rotate: -35, delay: '0ms' },
  { x: '138px', y: '-128px', size: 23, color: '#3ec6ff', rotate: 28, delay: '40ms' },
  { x: '-176px', y: '22px', size: 19, color: '#ff5d8f', rotate: -70, delay: '90ms' },
  { x: '170px', y: '14px', size: 28, color: '#3ddc97', rotate: 48, delay: '20ms' },
  { x: '-112px', y: '136px', size: 22, color: '#ff9a4a', rotate: -18, delay: '110ms' },
  { x: '118px', y: '146px', size: 20, color: '#9b7bff', rotate: 62, delay: '75ms' },
  { x: '-16px', y: '-168px', size: 18, color: '#ff5d8f', rotate: 15, delay: '130ms' },
  { x: '26px', y: '176px', size: 24, color: '#ffd44d', rotate: -42, delay: '55ms' },
] as const;

interface QuestionTransitionProps {
  nextCategory?: string;
  nextNumber?: number;
  totalQuestions?: number;
  /** Texto personalizado para el avance (p. ej. «Postulación 1 de 3»). */
  stepLabel?: string;
}

/**
 * Transición entre preguntas estilo juego (ruleta tipo Preguntados + tarjeta
 * con rebote y barra tipo Duolingo). Sin sonidos de éxito: el sonido normal
 * de transición se dispara desde VoterPage.
 */
export function QuestionTransition({
  nextCategory,
  nextNumber,
  totalQuestions,
  stepLabel,
}: QuestionTransitionProps) {
  return (
    <div className="question-transition" role="status" aria-live="polite">
      <div className="question-transition__burst" aria-hidden="true" />
      <div className="question-transition__stars" aria-hidden="true">
        {EXPLOSION_STARS.map((star, index) => (
          <span
            key={index}
            className="question-transition__star"
            style={
              {
                '--star-x': star.x,
                '--star-y': star.y,
                '--star-rotate': `${star.rotate}deg`,
                '--star-delay': star.delay,
                color: star.color,
              } as CSSProperties
            }
          >
            <Star size={star.size} fill="currentColor" strokeWidth={0} />
          </span>
        ))}
      </div>

      <div className="question-transition__card">
        <div className="transition-sleigh" aria-hidden="true">
          <img src="/santa-sleigh-pairs.svg" alt="" draggable={false} />
        </div>

        <span className="question-transition__eyebrow">
          <span className="question-transition__word">
            Family <em>Awards</em>
          </span>
          <span className="question-transition__year">2026</span>
        </span>
        <strong className="question-transition__title">¡Siguiente pregunta!</strong>
        <span className="question-transition__text">
          {nextCategory
            ? `Categoría: ${nextCategory}`
            : 'Preparando la siguiente categoría…'}
        </span>
        {stepLabel ? (
          <span className="question-transition__step">{stepLabel}</span>
        ) : nextNumber && totalQuestions ? (
          <span className="question-transition__step">
            Pregunta {nextNumber} de {totalQuestions}
          </span>
        ) : null}
        <span className="question-transition__bar" aria-hidden="true">
          <span />
        </span>
      </div>
    </div>
  );
}
