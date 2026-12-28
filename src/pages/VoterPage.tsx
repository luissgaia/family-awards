import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bell,
  Cake,
  CalendarDays,
  Camera,
  Check,
  CheckCheck,
  Flame,
  Heart,
  LoaderCircle,
  Lock,
  Mail,
  Megaphone,
  MessageSquareText,
  PartyPopper,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import { APP_NAME } from '../../shared/brand';
import { ALIAS_MAX_LENGTH, PEOPLE } from '../../shared/people';
import { QUESTION_CATEGORIES, getQuestion, type QuestionCategory } from '../../shared/questions';
import { getDeadlineForPhase } from '../../shared/schedule';
import { normalizeFreeText } from '../../shared/text';
import type { NotificationView, Phase, VoterQuestionView } from '../../shared/types';
import { Avatar } from '../components/Avatar';
import { AwardsTicket } from '../components/AwardsTicket';
import { Countdown } from '../components/Countdown';
import { HangingOrnaments } from '../components/HangingOrnaments';
import { LoadingMascots } from '../components/LoadingMascots';
import { Logo } from '../components/Logo';
import { PhasePill } from '../components/PhasePill';
import { ProfilePhotoModal } from '../components/ProfilePhotoModal';
import { QuestionCard } from '../components/QuestionCard';
import { QuestionTransition } from '../components/QuestionTransition';
import { Snowfall } from '../components/Snowfall';
import { SurpriseMessageStage } from '../components/SurpriseMessageStage';
import { useToast } from '../hooks/useToast';
import { useVoterState } from '../hooks/useVoterState';
import { ApiError, api } from '../lib/api';
import { SCHEDULE_LABELS, formatShortDateTime } from '../lib/format';
import { playTransitionSound } from '../lib/sound';
import { waitForSplashToFinish } from '../lib/splash';

type Filter = 'pending' | 'mine';

/** Cada vez que se entra con un link se muestra el pase como pantalla de carga al menos este tiempo. */
const MIN_TICKET_LOADING_MS = 2900;

const CATEGORY_ICONS: Record<QuestionCategory, typeof Sparkles> = {
  Personalidad: Sparkles,
  Hábitos: Cake,
  Ocurrencias: Flame,
  Convivencia: Heart,
  Especiales: Trophy,
  Sorpresa: Mail,
};

function categoryAnchor(category: QuestionCategory): string {
  return `categoria-${category
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()}`;
}

function headerCopy(phase: Phase): { countdownLabel: string | null } {
  if (phase === 'nominations') {
    return { countdownLabel: 'Cierran las postulaciones en' };
  }
  if (phase === 'final') {
    return { countdownLabel: 'Cierran las votaciones en' };
  }
  return { countdownLabel: null };
}

