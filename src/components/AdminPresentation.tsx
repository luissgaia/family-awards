import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Gift,
  LoaderCircle,
  Mail,
  Sparkles,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import type {
  AdminMessageResult,
  AdminPersonStatus,
  AdminResultsResponse,
} from '../../shared/types';
import type { QuestionCategory } from '../../shared/questions';
import { Avatar } from './Avatar';
import { HangingOrnaments } from './HangingOrnaments';
import { LogoMark } from './Logo';
import { Snowfall } from './Snowfall';
import { ApiError, api } from '../lib/api';
import {
  readPresentationImageOverrides,
  buildPresentationSlides,
  type ChoiceSlide,
  type FinalSlide,
  type MessagesSlide,
  type OpenSlide,
} from '../lib/presentation';


interface PolaroidProps {
  src?: string;
  alt?: string;
  caption?: string;
  className?: string;
  children?: ReactNode;
  style?: CSSProperties;
}

function Polaroid({ src, alt, caption, className = '', children, style }: PolaroidProps) {
  return (
    <figure className={`presentation-polaroid ${className}`.trim()} style={style}>
      <span className="presentation-polaroid__tape" aria-hidden="true" />
      <div className="presentation-polaroid__photo">
        {children ?? (src ? <img src={src} alt={alt ?? ''} /> : null)}
      </div>
      {caption ? <figcaption className="presentation-polaroid__caption">{caption}</figcaption> : null}
    </figure>
  );
}

function CoverSlideView() {
  return (
    <div className="presentation-slide__inner presentation-cover">
      <span className="presentation-cover__eyebrow">
        <Sparkles size={16} aria-hidden="true" />
        Edición 2026
      </span>
      <h1 className="presentation-cover__title">
        <span className="presentation-cover__word">Family</span>
        <span className="presentation-cover__line">
          <em>Awards</em>
          <span className="presentation-cover__year">2026</span>
        </span>
      </h1>
      <div className="transition-sleigh presentation-cover__sleigh" aria-hidden="true">
        <img src="/santa-sleigh-pairs.svg" alt="" draggable={false} />
      </div>
    </div>
  );
}

function QuestionHeading({
  number,
  category,
  title,
  description,
}: {
  number: number;
  category: QuestionCategory;
  title: string;
  description: string;
}) {
  return (
    <header className="presentation-question-head">
      <span className="presentation-question-head__eyebrow">
        <Sparkles size={14} aria-hidden="true" />
        Diapositiva {String(number).padStart(2, '0')} · {category}
      </span>
      <h2>{title}</h2>
      <p>{description}</p>
    </header>
  );
}

function ChoiceNomineeCard({
  nominee,
  photoUrl,
  index,
}: {
  nominee: ChoiceSlide['nominees'][number];
  photoUrl: string | null;
  index: number;
}) {
  return (
    <article
      className="presentation-nominee"
      data-option-id={nominee.id}
      style={{ '--stagger': index } as CSSProperties}
    >
      <Polaroid className="presentation-nominee__portrait" caption={nominee.label}>
        {nominee.imageOverride ? (
          <img
            className="presentation-choice-winner__custom"
            src={nominee.imageOverride}
            alt={`Imagen de ${nominee.label}`}
          />
        ) : (
          <Avatar name={nominee.label} id={nominee.id} size="lg" photoUrl={photoUrl} />
        )}
      </Polaroid>
      {nominee.alias ? (
        <div className="presentation-choice-winner__meta">
          <span className="presentation-choice-winner__alias">«{nominee.alias}»</span>
        </div>
      ) : null}
    </article>
  );
}

