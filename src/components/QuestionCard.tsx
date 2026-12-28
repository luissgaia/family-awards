import { useState, type CSSProperties, type FormEvent } from 'react';
import {
  Check,
  CircleAlert,
  Hourglass,
  LoaderCircle,
  Heart,
  Lock,
  MessageSquareText,
  Send,
  Sparkles,
  Star,
} from 'lucide-react';
import { TEXT_LIMITS } from '../../shared/questions';
import { countCharacters, normalizeFreeText } from '../../shared/text';
import type { Phase, VoterQuestionView } from '../../shared/types';
import { formatShortDateTime } from '../lib/format';
import { Modal } from './Modal';

interface QuestionCardProps {
  question: VoterQuestionView;
  phase: Phase;
  index?: number;
  /** Consulta de respuestas: no muestra formularios de votación/postulación. */
  readOnly?: boolean;
  onNominate: (questionId: string, text: string) => Promise<void>;
  onVote: (questionId: string, optionId: string, kind: 'person' | 'choice' | 'final') => Promise<void>;
}

type BadgeTone = 'open' | 'done' | 'empty' | 'closed';

const REVEAL_VARIANTS = ['up', 'left', 'right', 'tilt'] as const;

interface CardMotion {
  variant: number;
  reveal: (typeof REVEAL_VARIANTS)[number];
  corner: 'bl' | 'br';
  icon: 'sparkles' | 'star';
  size: number;
  duration: number;
  delay: number;
  rotate: number;
}

/**
 * Movimiento aleatorio y deliberadamente suave para cada tarjeta: una entrada
 * distinta (siempre <= 16px de desplazamiento), un acento decorativo en una
 * esquina y una flotación lenta. Se calcula una vez al montar la tarjeta.
 */
function createCardMotion(): CardMotion {
  const variant = Math.floor(Math.random() * REVEAL_VARIANTS.length);
  return {
    variant,
    reveal: REVEAL_VARIANTS[variant]!,
    corner: Math.random() < 0.5 ? 'bl' : 'br',
    icon: Math.random() < 0.5 ? 'sparkles' : 'star',
    size: 25 + Math.floor(Math.random() * 13),
    duration: 9 + Math.random() * 5,
    delay: -Math.random() * 7,
    rotate: Math.random() * 24 - 12,
  };
}

function getBadge(question: VoterQuestionView, phase: Phase): { label: string; tone: BadgeTone } {
  if (question.type === 'message') {
    if (question.myNomination) return { label: 'Mensaje enviado', tone: 'done' };
    if (phase === 'closed') return { label: 'Sin mensaje', tone: 'closed' };
    return { label: 'Pregunta sorpresa', tone: 'open' };
  }
  if (question.myVote) {
    return {
      label: question.type === 'open' ? 'Voto final registrado' : 'Voto registrado',
      tone: 'done',
    };
  }
  if (phase === 'closed') {
    return question.myNomination
      ? { label: 'Postulación registrada', tone: 'done' }
      : { label: 'Sin respuesta', tone: 'closed' };
  }
  if (question.type === 'open' && phase === 'nominations') {
    return question.myNomination
      ? { label: 'Postulación registrada', tone: 'done' }
      : { label: 'Postulación abierta', tone: 'open' };
  }
  if (question.type === 'open' && phase === 'final') {
    if (question.canVote) return { label: 'Votación final abierta', tone: 'open' };
    if (question.myNomination) return { label: 'Postulación registrada', tone: 'done' };
    return { label: 'Sin postulaciones', tone: 'empty' };
  }
  return { label: 'Voto abierto', tone: 'open' };
}