export function VoterPage() {
  const { token, view } = useParams<{ token: string; view?: string }>();
  const navigate = useNavigate();
  const isVotePage = view === 'votar';
  const isPostulationsPage = view === 'postulaciones';
  const { state, error, loading, refreshing, refresh } = useVoterState(token);
  const toast = useToast();

  const [filter, setFilter] = useState<Filter>('pending');
  const [notifOpen, setNotifOpen] = useState(false);
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [ticketLoadingDone, setTicketLoadingDone] = useState(false);
  const [showTransition, setShowTransition] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [editingAlias, setEditingAlias] = useState(false);
  const [aliasDraft, setAliasDraft] = useState('');
  const [savingAlias, setSavingAlias] = useState(false);
  const [aliasError, setAliasError] = useState<string | null>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const previousPendingIdRef = useRef<string | null>(null);
  const transitionTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setNotifOpen(false);
    setPhotoModalOpen(false);
    setEditingAlias(false);
    setAliasDraft('');
    setAliasError(null);
    setFilter('pending');
    setTicketLoadingDone(false);

    // El pase se muestra después del splash inicial (si lo hay) durante al menos
    // MIN_TICKET_LOADING_MS, cada vez que se entra con el link personal.
    let cancelled = false;
    let timeoutId: number | null = null;
    void waitForSplashToFinish().then(() => {
      if (cancelled) return;
      timeoutId = window.setTimeout(() => {
        if (!cancelled) setTicketLoadingDone(true);
      }, MIN_TICKET_LOADING_MS);
    });

    return () => {
      cancelled = true;
      if (timeoutId !== null) window.clearTimeout(timeoutId);
    };
  }, [token]);

  useEffect(() => {
    setFilter('pending');
  }, [view]);

  useEffect(() => {
    function updateBackToTop() {
      const scrollableHeight = document.documentElement.scrollHeight - window.innerHeight;
      const threshold = Math.min(220, Math.max(60, scrollableHeight * 0.25));
      setShowBackToTop(scrollableHeight > 80 && window.scrollY > threshold);
    }

    updateBackToTop();
    window.addEventListener('scroll', updateBackToTop, { passive: true });
    window.addEventListener('resize', updateBackToTop);
    return () => {
      window.removeEventListener('scroll', updateBackToTop);
      window.removeEventListener('resize', updateBackToTop);
    };
  }, [state, filter, isVotePage, isPostulationsPage]);

  useEffect(() => {
    if (!notifOpen) return undefined;
    function handlePointerDown(event: PointerEvent) {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setNotifOpen(false);
    }
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [notifOpen]);

  async function handleSaveAlias(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || savingAlias) return;
    const cleaned = normalizeFreeText(aliasDraft);
    if (Array.from(cleaned).length > ALIAS_MAX_LENGTH) {
      setAliasError(`El alias no puede superar los ${ALIAS_MAX_LENGTH} caracteres.`);
      return;
    }
    setSavingAlias(true);
    setAliasError(null);
    try {
      await api.updateAlias(token, { alias: cleaned.length > 0 ? cleaned : null });
      await refresh('silent');
      setEditingAlias(false);
      setAliasDraft('');
      toast.success(cleaned.length > 0 ? 'Alias guardado.' : 'Alias eliminado.');
    } catch (caught) {
      setAliasError(
        caught instanceof Error ? caught.message : 'No pudimos guardar tu alias. Inténtalo de nuevo.',
      );
    } finally {
      setSavingAlias(false);
    }
  }

  const handleExpire = useCallback(() => {
    void refresh('silent');
  }, [refresh]);

  const handleVote = useCallback(
    async (questionId: string, optionId: string, kind: 'person' | 'choice' | 'final') => {
      if (!token) throw new Error('Tu acceso no es válido.');
      try {
        await api.submitVote(token, { questionId, optionId });
      } catch (caught) {
        if (caught instanceof ApiError && caught.code === 'ALREADY_ANSWERED') {
          toast.error(caught.message);
          await refresh('silent');
        }
        throw caught;
      }
      toast.success(kind === 'final' ? '¡Voto final registrado!' : '¡Voto registrado!');
      const next = await refresh('silent');
      if (!next) {
        toast.info('Tu voto quedó guardado. Actualiza la página si no lo ves reflejado.');
      }
    },
    [token, toast, refresh],
  );

  const handleNominate = useCallback(
    async (questionId: string, text: string) => {
      if (!token) throw new Error('Tu acceso no es válido.');
      try {
        await api.submitNomination(token, { questionId, text });
      } catch (caught) {
        if (caught instanceof ApiError && caught.code === 'ALREADY_ANSWERED') {
          toast.error(caught.message);
          await refresh('silent');
        }
        throw caught;
      }
      toast.success(
        getQuestion(questionId)?.type === 'message' ? '¡Mensaje enviado!' : '¡Postulación enviada!',
      );
      const next = await refresh('silent');
      if (!next) {
        toast.info('Tu postulación quedó guardada. Actualiza la página si no la ves reflejada.');
      }
    },
    [token, toast, refresh],
  );

  const markNotificationsRead = useCallback(
    async (ids?: string[]) => {
      if (!token) return;
      try {
        await api.markNotificationsRead(token, ids);
        await refresh('silent');
      } catch (caught) {
        toast.error(
          caught instanceof Error ? caught.message : 'No pudimos actualizar tus avisos. Inténtalo de nuevo.',
        );
      }
    },
    [token, toast, refresh],
  );

  const groupedQuestions = useMemo(() => {
    if (!state || filter !== 'mine' || isPostulationsPage) return [];
    const answered = state.questions.filter(
      (question) => question.myVote || question.myNomination,
    );
    return QUESTION_CATEGORIES.map((category) => ({
      category,
      questions: answered.filter((question) => question.category === category),
    })).filter((group) => group.questions.length > 0);
  }, [state, filter, isPostulationsPage]);

  const pendingQuestionId = useMemo(() => {
    if (!state) return null;
    if (isPostulationsPage) {
      return state.questions.find((question) => question.type === 'open' && question.canVote)?.id ?? null;
    }
    const separateOpen = state.phase !== 'nominations';
    const next = state.questions.find(
      (question) =>
        !(separateOpen && question.type === 'open') && (question.canVote || question.canNominate),
    );
    return next?.id ?? null;
  }, [state, isPostulationsPage]);

  useEffect(() => {
    if (isPostulationsPage && state?.phase === 'nominations') {
      navigate(`/v/${token}`, { replace: true });
    }
  }, [isPostulationsPage, state?.phase, token, navigate]);

  useEffect(() => {
    const nextId = pendingQuestionId;
    const previousId = previousPendingIdRef.current;
    previousPendingIdRef.current = nextId;
    if ((!isVotePage && !isPostulationsPage) || filter !== 'pending') {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
        transitionTimerRef.current = null;
      }
      setShowTransition(false);
      return;
    }
    if (previousId && nextId && previousId !== nextId) {
      setShowTransition(true);
      playTransitionSound();
      // Al cambiar de pregunta, subir hasta el inicio de la tarjeta para que se lea el texto.
      window.requestAnimationFrame(() => {
        const flow = document.querySelector<HTMLElement>('.vote-flow');
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (flow) {
          const top = flow.getBoundingClientRect().top + window.scrollY - 84;
          window.scrollTo({ top: Math.max(0, top), behavior: reduced ? 'auto' : 'smooth' });
        } else {
          window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
        }
      });
      if (transitionTimerRef.current !== null) window.clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = window.setTimeout(() => {
        transitionTimerRef.current = null;
        setShowTransition(false);
      }, 2800);
    }
  }, [pendingQuestionId, filter, isVotePage, isPostulationsPage]);

  useEffect(
    () => () => {
      if (transitionTimerRef.current !== null) window.clearTimeout(transitionTimerRef.current);
    },
    [],
  );

  // El "pase familiar" se muestra como pantalla de carga cada vez que se entra con el link.
  if (loading || !ticketLoadingDone) {
    return <VoterLoading />;
  }

  if (!state) {
    return <VoterError error={error} />;
  }

  const separatedPostulations = state.phase !== 'nominations';
  const mainQuestions = separatedPostulations
    ? state.questions.filter((question) => question.type !== 'open')
    : state.questions;
  const pendingQuestions = mainQuestions.filter(
    (question) => question.canVote || question.canNominate,
  );
  const answeredQuestions = state.questions.filter(
    (question) => question.myVote || question.myNomination,
  );
  const postulationQuestions = state.questions.filter((question) => question.type === 'open');
  const postulationPending = postulationQuestions.filter((question) => question.canVote);
  const currentPostulationPending = postulationPending[0] ?? null;
  const postulationVoted = postulationQuestions.filter((question) => Boolean(question.myVote)).length;
  const postulationAnswered = postulationQuestions.filter(
    (question) => Boolean(question.myVote) || Boolean(question.myNomination),
  );
  const postulationPercent =
    postulationQuestions.length > 0
      ? Math.min(
          100,
          Math.round(
            ((postulationQuestions.length - postulationPending.length) /
              postulationQuestions.length) *
              100,
          ),
        )
      : 100;
  const showPostulationsPage = isPostulationsPage && separatedPostulations;
  const unreadNotifications = state.notifications.filter((notification) => !notification.readAt);
  const latestUnread: NotificationView | undefined = unreadNotifications[0];
  const pendingCount = pendingQuestions.length;
  const answeredCount = answeredQuestions.length;
  const currentPending = pendingQuestions[0] ?? null;
  const copy = headerCopy(state.phase);
  const deadline = getDeadlineForPhase(state.phase);
  const completionPercent =
    state.requiredActions > 0
      ? Math.min(100, Math.round((state.completedActions / state.requiredActions) * 100))
      : 100;
  const closingDate = SCHEDULE_LABELS.finalEnd.replace(', ', ' a las ');
  const reminderBanner = latestUnread ? (
    <div className="reminder-banner" role="status">
      <span className="reminder-banner__icon" aria-hidden="true">
        <Megaphone size={18} />
      </span>
      <div className="reminder-banner__text">
        <span className="reminder-banner__eyebrow">
          Aviso de {latestUnread.createdBy} · {formatShortDateTime(latestUnread.createdAt)}
        </span>
        <p>{latestUnread.message}</p>
      </div>
      <button
        type="button"
        className="btn btn--small btn--outline"
        onClick={() => void markNotificationsRead([latestUnread.id])}
      >
        Entendido
      </button>
    </div>
  ) : null;

  function completionTitle(): string {
    if (state!.phase === 'nominations') return '¡Papeleta completa por ahora!';
    if (state!.phase === 'final') {
      return postulationPending.length > 0
        ? 'Quedan postulaciones por votar'
        : '¡Ya no tienes nada pendiente!';
    }
    return 'Las votaciones cerraron';
  }

  function completionText(): string {
    if (state!.phase === 'nominations') {
      return 'Ya registraste todas tus respuestas de esta etapa. Del 24 al 29 de diciembre vuelve al link general, elige tu nombre y vota por los finalistas de las preguntas abiertas.';
    }
    if (state!.phase === 'final') {
      if (postulationPending.length > 0) {
        return 'Las categorías de voto directo ya cerraron. Entra a «Votar por postulaciones» para elegir tus respuestas favoritas.';
      }
      return 'Registraste todas tus respuestas. Puedes consultarlas en «Mis respuestas»; ya no se pueden editar.';
    }
    return 'Gracias por participar en los Family Awards 2026. Si registraste respuestas, puedes consultarlas en «Mis respuestas».';
  }

  return (
    <div className="voter-page">
      <header className="site-header">
        <div className="container site-header__inner">
          <Logo variant="light" compact />
          <div className="site-header__right">
            {state.canAccessAdmin ? (
              <Link
                to={`/admin?access=${encodeURIComponent(token ?? '')}`}
                className="header-admin-link"
              >
                <ShieldCheck size={16} aria-hidden="true" />
                <span>Panel de admin</span>
              </Link>
            ) : null}
            <div className="notif" ref={notifRef}>
              <button
                type="button"
                className="icon-btn notif__button"
                aria-label={
                  unreadNotifications.length > 0
                    ? `Notificaciones, ${unreadNotifications.length} sin leer`
                    : 'Notificaciones'
                }
                aria-haspopup="dialog"
                aria-expanded={notifOpen}
                onClick={() => setNotifOpen((open) => !open)}
              >
                <Bell size={19} aria-hidden="true" />
                {unreadNotifications.length > 0 ? (
                  <span className="notif__badge" aria-hidden="true">
                    {unreadNotifications.length}
                  </span>
                ) : null}
              </button>
              {notifOpen ? (
                <div className="notif-panel" role="dialog" aria-label="Notificaciones">
                  <div className="notif-panel__head">
                    <strong>Notificaciones</strong>
                    {unreadNotifications.length > 0 ? (
                      <button
                        type="button"
                        className="text-btn"
                        onClick={() => void markNotificationsRead(undefined)}
                      >
                        Marcar todas como leídas
                      </button>
                    ) : null}
                  </div>
                  {state.notifications.length === 0 ? (
                    <p className="notif-panel__empty">No tienes avisos por ahora.</p>
                  ) : (
                    <ul className="notif-list">
                      {state.notifications.map((notification) => (
                        <li
                          key={notification.id}
                          className={`notif-item${notification.readAt ? '' : ' is-unread'}`}
                        >
                          <span className="notif-item__dot" aria-hidden="true" />
                          <div className="notif-item__body">
                            <p>{notification.message}</p>
                            <span>{formatShortDateTime(notification.createdAt)}</span>
                          </div>
                          {!notification.readAt ? (
                            <button
                              type="button"
                              className="text-btn text-btn--small"
                              onClick={() => void markNotificationsRead([notification.id])}
                            >
                              Marcar leída
                            </button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="notif-panel__foot">
                    Los administradores envían recordatorios a quienes aún tienen respuestas
                    pendientes.
                  </p>
                </div>
              ) : null}
            </div>
            <button
              type="button"
              className="user-chip user-chip--button"
              onClick={() => setPhotoModalOpen(true)}
              aria-label={`Cambiar foto de perfil de ${state.person.name}`}
              title="Cambiar mi foto de perfil"
            >
              <span className="user-chip__avatar">
                <Avatar
                  name={state.person.name}
                  id={state.person.id}
                  size="sm"
                  photoUrl={state.person.photoUrl}
                />
                <span className="user-chip__camera" aria-hidden="true">
                  <Camera size={10} />
                </span>
              </span>
              <span className="user-chip__name">{state.person.name}</span>
            </button>
          </div>
        </div>
      </header>

      {!isVotePage && !isPostulationsPage ? (
      <section className="voter-hero">
        <Snowfall density="dense" />
        <HangingOrnaments count={3} />
        <div className="container voter-hero__inner">
          <div className="voter-hero__grid">
            <div className="voter-hero__copy">
              <h1 className="sr-only">Resumen de tu papeleta</h1>
              <div className="hero-eyebrow-row">
                <PhasePill phase={state.phase} tone="light" />
              </div>
              <p className="voter-hero__lead">
                Hola, {state.person.name}. La familia ya está votando: elige a tus favoritos, deja tu
                versión de los hechos y que gane quien tenga más testigos. Todo cierra el{' '}
                {closingDate}.
              </p>
              {deadline && copy.countdownLabel ? (
                <Countdown
                  targetIso={deadline}
                  serverTimeIso={state.serverTime}
                  label={copy.countdownLabel}
                  tone="light"
                  onExpire={handleExpire}
                />
              ) : null}
            </div>

            <aside className="ballot-card ballot-card--slim ballot-card--profile" aria-label="Resumen de tu papeleta">
              <div className="ballot-profile">
                <span className="ballot-profile__avatar">
                  <Avatar
                    name={state.person.name}
                    id={state.person.id}
                    size="xl"
                    photoUrl={state.person.photoUrl}
                  />
                </span>
                <div className="ballot-profile__copy">
                  <div className="ballot-profile__block ballot-profile__block--photo">
                    <span className="ballot-profile__eyebrow">Tu foto de perfil</span>
                    <button
                      type="button"
                      className="btn btn--small btn--soft ballot-profile__upload"
                      onClick={() => setPhotoModalOpen(true)}
                    >
                      <Camera size={15} aria-hidden="true" />
                      {state.person.photoUrl ? 'Cambiar foto' : 'Subir foto'}
                    </button>
                  </div>

                  <div className="ballot-profile__block ballot-profile__block--identity">
                    <strong className="ballot-profile__name">{state.person.name}</strong>
                    {!editingAlias ? (
                      <div className="ballot-profile__alias-row">
                        {state.person.alias ? (
                          <span
                            className="ballot-profile__alias"
                            title={`Alias: ${state.person.alias}`}
                          >
                            {state.person.alias}
                          </span>
                        ) : null}
                        <button
                          type="button"
                          className="ballot-profile__alias-edit"
                          onClick={() => {
                            setAliasDraft(state.person.alias ?? '');
                            setAliasError(null);
                            setEditingAlias(true);
                          }}
                          aria-label={state.person.alias ? 'Editar alias' : 'Agregar alias'}
                          title={state.person.alias ? 'Editar alias' : 'Agregar alias'}
                        >
                          <Pencil size={12} aria-hidden="true" />
                          <span>{state.person.alias ? 'Editar alias' : 'Agregar alias'}</span>
                        </button>
                      </div>
                    ) : (
                      <form className="ballot-profile__alias-form" onSubmit={handleSaveAlias} noValidate>
                        <label className="sr-only" htmlFor="profile-alias">
                          Alias
                        </label>
                        <input
                          id="profile-alias"
                          className="ballot-profile__alias-input"
                          type="text"
                          value={aliasDraft}
                          onChange={(event) => {
                            setAliasDraft(event.target.value);
                            if (aliasError) setAliasError(null);
                          }}
                          maxLength={ALIAS_MAX_LENGTH}
                          placeholder="Escribe tu alias…"
                          autoComplete="off"
                          autoFocus
                        />
                        <button
                          type="submit"
                          className="ballot-profile__alias-btn"
                          disabled={savingAlias}
                          aria-label="Guardar alias"
                          title="Guardar alias"
                        >
                          {savingAlias ? (
                            <LoaderCircle size={14} className="spin" aria-hidden="true" />
                          ) : (
                            <Check size={14} aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          className="ballot-profile__alias-btn ballot-profile__alias-btn--cancel"
                          onClick={() => {
                            setEditingAlias(false);
                            setAliasError(null);
                          }}
                          disabled={savingAlias}
                          aria-label="Cancelar alias"
                          title="Cancelar"
                        >
                          <X size={14} aria-hidden="true" />
                        </button>
                      </form>
                    )}
                    {aliasError ? (
                      <p className="form-error ballot-profile__alias-error" role="alert">
                        {aliasError}
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>
              <div className="ballot-card__row">
                <span className="ballot-card__eyebrow">Tu papeleta</span>
                {pendingCount > 0 ? (
                  <button
                    type="button"
                    className="btn btn--primary ballot-card__cta"
                    onClick={() => {
                      setFilter('pending');
                      navigate(`/v/${token}/votar`);
                    }}
                  >
                    {answeredCount > 0 ? 'Continuar mi papeleta' : 'Empezar a votar'}
                    <ArrowRight size={17} aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn--primary ballot-card__cta"
                    onClick={() => {
                      setFilter(answeredCount > 0 ? 'mine' : 'pending');
                      navigate(`/v/${token}/votar`);
                    }}
                  >
                    {answeredCount > 0 ? 'Ver mis respuestas' : 'Abrir mi papeleta'}
                    <ArrowRight size={17} aria-hidden="true" />
                  </button>
                )}
              </div>
              {separatedPostulations ? (
                <div className="ballot-card__row ballot-card__row--postulations">
                  <span className="ballot-card__eyebrow">Postulaciones</span>
                  <button
                    type="button"
                    className="btn ballot-card__cta ballot-card__postulations-btn"
                    onClick={() => {
                      setFilter('pending');
                      navigate(`/v/${token}/postulaciones`);
                    }}
                  >
                    {postulationPending.length > 0 ? 'Votar' : 'Ver mis votos'}
                    <ArrowRight size={17} aria-hidden="true" />
                  </button>
                </div>
              ) : null}
            </aside>
          </div>
        </div>
      </section>
      ) : null}

      {isVotePage ? (
      <main className="voter-main voter-main--vote">
        <section className="ballot ballot--page container" aria-labelledby="ballot-title">
          <div className="ballot-back-row">
            <Link to={`/v/${token}`} className="ballot-back">
              <ArrowLeft size={16} aria-hidden="true" />
              Volver a mi papeleta
            </Link>
          </div>
          {reminderBanner}

          <div className="ballot__head">
            <div className="ballot__intro">
              <span className="section-eyebrow">
                {state.questions.length} categorías · {PEOPLE.length} nominados
              </span>
              <h2 id="ballot-title" className="section-title">
                Tu papeleta
              </h2>
              <p className="section-lead">
                {state.phase === 'nominations'
                  ? 'Elige a tu favorito en las categorías de voto directo y escribe tu respuesta en las tres preguntas abiertas.'
                  : state.phase === 'final'
                    ? 'Las categorías de voto directo ya cerraron. Las postulaciones se votan en su propia pantalla y aún puedes enviar tu mensaje final.'
                    : 'Las votaciones terminaron. Aquí puedes consultar lo que registraste; ya no se pueden hacer cambios.'}
              </p>
            </div>
            <div className="ballot__tools">
              <div className="filter-tabs" role="group" aria-label="Filtrar preguntas">
                <button
                  type="button"
                  className={`filter-tab${filter === 'pending' ? ' is-active' : ''}`}
                  aria-pressed={filter === 'pending'}
                  onClick={() => setFilter('pending')}
                >
                  Por votar <span>{pendingCount}</span>
                </button>
                <button
                  type="button"
                  className={`filter-tab${filter === 'mine' ? ' is-active' : ''}`}
                  aria-pressed={filter === 'mine'}
                  onClick={() => setFilter('mine')}
                >
                  Mis respuestas <span>{answeredCount}</span>
                </button>
                <button
                  type="button"
                  className="filter-tab filter-tab--action"
                  onClick={() => {
                    void refresh('manual').then((next) => {
                      if (next) toast.info('Papeleta actualizada.');
                    });
                  }}
                  disabled={refreshing}
                  aria-label="Actualizar papeleta"
                >
                  <RefreshCw size={15} className={refreshing ? 'spin' : undefined} aria-hidden="true" />
                  {refreshing ? 'Actualizando…' : 'Actualizar'}
                </button>
              </div>
              {state.phase === 'final' ? (
                <Link
                  to={`/v/${token}/postulaciones`}
                  className="btn btn--small ballot-card__postulations-btn ballot-postulations-btn"
                >
                  {postulationPending.length > 0
                    ? `Votar por postulaciones (${postulationPending.length})`
                    : 'Ver postulaciones'}
                  <ArrowRight size={15} aria-hidden="true" />
                </Link>
              ) : null}
            </div>
          </div>

          {filter === 'pending' && pendingCount === 0 ? (
            <div className="ballot-empty ballot-empty--celebrate">
              <span className="ballot-empty__icon" aria-hidden="true">
                {state.phase === 'closed' ? <Lock size={26} /> : <PartyPopper size={26} />}
              </span>
              <h3>{completionTitle()}</h3>
              <p>{completionText()}</p>
              <div className="ballot-empty__actions">
                {state.phase === 'final' && postulationPending.length > 0 ? (
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => {
                      setFilter('pending');
                      navigate(`/v/${token}/postulaciones`);
                    }}
                  >
                    Votar por postulaciones
                    <ArrowRight size={16} aria-hidden="true" />
                  </button>
                ) : null}
                {answeredCount > 0 ? (
                  <button type="button" className="btn btn--primary" onClick={() => setFilter('mine')}>
                    Ver mis respuestas
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          {filter === 'mine' && answeredCount === 0 ? (
            <div className="ballot-empty">
              <span className="ballot-empty__icon" aria-hidden="true">
                <MessageSquareText size={26} />
              </span>
              <h3>Aún no tienes respuestas registradas</h3>
              <p>
                Cuando envíes tu primer voto o postulación aparecerá aquí para que puedas consultarlo
                cuando quieras. Recuerda que, una vez confirmado, no se puede editar.
              </p>
              <div className="ballot-empty__actions">
                {pendingCount > 0 ? (
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => setFilter('pending')}
                  >
                    Ir a votar
                    <ArrowRight size={16} aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          {filter === 'pending' && currentPending ? (
            <div className="vote-flow">
              <div className="vote-flow__meta">
                <span className="vote-flow__eyebrow">
                  Pregunta {currentPending.number} de {state.questions.length}
                </span>
                <span className="vote-flow__remaining">{pendingCount} por responder</span>
              </div>
              <div
                className="vote-flow__bar"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={completionPercent}
                aria-label="Avance de tu papeleta"
              >
                <span style={{ width: `${completionPercent}%` }} />
              </div>
              {showTransition ? null : (
                <div key={currentPending.id} className="vote-flow__stage">
                  {currentPending.type === 'message' ? (
                    <SurpriseMessageStage
                      key={`${currentPending.id}-surprise`}
                      question={currentPending}
                      phase={state.phase}
                      onNominate={handleNominate}
                      onVote={handleVote}
                    />
                  ) : (
                    <QuestionCard
                      index={0}
                      question={currentPending}
                      phase={state.phase}
                      onNominate={handleNominate}
                      onVote={handleVote}
                    />
                  )}
                </div>
              )}
            </div>
          ) : null}

          {groupedQuestions.length > 0 ? (
            <div className="category-groups">
              {groupedQuestions.map((group) => {
                const CategoryIcon = CATEGORY_ICONS[group.category];
                const headingId = categoryAnchor(group.category);
                return (
                  <section key={group.category} className="category-group" aria-labelledby={headingId}>
                    <header className="category-header">
                      <span className="category-header__icon" aria-hidden="true">
                        <CategoryIcon size={17} />
                      </span>
                      <h3 id={headingId} className="category-header__title">
                        {group.category}
                      </h3>
                      <span className="category-header__line" aria-hidden="true" />
                      <span className="category-header__count">
                        {group.questions.length} {group.questions.length === 1 ? 'pregunta' : 'preguntas'}
                      </span>
                    </header>
                    <div className="question-stack">
                      {group.questions.map((question: VoterQuestionView, index: number) => (
                        <Fragment key={`${filter}-${question.id}`}>
                          {index > 0 ? (
                            <div
                              className="question-connector"
                              aria-hidden="true"
                              style={
                                {
                                  '--connector-delay': `${Math.min(index, 5) * 70 + 110}ms`,
                                  '--connector-rotate': `${((question.number * 37) % 28) - 14}deg`,
                                } as CSSProperties
                              }
                            >
                              <span className="question-connector__line" />
                              <span className="question-connector__dot">
                                <Sparkles size={11} />
                              </span>
                              <span className="question-connector__line" />
                            </div>
                          ) : null}
                          <QuestionCard
                            index={index}
                            question={question}
                            phase={state.phase}
                            readOnly
                            onNominate={handleNominate}
                            onVote={handleVote}
                          />
                        </Fragment>
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>
          ) : null}

          <aside className="privacy-note">
            <ShieldCheck size={18} aria-hidden="true" />
            <p>
              <strong>Tus respuestas son privadas para los demás votantes.</strong> Solo tú puedes ver
              lo que votaste y escribiste. Los Admins pueden consultar los resultados y mensajes para
              administrar la votación.
            </p>
          </aside>
        </section>
      </main>
      ) : showPostulationsPage ? (
        <main className="voter-main voter-main--vote">
          <section
            className="ballot ballot--page container"
            aria-labelledby="postulations-title"
          >
            <div className="ballot-back-row">
              <Link to={`/v/${token}`} className="ballot-back">
                <ArrowLeft size={16} aria-hidden="true" />
                Volver a mi papeleta
              </Link>
            </div>
            {reminderBanner}

            <div className="ballot__head">
              <div className="ballot__intro">
                <h2 id="postulations-title" className="section-title">
                  Votar por postulaciones
                </h2>
                <p className="section-lead">
                  Elige una respuesta en cada pregunta abierta. Puedes votar por una postulación
                  tuya o de otra persona.
                </p>
              </div>
              <div className="ballot__tools">
                <div className="filter-tabs" role="group" aria-label="Filtrar postulaciones">
                  <button
                    type="button"
                    className={`filter-tab${filter === 'pending' ? ' is-active' : ''}`}
                    aria-pressed={filter === 'pending'}
                    onClick={() => setFilter('pending')}
                  >
                    Por votar <span>{postulationPending.length}</span>
                  </button>
                  <button
                    type="button"
                    className={`filter-tab${filter === 'mine' ? ' is-active' : ''}`}
                    aria-pressed={filter === 'mine'}
                    onClick={() => setFilter('mine')}
                  >
                    Mis respuestas <span>{postulationQuestions.length}</span>
                  </button>
                  <button
                    type="button"
                    className="filter-tab filter-tab--action"
                    onClick={() => {
                      void refresh('manual').then((next) => {
                        if (next) toast.info('Postulaciones actualizadas.');
                      });
                    }}
                    disabled={refreshing}
                    aria-label="Actualizar postulaciones"
                  >
                    <RefreshCw
                      size={15}
                      className={refreshing ? 'spin' : undefined}
                      aria-hidden="true"
                    />
                    {refreshing ? 'Actualizando…' : 'Actualizar'}
                  </button>
                </div>
              </div>
            </div>

            {filter === 'pending' && postulationPending.length === 0 ? (
              <div className="ballot-empty ballot-empty--celebrate">
                <span className="ballot-empty__icon" aria-hidden="true">
                  {state.phase === 'closed' ? <Lock size={26} /> : <CheckCheck size={26} />}
                </span>
                <h3>
                  {state.phase === 'closed'
                    ? 'Las votaciones cerraron'
                    : '¡Ya votaste por todas las postulaciones!'}
                </h3>
                <p>
                  {state.phase === 'closed'
                    ? 'Estas son las respuestas que registraste en las preguntas abiertas.'
                    : 'Tus votos finales quedaron registrados. Puedes consultarlos en «Mis respuestas».'}
                </p>
                <div className="ballot-empty__actions">
                  {postulationAnswered.length > 0 ? (
                    <button
                      type="button"
                      className="btn btn--primary"
                      onClick={() => setFilter('mine')}
                    >
                      Ver mis respuestas
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}

            {filter === 'pending' && currentPostulationPending ? (
              <div className="vote-flow">
                <div className="vote-flow__meta">
                  <span className="vote-flow__eyebrow">
                    Postulación {postulationVoted} de {postulationQuestions.length}
                  </span>
                  <span className="vote-flow__remaining">
                    {postulationPending.length} por votar
                  </span>
                </div>
                <div
                  className="vote-flow__bar"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={postulationPercent}
                  aria-label="Avance de postulaciones"
                >
                  <span style={{ width: `${postulationPercent}%` }} />
                </div>
                {showTransition ? null : (
                  <div key={currentPostulationPending.id} className="vote-flow__stage">
                    <QuestionCard
                      key={`postulacion-${currentPostulationPending.id}`}
                      index={0}
                      question={currentPostulationPending}
                      phase={state.phase}
                      onNominate={handleNominate}
                      onVote={handleVote}
                    />
                  </div>
                )}
              </div>
            ) : null}

            {filter === 'mine' ? (
              <div className="postulations-list">
                <div className="vote-flow__meta">
                  <span className="vote-flow__eyebrow">Tus respuestas en preguntas abiertas</span>
                  <span className="vote-flow__remaining">
                    {postulationQuestions.length} preguntas
                  </span>
                </div>
                {postulationQuestions.map((question, index) => (
                  <QuestionCard
                    key={`postulacion-voto-${question.id}`}
                    index={index}
                    question={question}
                    phase={state.phase}
                    readOnly
                    onNominate={handleNominate}
                    onVote={handleVote}
                  />
                ))}
              </div>
            ) : null}

            <aside className="privacy-note">
              <ShieldCheck size={18} aria-hidden="true" />
              <p>
                <strong>Tus respuestas son privadas para los demás votantes.</strong> Solo tú puedes
                ver lo que votaste y escribiste. Los Admins pueden consultar los resultados y mensajes
                para administrar la votación.
              </p>
            </aside>
          </section>
        </main>
      ) : (
        <main className="voter-main voter-main--summary">
          <section className="rules-strip rules-strip--single container" aria-label="Fechas clave">
            <div className="rule-card">
              <span className="rule-card__icon rule-card__icon--gold" aria-hidden="true">
                <CalendarDays size={18} />
              </span>
              <div>
                <strong>Fechas clave</strong>
                <p>Postulaciones hasta el 23 dic. Votación final del 24 al 29 dic.</p>
              </div>
            </div>
          </section>
          {latestUnread ? (
            <div className="container summary-reminder">{reminderBanner}</div>
          ) : null}
        </main>
      )}

      <footer className="site-footer">
        <div className="container site-footer__inner">
          <span className="site-footer__copyright">
            © 2026 {APP_NAME} · Votaciones en línea
          </span>
          {showBackToTop ? (
            <button
              type="button"
              className="site-footer__top"
              aria-label="Volver arriba"
              title="Volver arriba"
              onClick={() => {
                const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
              }}
            >
              <ArrowUp size={18} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </footer>

      {token ? (
        <ProfilePhotoModal
          open={photoModalOpen}
          onClose={() => setPhotoModalOpen(false)}
          token={token}
          person={state.person}
          onUpdated={() => refresh('silent')}
        />
      ) : null}

      {showTransition ? (
        <QuestionTransition
          nextCategory={
            isPostulationsPage ? currentPostulationPending?.category : currentPending?.category
          }
          nextNumber={
            isPostulationsPage ? currentPostulationPending?.number : currentPending?.number
          }
          totalQuestions={state.questions.length}
          stepLabel={
            isPostulationsPage
              ? `Postulación ${postulationVoted} de ${postulationQuestions.length}`
              : undefined
          }
        />
      ) : null}
    </div>
  );
}

function VoterLoading() {
  return (
    <div className="voter-loading">
      <Snowfall density="dense" />
      <HangingOrnaments count={3} />
      <header className="voter-loading__nav">
        <Logo variant="light" />
      </header>
      <main className="voter-loading__stage" role="status" aria-live="polite">
        <LoadingMascots />
        <AwardsTicket loading />
        <div className="voter-loading__status">
          <span className="voter-loading__spinner" aria-hidden="true">
            <LoaderCircle size={19} className="spin" />
          </span>
          <div>
            <strong>Preparando tu papeleta…</strong>
            <p>Estamos verificando tu acceso y contando tus categorías. Solo toma un momento.</p>
          </div>
        </div>
      </main>
      <p className="voter-loading__foot">Tus respuestas son privadas · {APP_NAME}</p>
    </div>
  );
}

function VoterError({ error }: { error: ApiError | null }) {
  const isInvalidLink = error?.status === 401;
  const title = isInvalidLink
    ? 'Este acceso no es válido'
    : error?.code === 'API_NOT_CONFIGURED'
      ? 'La aplicación aún no está conectada'
      : 'No pudimos abrir tu papeleta';
  const message = isInvalidLink
    ? 'Vuelve al link general y elige tu nombre de nuevo. Si el problema sigue, pídeselo a un admin.'
    : error?.message ??
      'Ocurrió un problema al cargar tu información. Inténtalo de nuevo en unos minutos.';

  return (
    <div className="state-screen state-screen--dark">
      <Snowfall density="normal" />
      <HangingOrnaments count={2} />
      <header className="state-screen__nav">
        <Logo variant="light" compact />
      </header>
      <div className="state-screen__body">
        <div className="state-card state-card--error" role="alert">
          <span className="state-card__icon state-card__icon--alert" aria-hidden="true">
            <X size={24} />
          </span>
          <span className="eyebrow eyebrow--gold">Family Awards 2026</span>
          <h1>{title}</h1>
          <p>{message}</p>
          {isInvalidLink ? (
            <p className="state-card__hint">
              Tip: entra al link general <code>/v</code> y elige tu nombre para abrir tu papeleta.
            </p>
          ) : null}
          <div className="state-card__actions">
            <Link to="/" className="btn btn--primary">
              Volver al inicio
            </Link>
            {!isInvalidLink ? (
              <button type="button" className="btn btn--soft" onClick={() => window.location.reload()}>
                <RefreshCw size={16} aria-hidden="true" />
                Reintentar
              </button>
            ) : null}
          </div>
        </div>
      </div>
      <footer className="state-screen__footer">
        <CheckCheck size={15} aria-hidden="true" /> {APP_NAME} · Votaciones familiares
      </footer>
    </div>
  );
}