function ChoiceNomineesView({
  slide,
  photoByPerson,
}: {
  slide: ChoiceSlide;
  photoByPerson: Map<string, string | null>;
}) {
  return (
    <div className="presentation-slide__inner presentation-choice presentation-choice--nominees">
      <QuestionHeading
        number={slide.number}
        category={slide.category}
        title={slide.title}
        description={slide.description}
      />
      <div className="presentation-choice__body presentation-choice__body--nominees">
        <Polaroid
          className="presentation-choice__category"
          src={slide.image}
          alt={`Imagen relacionada con la categoría ${slide.category}`}
          caption={slide.category}
        />
        <div className="presentation-choice__winners">
          <span className="presentation-winner-label">
            <Users size={18} aria-hidden="true" />
            Nominados
          </span>
          <div className="presentation-nominees-grid">
            {slide.nominees.map((nominee, index) => (
              <ChoiceNomineeCard
                key={nominee.id}
                nominee={nominee}
                photoUrl={photoByPerson.get(nominee.id) ?? null}
                index={index}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function ChoiceWinnerView({
  slide,
  photoByPerson,
}: {
  slide: ChoiceSlide;
  photoByPerson: Map<string, string | null>;
}) {
  return (
    <div className="presentation-slide__inner presentation-choice presentation-choice--winner">
      <QuestionHeading
        number={slide.number}
        category={slide.category}
        title={slide.title}
        description={slide.description}
      />
      <div className="presentation-choice__body presentation-choice__body--winner">
        <div className="presentation-choice__winners">
          <span className="presentation-winner-label">
            <Trophy size={18} aria-hidden="true" />
            {slide.winners.length > 1 ? 'Ganadores de la categoría' : 'Ganador de la categoría'}
          </span>
          <div
            className={`presentation-winners-grid${slide.winners.length > 1 ? ' presentation-winners-grid--multi' : ''}`}
          >
            {slide.winners.map((winner, index) => (
              <article
                key={winner.id}
                className="presentation-choice-winner"
                data-option-id={winner.id}
                style={{ '--stagger': index } as CSSProperties}
              >
                <Polaroid
                  className="presentation-choice-winner__portrait"
                  caption={winner.label}
                >
                  {winner.imageOverride ? (
                    <img
                      className="presentation-choice-winner__custom"
                      src={winner.imageOverride}
                      alt={`Imagen de ${winner.label}`}
                    />
                  ) : (
                    <Avatar
                      name={winner.label}
                      id={winner.id}
                      size="xl"
                      photoUrl={photoByPerson.get(winner.id) ?? null}
                    />
                  )}
                </Polaroid>
                {winner.alias ? (
                  <div className="presentation-choice-winner__meta">
                    <span className="presentation-choice-winner__alias">«{winner.alias}»</span>
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function ChoiceSlideView({
  slide,
  photoByPerson,
}: {
  slide: ChoiceSlide;
  photoByPerson: Map<string, string | null>;
}) {
  if (slide.stage === 'nominees') {
    return <ChoiceNomineesView slide={slide} photoByPerson={photoByPerson} />;
  }
  return <ChoiceWinnerView slide={slide} photoByPerson={photoByPerson} />;
}

function OpenCollage({ slide }: { slide: OpenSlide }) {
  return (
    <div
      className="presentation-collage presentation-collage--postulations"
      aria-label={`Collage de las ${slide.nominees.length} postulaciones nominadas`}
    >
      {slide.nominees.map((option, index) => (
        <div
          key={option.optionId}
          className={`presentation-collage__postulation presentation-collage__postulation--${(index % 5) + 1}`}
          data-option-id={option.optionId}
          style={{ '--stagger': index } as CSSProperties}
        >
          <Polaroid
            className="presentation-collage__polaroid"
            src={option.image}
            alt={`Imagen de la postulación: ${option.text}`}
            caption={`“${option.text}”`}
          />
        </div>
      ))}
    </div>
  );
}

function OpenNomineesView({ slide }: { slide: OpenSlide }) {
  return (
    <div className="presentation-slide__inner presentation-open presentation-open--nominees">
      <QuestionHeading
        number={slide.number}
        category={slide.category}
        title={slide.title}
        description={slide.description}
      />
      <div className="presentation-open__nominees">
        <span className="presentation-winner-label">
          <Users size={18} aria-hidden="true" />
          Postulaciones nominadas
        </span>
        <OpenCollage slide={slide} />
      </div>
    </div>
  );
}

function OpenWinnerView({ slide }: { slide: OpenSlide }) {
  return (
    <div className="presentation-slide__inner presentation-open presentation-open--winner">
      <QuestionHeading
        number={slide.number}
        category={slide.category}
        title={slide.title}
        description={slide.description}
      />
      <div className="presentation-open__body presentation-open__body--winner">
        <div className="presentation-open__winners">
          <span className="presentation-winner-label">
            <Trophy size={18} aria-hidden="true" />
            {slide.winners.length > 1 ? 'Postulaciones ganadoras' : 'Postulación ganadora'}
          </span>
          <ol
            className={`presentation-open-winners${slide.winners.length > 1 ? ' presentation-open-winners--multi' : ''}`}
          >
            {slide.winners.map((winner, index) => (
              <li
                key={winner.optionId}
                className="presentation-open-winner"
                data-option-id={winner.optionId}
                style={{ '--stagger': index } as CSSProperties}
              >
                <Polaroid
                  className="presentation-open-winner__polaroid"
                  src={winner.image}
                  alt={`Imagen de la postulación ganadora: ${winner.text}`}
                  caption={`“${winner.text}”`}
                />
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}

function OpenSlideView({ slide }: { slide: OpenSlide }) {
  if (slide.stage === 'nominees') {
    return <OpenNomineesView slide={slide} />;
  }
  return <OpenWinnerView slide={slide} />;
}

function SantaSack({ count }: { count: number }) {
  return (
    <div className="presentation-sack" aria-hidden="true">
      <svg viewBox="0 0 340 340" className="presentation-sack__svg">
        <defs>
          <linearGradient id="sackBody" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#d59a5b" />
            <stop offset="0.55" stopColor="#b97943" />
            <stop offset="1" stopColor="#8f572c" />
          </linearGradient>
          <linearGradient id="sackNeck" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#a86a38" />
            <stop offset="0.5" stopColor="#d49b61" />
            <stop offset="1" stopColor="#965a2d" />
          </linearGradient>
          <linearGradient id="letterPaper" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff8e6" />
            <stop offset="1" stopColor="#efd8af" />
          </linearGradient>
        </defs>
        <ellipse cx="170" cy="311" rx="110" ry="16" fill="rgba(0,0,0,0.25)" />
        <g className="presentation-sack__letters">
          <g transform="rotate(-24 135 82)">
            <rect x="66" y="24" width="108" height="70" rx="6" fill="url(#letterPaper)" stroke="#b8894d" strokeWidth="3" />
            <path d="M68 28 L120 67 L174 28" fill="none" stroke="#c59a63" strokeWidth="3" />
            <circle cx="120" cy="62" r="10" fill="#a92a2b" />
          </g>
          <g transform="rotate(19 210 88)">
            <rect x="158" y="20" width="112" height="74" rx="6" fill="url(#letterPaper)" stroke="#b8894d" strokeWidth="3" />
            <path d="M160 24 L214 66 L268 24" fill="none" stroke="#c59a63" strokeWidth="3" />
            <circle cx="214" cy="62" r="10" fill="#a92a2b" />
          </g>
          <g transform="rotate(-4 170 102)">
            <rect x="112" y="54" width="116" height="76" rx="7" fill="url(#letterPaper)" stroke="#b8894d" strokeWidth="3" />
            <path d="M115 59 L170 101 L225 59" fill="none" stroke="#c59a63" strokeWidth="3" />
            <circle cx="170" cy="96" r="11" fill="#a92a2b" />
            <circle cx="170" cy="96" r="6" fill="none" stroke="#e08a86" strokeWidth="1.6" />
          </g>
        </g>
        <path
          d="M111 132 C73 163 46 231 55 280 C63 321 118 330 170 330 C222 330 277 321 285 280 C294 231 267 163 229 132 Z"
          fill="url(#sackBody)"
          stroke="#6e411f"
          strokeWidth="7"
          strokeLinejoin="round"
        />
        <path d="M115 168 C98 210 92 255 105 292" fill="none" stroke="#f0c18e" strokeWidth="10" strokeLinecap="round" opacity="0.35" />
        <path d="M220 166 C242 208 250 260 235 300" fill="none" stroke="#693c1c" strokeWidth="9" strokeLinecap="round" opacity="0.25" />
        <path
          d="M101 128 C118 147 222 147 239 128 C246 148 238 166 222 166 L118 166 C102 166 94 148 101 128 Z"
          fill="url(#sackNeck)"
          stroke="#6e411f"
          strokeWidth="7"
          strokeLinejoin="round"
        />
        <path d="M98 139 C122 154 218 154 242 139" fill="none" stroke="#6a3d1d" strokeWidth="7" strokeLinecap="round" />
        <path
          d="M142 145 C150 156 158 169 146 180 M198 145 C190 156 182 169 194 180"
          fill="none"
          stroke="#5d3418"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <rect x="138" y="236" width="64" height="46" rx="10" fill="rgba(255,239,208,0.14)" stroke="rgba(255,239,208,0.32)" strokeWidth="2" strokeDasharray="5 5" />
        <circle cx="170" cy="259" r="7" fill="#e8c170" opacity="0.8" />
      </svg>
      <span className="presentation-sack__badge">
        <Mail size={16} aria-hidden="true" />
        {count === 1 ? '1 carta' : `${count} cartas`}
      </span>
    </div>
  );
}

function PineSprig() {
  return (
    <svg className="presentation-sprig" viewBox="0 0 120 120" aria-hidden="true">
      <path d="M16 102 C44 74 68 48 100 20" fill="none" stroke="#4e6c3a" strokeWidth="3.5" strokeLinecap="round" />
      {Array.from({ length: 10 }, (_, index) => {
        const t = 0.12 + index * 0.085;
        const cx = 16 + (100 - 16) * t;
        const cy = 102 + (20 - 102) * t;
        const side = index % 2 === 0 ? 1 : -1;
        return (
          <g key={index}>
            <path
              d={`M${cx} ${cy} L${cx - 16 + side * 8} ${cy - 20}`}
              fill="none"
              stroke="#5f8149"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <path
              d={`M${cx + 2} ${cy - 2} L${cx + 17 + side * 5} ${cy - 15}`}
              fill="none"
              stroke="#3f5c2e"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </g>
        );
      })}
    </svg>
  );
}

function MessageLetter({
  message,
  photoUrl,
  index,
  total,
}: {
  message: AdminMessageResult;
  photoUrl: string | null;
  index: number;
  total: number;
}) {
  return (
    <article
      className="presentation-letter"
      data-person-id={message.personId}
      data-letter-index={index}
      aria-label={`Carta ${index + 1} de ${total} de ${message.personName}`}
    >
      <div className="presentation-envelope" aria-hidden="true">
        <div className="presentation-envelope__body">
          <div className="presentation-envelope__flap" />
          <div className="presentation-envelope__pocket presentation-envelope__pocket--left" />
          <div className="presentation-envelope__pocket presentation-envelope__pocket--right" />
          <div className="presentation-envelope__seal">
            <Gift size={20} />
          </div>
        </div>
        <div className="presentation-envelope__sprig">
          <PineSprig />
        </div>
      </div>
      <div className="presentation-letter__sheet">
        <span className="presentation-letter__kicker">Con cariño</span>
        <p className="presentation-letter__message">“{message.message}”</p>
        <footer className="presentation-letter__signature">
          <Avatar
            name={message.personName}
            id={message.personId}
            size="lg"
            photoUrl={photoUrl}
          />
          <div className="presentation-letter__signature-text">
            <span className="presentation-letter__from">Escrito por</span>
            <strong className="presentation-letter__name">{message.personName}</strong>
            {message.alias ? (
              <span className="presentation-letter__alias">«{message.alias}»</span>
            ) : null}
          </div>
        </footer>
      </div>
    </article>
  );
}

function MessagesSlideView({
  slide,
  letterIndex,
  photoByPerson,
}: {
  slide: MessagesSlide;
  letterIndex: number;
  photoByPerson: Map<string, string | null>;
}) {
  const message = slide.messages[letterIndex] ?? null;
  return (
    <div className="presentation-slide__inner presentation-messages">
      <QuestionHeading
        number={slide.number}
        category={slide.category}
        title={slide.title}
        description={slide.description}
      />
      <div className="presentation-messages__stage">
        <SantaSack count={slide.messages.length} />
        {message ? (
          <MessageLetter
            key={`${message.personId}-${letterIndex}`}
            message={message}
            photoUrl={photoByPerson.get(message.personId) ?? null}
            index={letterIndex}
            total={slide.messages.length}
          />
        ) : (
          <p className="presentation-messages__empty">Todavía no hay cartas para mostrar.</p>
        )}
      </div>
    </div>
  );
}

function FinalSlideView({ slide }: { slide: FinalSlide }) {
  return (
    <div className="presentation-slide__inner presentation-final">
      <figure className="presentation-final__frame">
        <img src={slide.image} alt="Imagen final de la presentación" draggable={false} />
      </figure>
    </div>
  );
}

interface AdminPresentationProps {
  token: string;
  onClose: () => void;
  onExpired: () => void;
}

export function AdminPresentation({
  token,
  onClose,
  onExpired,
}: AdminPresentationProps) {
  const [results, setResults] = useState<AdminResultsResponse | null>(null);
  const [people, setPeople] = useState<AdminPersonStatus[]>([]);
  const [isPreview, setIsPreview] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [slideIndex, setSlideIndex] = useState(0);
  const [letterIndex, setLetterIndex] = useState(0);
  const [overrides] = useState(readPresentationImageOverrides);

  useEffect(() => {
    document.body.classList.add('modal-open');
    return () => document.body.classList.remove('modal-open');
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([api.adminResults(token), api.adminOverview(token)])
      .then(([next, overview]) => {
        if (cancelled) return;
        setIsPreview(next.phase !== 'closed');
        setPeople(overview.people);
        setResults(next);
        setSlideIndex(0);
        setLetterIndex(0);
      })
      .catch((caught) => {
        if (cancelled) return;
        if (caught instanceof ApiError && caught.status === 401) {
          onExpired();
          return;
        }
        setError(
          caught instanceof Error
            ? caught.message
            : 'No pudimos cargar la presentación. Inténtalo de nuevo.',
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token, reloadKey, onExpired]);

  const photoByPerson = useMemo(
    () => new Map(people.map((person) => [person.id, person.photoUrl])),
    [people],
  );

  const slides = useMemo(
    () => (results ? buildPresentationSlides(results, overrides) : []),
    [results, overrides],
  );

  const slide = slides[slideIndex];
  const contentSlides = useMemo(
    () => slides.filter((item) => item.kind !== 'cover' && item.kind !== 'final'),
    [slides],
  );
  const questionOrder = useMemo(() => {
    const ordered: string[] = [];
    for (const item of contentSlides) {
      if (!ordered.includes(item.questionId)) ordered.push(item.questionId);
    }
    return ordered;
  }, [contentSlides]);
  const currentQuestionNumber = slide ? questionOrder.indexOf(slide.questionId) + 1 : 0;
  const currentStageLabel =
    slide && (slide.kind === 'choice' || slide.kind === 'open')
      ? slide.stage === 'nominees'
        ? 'Nominados'
        : slide.winners.length > 1
          ? 'Ganadores'
          : 'Ganador'
      : '';

  const goNext = useCallback(() => {
    if (!slide) return;
    if (slide.kind === 'messages' && letterIndex < slide.messages.length - 1) {
      setLetterIndex(letterIndex + 1);
      return;
    }
    if (slideIndex < slides.length - 1) {
      const nextIndex = slideIndex + 1;
      setSlideIndex(nextIndex);
      setLetterIndex(0);
    }
  }, [letterIndex, slide, slideIndex, slides.length]);

  const goBack = useCallback(() => {
    if (!slide) return;
    if (slide.kind === 'messages' && letterIndex > 0) {
      setLetterIndex(letterIndex - 1);
      return;
    }
    if (slideIndex > 0) {
      const previousSlide = slides[slideIndex - 1];
      setSlideIndex(slideIndex - 1);
      setLetterIndex(
        previousSlide?.kind === 'messages' ? Math.max(0, previousSlide.messages.length - 1) : 0,
      );
    }
  }, [letterIndex, slide, slideIndex, slides]);

  const atEnd = Boolean(slide) && slide?.kind !== 'messages' && slideIndex >= slides.length - 1;
  const canNext = Boolean(slide) && !atEnd;
  const canBack = slideIndex > 0 || (slide?.kind === 'messages' && letterIndex > 0);

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'ArrowRight') {
        if (canNext) {
          event.preventDefault();
          goNext();
        }
      } else if (event.key === 'ArrowLeft') {
        if (canBack) {
          event.preventDefault();
          goBack();
        }
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [canBack, canNext, goBack, goNext, onClose]);

  const totalSteps = slide?.kind === 'messages' ? slide.messages.length : slides.length;
  const currentStep =
    slide?.kind === 'messages' ? Math.min(letterIndex + 1, totalSteps) : slideIndex + 1;

  return (
    <div
      className={`presentation${slide?.kind === 'cover' ? ' presentation--cover' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Presentación de resultados de los Family Awards"
    >
      <Snowfall density="dense" />
      {slide?.kind === 'cover' ? <HangingOrnaments count={3} /> : null}
      <div className="presentation__glow presentation__glow--one" aria-hidden="true" />
      <div className="presentation__glow presentation__glow--two" aria-hidden="true" />
      <div className="presentation__sparkles" aria-hidden="true">
        {Array.from({ length: 10 }, (_, index) => (
          <span
            key={index}
            className="presentation__sparkle"
            style={
              {
                left: `${(index * 37 + 9) % 100}%`,
                top: `${(index * 23 + 14) % 85}%`,
                animationDelay: `${(index % 5) * -1.7}s`,
                animationDuration: `${4 + (index % 4) * 1.3}s`,
              } as CSSProperties
            }
          />
        ))}
      </div>

      <header className="presentation__bar">
        <div className="presentation__brand">
          <LogoMark size={34} />
          <span className="presentation__brand-text">
            Family Awards <em>2026</em>
          </span>
        </div>
        <nav className="presentation__breadcrumb" aria-label="Miga de pan">
          <Link to="/admin" className="presentation__breadcrumb-link">
            Panel de administración
          </Link>
          <span className="presentation__breadcrumb-sep" aria-hidden="true">
            /
          </span>
          <Link to="/admin/presentacion" className="presentation__breadcrumb-link">
            Presentación
          </Link>
          <span className="presentation__breadcrumb-sep" aria-hidden="true">
            /
          </span>
          <span className="presentation__breadcrumb-current" aria-current="page">
            Modo presentación
          </span>
        </nav>
        {slide ? (
          <span className="presentation__step" aria-live="polite">
            {slide.kind === 'cover'
              ? 'Portada'
              : slide.kind === 'messages'
                ? `Carta ${currentStep} de ${totalSteps}`
                : slide.kind === 'final'
                  ? 'Final'
                  : `Diapositiva ${currentQuestionNumber} de ${questionOrder.length} · ${currentStageLabel}`}
            {isPreview ? ' · Vista previa' : ''}
          </span>
        ) : null}
        <button
          type="button"
          className="presentation__close"
          onClick={onClose}
          aria-label="Cerrar presentación"
        >
          <X size={20} aria-hidden="true" />
          <span>Cerrar</span>
        </button>
      </header>

      <main className="presentation__stage">
        {loading ? (
          <div className="presentation__state" role="status" aria-live="polite">
            <LoaderCircle size={34} className="spin" aria-hidden="true" />
            <h2>Preparando la presentación…</h2>
            <p>Estamos reuniendo a los ganadores y sus cartas.</p>
          </div>
        ) : error ? (
          <div className="presentation__state presentation__state--error" role="alert">
            <h2>No pudimos abrir la presentación</h2>
            <p>{error}</p>
            <div className="presentation__state-actions">
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => setReloadKey((key) => key + 1)}
              >
                Reintentar
              </button>
              <button type="button" className="btn btn--ghost" onClick={onClose}>
                Cerrar
              </button>
            </div>
          </div>
        ) : slide ? (
          <div
            key={slideIndex}
            className={`presentation-slide presentation-slide--${slide.kind}${
              slide.kind === 'choice' || slide.kind === 'open'
                ? ` presentation-slide--${slide.kind}-${slide.stage}`
                : ''
            }`}
            data-slide-kind={slide.kind}
            data-slide-stage={
              slide.kind === 'cover'
                ? 'cover'
                : slide.kind === 'messages'
                  ? 'letters'
                  : slide.kind === 'final'
                    ? 'final'
                    : slide.stage
            }
            data-slide-index={slideIndex}
            data-question-id={slide.questionId}
          >
            {slide.kind === 'cover' ? <CoverSlideView /> : null}
            {slide.kind === 'choice' ? (
              <ChoiceSlideView slide={slide} photoByPerson={photoByPerson} />
            ) : null}
            {slide.kind === 'open' ? <OpenSlideView slide={slide} /> : null}
            {slide.kind === 'messages' ? (
              <MessagesSlideView
                slide={slide}
                letterIndex={letterIndex}
                photoByPerson={photoByPerson}
              />
            ) : null}
            {slide.kind === 'final' ? <FinalSlideView slide={slide} /> : null}
          </div>
        ) : null}
      </main>

      {!loading && !error && slide ? (
        <footer className="presentation__controls">
          <button
            type="button"
            className="presentation__nav presentation__nav--back"
            onClick={goBack}
            disabled={!canBack}
          >
            <ChevronLeft size={19} aria-hidden="true" />
            Atrás
          </button>
          <div className="presentation__progress" aria-hidden="true">
            <span
              style={{
                width: `${totalSteps > 0 ? (currentStep / totalSteps) * 100 : 0}%`,
              }}
            />
          </div>
          <button
            type="button"
            className="presentation__nav presentation__nav--next"
            onClick={goNext}
            disabled={!canNext}
          >
            Siguiente
            <ChevronRight size={19} aria-hidden="true" />
          </button>
        </footer>
      ) : null}
    </div>
  );
}