export function QuestionCard({
  question,
  phase,
  index = 0,
  readOnly = false,
  onNominate,
  onVote,
}: QuestionCardProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [motion] = useState<CardMotion>(createCardMotion);

  const revealDelayMs = Math.min(index, 5) * 70;
  const cardStyle = {
    '--reveal-delay': `${revealDelayMs}ms`,
    '--accent-duration': `${motion.duration.toFixed(2)}s`,
    '--accent-delay': `${motion.delay.toFixed(2)}s`,
    '--accent-rotate': `${motion.rotate.toFixed(1)}deg`,
  } as CSSProperties;
  const AccentIcon = motion.icon === 'sparkles' ? Sparkles : Star;

  const badge = getBadge(question, phase);
  const isOpenQuestion = question.type === 'open';
  const isMessageQuestion = question.type === 'message';
  const isChoiceQuestion = question.type === 'choice';
  const showNominationForm =
    isOpenQuestion && phase === 'nominations' && question.canNominate && !question.myNomination;
  const showMessageForm = isMessageQuestion && question.canNominate && !question.myNomination;
  const showPersonVoting = !isOpenQuestion && !isMessageQuestion && question.canVote;
  const showFinalVoting = isOpenQuestion && phase === 'final' && question.canVote && !readOnly;
  const isFinalVoteAction = showFinalVoting;
  const textMax = isMessageQuestion ? TEXT_LIMITS.messageMax : TEXT_LIMITS.nominationMax;
  const textMin = isMessageQuestion ? TEXT_LIMITS.messageMin : TEXT_LIMITS.nominationMin;

  const cleanedText = normalizeFreeText(text);
  const charCount = countCharacters(cleanedText);
  const isTextTooLong = charCount > textMax;
  const isTextTooShort = charCount < textMin;
  const canSubmitText = !isTextTooShort && !isTextTooLong;

  const selectedOption = question.options.find((option) => option.id === selected) ?? null;
  const confirmTitleId = `confirm-title-${question.id}`;

  function handleSelect(optionId: string) {
    setSelected(optionId);
    setInlineError(null);
  }

  function openPersonOrFinalConfirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedOption) {
      setInlineError('Elige una opción para continuar.');
      return;
    }
    setModalError(null);
    setConfirmOpen(true);
  }

  function openNominationConfirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isTextTooShort) {
      setInlineError(`Escribe una respuesta de al menos ${textMin} caracteres.`);
      return;
    }
    if (isTextTooLong) {
      setInlineError(`La respuesta no puede superar los ${textMax} caracteres.`);
      return;
    }
    setModalError(null);
    setConfirmOpen(true);
  }

  function closeConfirm() {
    if (submitting) return;
    setConfirmOpen(false);
    setModalError(null);
  }

  async function handleConfirm() {
    if (submitting) return;
    setSubmitting(true);
    setModalError(null);
    try {
      if (showPersonVoting || isFinalVoteAction) {
        if (!selected) throw new Error('Elige una opción para continuar.');
        await onVote(
          question.id,
          selected,
          isFinalVoteAction ? 'final' : isChoiceQuestion ? 'choice' : 'person',
        );
      } else if (showNominationForm || showMessageForm) {
        await onNominate(question.id, cleanedText);
      } else {
        throw new Error('Esta pregunta cambió de fase. Cierra esta ventana y revisa tu papeleta.');
      }
      setConfirmOpen(false);
      setSelected(null);
      setText('');
      setInlineError(null);
    } catch (caught) {
      setModalError(
        caught instanceof Error
          ? caught.message
          : 'No pudimos guardar tu respuesta. Inténtalo de nuevo.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  const confirmTitle = showMessageForm
    ? '¿Enviar tu mensaje?'
    : showNominationForm
      ? '¿Enviar tu postulación?'
      : isFinalVoteAction
        ? '¿Confirmar tu voto final?'
        : '¿Confirmar tu voto?';
  const confirmButtonLabel = showMessageForm
    ? 'Sí, enviar mensaje'
    : showNominationForm
      ? 'Sí, enviar postulación'
      : isFinalVoteAction
        ? 'Sí, confirmar voto final'
        : 'Sí, confirmar voto';
  const confirmWarning = showMessageForm
    ? 'Solo puedes enviar un mensaje y quedará bloqueado; no podrás editarlo después.'
    : showNominationForm
      ? 'Solo puedes enviar una postulación para esta pregunta. Quedará bloqueada y no podrás editarla.'
      : isFinalVoteAction
        ? 'Tu voto final quedará bloqueado. No podrás cambiarlo ni editarlo después.'
        : 'Tu respuesta quedará bloqueada. No podrás cambiarla ni editarla después.';

  return (
    <article
      className={`question-card question-card--${badge.tone}${isMessageQuestion ? ' question-card--surprise' : ''} question-card--v${motion.variant} reveal--${motion.reveal}`}
      id={`question-${question.id}`}
      data-question-id={question.id}
      data-state={badge.tone}
      data-reveal={motion.reveal}
      style={cardStyle}
      aria-labelledby={`q-title-${question.id}`}
    >
      <span
        className={`question-card__accent question-card__accent--${motion.corner}`}
        aria-hidden="true"
      >
        <AccentIcon size={motion.size} strokeWidth={1.4} />
      </span>
      <header className="question-card__header">
        <span className="question-card__number" aria-hidden="true">
          {String(question.number).padStart(2, '0')}
        </span>
        <div className="question-card__heading">
          <h3 id={`q-title-${question.id}`} className="question-card__title">
            {question.title}
          </h3>
          <p className="question-card__description">{question.description}</p>
        </div>
      </header>

      <div className="question-card__flow" aria-hidden="true">
        <span className="question-card__flow-line" />
        <span className="question-card__flow-spark">
          <Sparkles size={11} />
        </span>
        <span className="question-card__flow-line" />
      </div>

      <div className="question-card__body">
        {/* Voto por persona: ya registrado */}
        {!isOpenQuestion && question.myVote ? (
          <div className="answer-locked">
            <span className="answer-locked__icon" aria-hidden="true">
              <Lock size={18} />
            </span>
            <div className="answer-locked__content">
              <span className="answer-locked__eyebrow">
                {isChoiceQuestion ? 'Tu opción' : 'Tu voto'}
              </span>
              <strong className="answer-locked__value">{question.myVote.optionLabel}</strong>
              <span className="answer-locked__meta">
                Registrado el {formatShortDateTime(question.myVote.castAt)} · No se puede editar
              </span>
            </div>
          </div>
        ) : null}

        {/* Voto por persona: formulario */}
        {showPersonVoting ? (
          <form onSubmit={openPersonOrFinalConfirm} noValidate>
            <fieldset className="options-fieldset">
              <legend className="sr-only">
                {isChoiceQuestion ? `Elige una opción para ${question.title}` : `Elige a una persona para ${question.title}`}
              </legend>
              <div className={`person-grid${isChoiceQuestion ? ' person-grid--choices' : ''}`}>
                {question.options.map((option) => {
                  const isSelected = selected === option.id;
                  return (
                    <label
                      key={option.id}
                      className={`person-option${isSelected ? ' is-selected' : ''}`}
                    >
                      <input
                        type="radio"
                        className="choice-input"
                        name={`vote-${question.id}`}
                        value={option.id}
                        checked={isSelected}
                        onChange={() => handleSelect(option.id)}
                      />
                      <span className="person-option__check" aria-hidden="true">
                        {isSelected ? <Check size={13} strokeWidth={3} /> : null}
                      </span>
                      <span className="person-option__name">{option.label}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
            <div className="question-card__actions">
              <p className="question-card__hint">
                {isChoiceQuestion
                  ? 'Elige solo una opción. Tu voto no se podrá editar.'
                  : 'Elige solo a una persona. Tu voto no se podrá editar.'}
              </p>
              <button type="submit" className="btn btn--primary" disabled={!selected}>
                Confirmar voto
              </button>
            </div>
            {inlineError ? (
              <p className="form-error" role="alert">
                <CircleAlert size={16} aria-hidden="true" />
                {inlineError}
              </p>
            ) : null}
          </form>
        ) : null}

        {/* Pregunta sorpresa: mensaje ya enviado */}
        {isMessageQuestion && question.myNomination ? (
          <div className="message-letter">
            <span className="message-letter__label">
              <Heart size={15} aria-hidden="true" />
              Tu mensaje para el año
            </span>
            <p className="message-letter__text">“{question.myNomination.text}”</p>
            <span className="message-letter__meta">
              Enviado el {formatShortDateTime(question.myNomination.submittedAt)} · No se puede editar
            </span>
          </div>
        ) : null}

        {/* Pregunta sorpresa: formulario */}
        {showMessageForm ? (
          <form className="nomination-form message-form" onSubmit={openNominationConfirm} noValidate>
            <label className="sr-only" htmlFor={`message-${question.id}`}>
              Tu mensaje para {question.title}
            </label>
            <textarea
              id={`message-${question.id}`}
              className={`textarea textarea--letter${isTextTooLong ? ' has-error' : ''}`}
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setInlineError(null);
              }}
              placeholder={question.placeholder ?? 'Escribe aquí tu mensaje…'}
              rows={5}
              aria-invalid={isTextTooLong}
              aria-describedby={`message-meta-${question.id}`}
            />
            <div className="nomination-form__meta" id={`message-meta-${question.id}`}>
              <span>
                Un agradecimiento, una anécdota o lo que quieras dejarle a la familia. Solo puedes
                enviarlo una vez.
              </span>
              <span className={`char-count${isTextTooLong ? ' is-over' : ''}`}>
                {charCount}/{textMax}
              </span>
            </div>
            <div className="question-card__actions">
              <p className="question-card__hint">
                <Heart size={14} aria-hidden="true" />
                La última pregunta: tómate tu tiempo para escribirla.
              </p>
              <button type="submit" className="btn btn--primary" disabled={!canSubmitText}>
                <Send size={16} aria-hidden="true" />
                Enviar mi mensaje
              </button>
            </div>
            {inlineError ? (
              <p className="form-error" role="alert">
                <CircleAlert size={16} aria-hidden="true" />
                {inlineError}
              </p>
            ) : null}
          </form>
        ) : null}

        {/* Pregunta abierta: postulación propia (en votación final se marca dentro de la opción) */}
        {isOpenQuestion && question.myNomination && !showFinalVoting ? (
          <blockquote
            className={`nomination-quote${showFinalVoting || question.myVote ? ' nomination-quote--compact' : ''}`}
          >
            <span className="nomination-quote__label">
              <MessageSquareText size={15} aria-hidden="true" />
              Tu postulación
            </span>
            <p className="nomination-quote__text">“{question.myNomination.text}”</p>
            <span className="nomination-quote__meta">
              Enviada el {formatShortDateTime(question.myNomination.submittedAt)} · No se puede editar
            </span>
          </blockquote>
        ) : null}

        {/* Pregunta abierta: fase de postulaciones */}
        {showNominationForm ? (
          <form className="nomination-form" onSubmit={openNominationConfirm} noValidate>
            <label className="sr-only" htmlFor={`nomination-${question.id}`}>
              Tu respuesta para {question.title}
            </label>
            <textarea
              id={`nomination-${question.id}`}
              className={`textarea${isTextTooLong ? ' has-error' : ''}`}
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setInlineError(null);
              }}
              placeholder={question.placeholder ?? 'Escribe aquí tu respuesta…'}
              rows={3}
              aria-invalid={isTextTooLong}
              aria-describedby={`nomination-meta-${question.id}`}
            />
            <div className="nomination-form__meta" id={`nomination-meta-${question.id}`}>
              <span>
                Incluye el nombre y lo que pasó. Solo puedes enviar una postulación.
              </span>
              <span className={`char-count${isTextTooLong ? ' is-over' : ''}`}>
                {charCount}/{TEXT_LIMITS.nominationMax}
              </span>
            </div>
            <div className="question-card__actions">
              <p className="question-card__hint">
                <Hourglass size={14} aria-hidden="true" />
                La votación final abre el 24 de diciembre.
              </p>
              <button type="submit" className="btn btn--primary" disabled={!canSubmitText}>
                <Send size={16} aria-hidden="true" />
                Enviar postulación
              </button>
            </div>
            {inlineError ? (
              <p className="form-error" role="alert">
                <CircleAlert size={16} aria-hidden="true" />
                {inlineError}
              </p>
            ) : null}
          </form>
        ) : null}

        {/* Pregunta abierta: votación final entre postulaciones */}
        {showFinalVoting ? (
          <form onSubmit={openPersonOrFinalConfirm} noValidate>
            <fieldset className="options-fieldset">
              <legend className="sr-only">Elige una respuesta finalista para {question.title}</legend>
              <div className="finalist-list">
                {question.options.map((option) => {
                  const isSelected = selected === option.id;
                  return (
                    <label
                      key={option.id}
                      className={`finalist-option${isSelected ? ' is-selected' : ''}`}
                    >
                      <input
                        type="radio"
                        className="choice-input"
                        name={`vote-${question.id}`}
                        value={option.id}
                        checked={isSelected}
                        onChange={() => handleSelect(option.id)}
                      />
                      <span className="finalist-option__mark" aria-hidden="true">
                        {isSelected ? <Check size={13} strokeWidth={3} /> : null}
                      </span>
                      <span className="finalist-option__label">
                        <span>{option.label}</span>
                        {option.isOwnNomination ? (
                          <span className="finalist-option__own">Tu postulación</span>
                        ) : null}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
            <div className="question-card__actions">
              <p className="question-card__hint">
                Elige una sola respuesta. Tu voto final no se podrá editar.
              </p>
              <button type="submit" className="btn btn--primary" disabled={!selected}>
                Confirmar voto final
              </button>
            </div>
            {inlineError ? (
              <p className="form-error" role="alert">
                <CircleAlert size={16} aria-hidden="true" />
                {inlineError}
              </p>
            ) : null}
          </form>
        ) : null}

        {/* Pregunta abierta: voto final ya registrado */}
        {isOpenQuestion && question.myVote ? (
          <div className="answer-locked answer-locked--quote">
            <span className="answer-locked__icon" aria-hidden="true">
              <Lock size={18} />
            </span>
            <div className="answer-locked__content">
              <span className="answer-locked__eyebrow">Tu voto final</span>
              <p className="answer-locked__quote">“{question.myVote.optionLabel}”</p>
              <span className="answer-locked__meta">
                Registrado el {formatShortDateTime(question.myVote.castAt)} · No se puede editar
              </span>
            </div>
          </div>
        ) : null}

        {/* Pregunta abierta en postulaciones con postulación ya enviada */}
        {isOpenQuestion && phase === 'nominations' && question.myNomination ? (
          <p className="phase-note">
            <Hourglass size={15} aria-hidden="true" />
            Ya estás participando. La votación final abre el 24 de diciembre.
          </p>
        ) : null}

        {/* Pregunta abierta en fase final sin postulaciones */}
        {isOpenQuestion && phase === 'final' && !question.myVote && !question.canVote && !readOnly ? (
          <div className="answer-empty">
            <span className="answer-empty__icon" aria-hidden="true">
              <MessageSquareText size={18} />
            </span>
            <p>
              Todavía no hay postulaciones para votar en esta categoría. El periodo para proponer ya
              cerró el 23 de diciembre.
            </p>
          </div>
        ) : null}

        {/* Pregunta abierta en fase final consultada en «Mis respuestas» sin voto final */}
        {isOpenQuestion && readOnly && phase === 'final' && !question.myVote ? (
          question.myNomination ? (
            <p className="phase-note">
              <Lock size={15} aria-hidden="true" />
              No registraste voto final en esta categoría.
            </p>
          ) : (
            <div className="answer-empty">
              <span className="answer-empty__icon" aria-hidden="true">
                <MessageSquareText size={18} />
              </span>
              <p>No registraste postulación ni voto final en esta categoría.</p>
            </div>
          )
        ) : null}

        {/* Cerrada sin voto, con o sin postulación */}
        {phase === 'closed' && isOpenQuestion && !question.myVote && question.myNomination ? (
          <p className="phase-note">
            <Lock size={15} aria-hidden="true" />
            No registraste voto final en esta categoría.
          </p>
        ) : null}

        {phase === 'closed' && !question.myVote && !question.myNomination ? (
          <div className="answer-empty">
            <span className="answer-empty__icon" aria-hidden="true">
              <Lock size={18} />
            </span>
            <p>No registraste respuesta en esta categoría.</p>
          </div>
        ) : null}
      </div>

      <Modal
        open={confirmOpen}
        onClose={closeConfirm}
        titleId={confirmTitleId}
        dismissible={!submitting}
        className="confirm-modal"
      >
        <div className={`modal__icon modal__icon--${showNominationForm || showMessageForm ? 'note' : 'lock'}`} aria-hidden="true">
          {showMessageForm ? <Heart size={22} /> : showNominationForm ? <MessageSquareText size={22} /> : <Lock size={22} />}
        </div>
        <h2 id={confirmTitleId} className="modal__title">
          {confirmTitle}
        </h2>

        {showNominationForm || showMessageForm ? (
          <>
            <p className="modal__text">
              {showMessageForm
                ? 'Vas a enviar este mensaje para cerrar el año:'
                : `Vas a enviar esta respuesta en «${question.title}»:`}
            </p>
            <p className="modal__quote">“{cleanedText}”</p>
          </>
        ) : null}

        {showPersonVoting ? (
          <p className="modal__text">
            Vas a votar por <strong>{selectedOption?.label ?? 'esta persona'}</strong> en «{question.title}».
          </p>
        ) : null}

        {isFinalVoteAction ? (
          <>
            <p className="modal__text">Vas a votar por esta respuesta en «{question.title}»:</p>
            <p className="modal__quote">“{selectedOption?.label ?? ''}”</p>
          </>
        ) : null}

        <div className="confirm-warning">
          <CircleAlert size={18} aria-hidden="true" />
          <p>{confirmWarning}</p>
        </div>

        {modalError ? (
          <p className="form-error" role="alert">
            <CircleAlert size={16} aria-hidden="true" />
            {modalError}
          </p>
        ) : null}

        <div className="modal__actions">
          <button type="button" className="btn btn--ghost" onClick={closeConfirm} disabled={submitting}>
            Cancelar
          </button>
          <button type="button" className="btn btn--primary" onClick={handleConfirm} disabled={submitting}>
            {submitting ? <LoaderCircle size={16} className="spin" aria-hidden="true" /> : null}
            {submitting ? 'Guardando…' : confirmButtonLabel}
          </button>
        </div>
      </Modal>
    </article>
  );
}
