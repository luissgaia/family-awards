import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bell,
  Check,
  CheckCheck,
  CircleAlert,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Info,
  Link2,
  LoaderCircle,
  Lock,
  Megaphone,
  MessageCircle,
  Presentation,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Star,
  Trophy,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import { APP_NAME } from '../../shared/brand';
import { TEXT_LIMITS } from '../../shared/questions';
import { phaseLabel } from '../../shared/schedule';
import { countCharacters, normalizeFreeText } from '../../shared/text';
import type {
  AdminLoginResponse,
  AdminOverview,
  AdminPersonStatus,
  AdminResultsResponse,
  Phase,
  SendReminderResponse,
} from '../../shared/types';
import { Avatar } from '../components/Avatar';
import { AdminPresentation } from '../components/AdminPresentation';
import { AdminPresentationImages } from '../components/AdminPresentationImages';
import { HangingOrnaments } from '../components/HangingOrnaments';
import { Logo } from '../components/Logo';
import { Modal } from '../components/Modal';
import { PhasePill } from '../components/PhasePill';
import { Snowfall } from '../components/Snowfall';
import { useToast } from '../hooks/useToast';
import { ApiError, api } from '../lib/api';
import { copyText } from '../lib/clipboard';
import { SCHEDULE_LABELS, formatRelativeActivity, formatShortDateTime } from '../lib/format';

const SESSION_KEY = 'family_awards_admin_session';

type ReminderTarget = { mode: 'bulk' } | { mode: 'single'; person: AdminPersonStatus };
type AdminView = 'participation' | 'links';
type StatusFilter = 'all' | 'pending' | 'completed';

function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function AdminFooter() {
  const [showBackToTop, setShowBackToTop] = useState(false);

  useEffect(() => {
    function updateBackToTop() {
      const scrollableHeight = document.documentElement.scrollHeight - window.innerHeight;
      const threshold = Math.min(220, Math.max(60, scrollableHeight * 0.25));
      setShowBackToTop(scrollableHeight > 80 && window.scrollY > threshold);
    }

    updateBackToTop();
    window.addEventListener('scroll', updateBackToTop, { passive: true });
    window.addEventListener('resize', updateBackToTop);
    const observer = new ResizeObserver(updateBackToTop);
    observer.observe(document.body);
    return () => {
      window.removeEventListener('scroll', updateBackToTop);
      window.removeEventListener('resize', updateBackToTop);
      observer.disconnect();
    };
  }, []);

  return (
    <footer className="site-footer">
      <div className="container site-footer__inner">
        <span className="site-footer__copyright">© 2026 {APP_NAME} · Votaciones en línea</span>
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
  );
}

function AdminAliasBadge({ alias }: { alias: string | null }) {
  if (!alias) return null;
  return (
    <span className="admin-alias-badge" title={`Alias: ${alias}`}>
      {alias}
    </span>
  );
}

function ResultWinnerStar({ half }: { half: boolean }) {
  return (
    <span
      className={`result-winner-star${half ? ' result-winner-star--half' : ' result-winner-star--full'}`}
      role="img"
      aria-label={half ? 'Empate: media estrella' : 'Ganadora: estrella dorada'}
      title={half ? 'Empate: media estrella' : 'Opción con más respuestas'}
      data-winner={half ? 'half' : 'full'}
    >
      <Star size={18} className="result-winner-star__base" aria-hidden="true" />
      <span className="result-winner-star__clip" aria-hidden="true">
        <Star size={18} className="result-winner-star__fill" fill="currentColor" aria-hidden="true" />
      </span>
    </span>
  );
}

interface StoredSession {
  token: string;
  expiresAt: string;
  name: string;
}

function readInitialAdminState(): { session: StoredSession | null; notice: string | null } {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return { session: null, notice: null };
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (
      typeof parsed.token !== 'string' ||
      typeof parsed.expiresAt !== 'string' ||
      typeof parsed.name !== 'string'
    ) {
      return { session: null, notice: null };
    }
    if (Date.parse(parsed.expiresAt) <= Date.now()) {
      sessionStorage.removeItem(SESSION_KEY);
      return {
        session: null,
        notice: 'Tu sesión expiró. Vuelve a iniciar sesión para continuar.',
      };
    }
    return {
      session: { token: parsed.token, expiresAt: parsed.expiresAt, name: parsed.name },
      notice: null,
    };
  } catch {
    return { session: null, notice: null };
  }
}

function storeAdminSession(login: AdminLoginResponse): void {
  try {
    sessionStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ token: login.token, expiresAt: login.expiresAt, name: login.name }),
    );
  } catch {
    // Si sessionStorage no está disponible, la sesión vive solo en memoria.
  }
}

function clearStoredAdminSession(): void {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Sin almacenamiento disponible.
  }
}

function buildVoterUrl(path: string): string {
  return `${window.location.origin}${path}`;
}

function defaultReminderMessage(phase: Phase, adminName: string): string {
  if (phase === 'nominations') {
    return `🎄 ${adminName} te recuerda que aún tienes respuestas pendientes en ${APP_NAME}. Entra con el link general, elige tu nombre y contesta antes del 23 de diciembre.`;
  }
  return `🎄 ${adminName} te recuerda que aún tienes votos pendientes en ${APP_NAME}. Las votaciones finales cierran el 29 de diciembre.`;
}

function buildWhatsAppUrl(
  personName: string,
  voterUrl: string,
  phase: Phase,
  adminName: string,
): string | null {
  if (phase === 'closed') return null;
  const text =
    phase === 'nominations'
      ? `🎄 ¡Hola, ${personName}! ${adminName} te recuerda que tienes respuestas pendientes en ${APP_NAME}. Entra con el link general, elige tu nombre y contesta antes del 23 de diciembre: ${voterUrl}`
      : `🎄 ¡Hola, ${personName}! ${adminName} te recuerda que tienes votos pendientes en ${APP_NAME}. Las votaciones finales cierran el 29 de diciembre: ${voterUrl}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

function phaseDescription(phase: Phase): string {
  if (phase === 'nominations') {
    return `Postulaciones abiertas hasta el ${SCHEDULE_LABELS.nominationsClose}. Las preguntas abiertas se votan del 24 al 29 de diciembre.`;
  }
  if (phase === 'final') {
    return `Votación final abierta hasta el ${SCHEDULE_LABELS.finalEnd}. Las preguntas abiertas ya usan las postulaciones recibidas como opciones.`;
  }
  return `Las votaciones cerraron el ${SCHEDULE_LABELS.finalEnd}. Los recordatorios están desactivados.`;
}

function statusBadge(person: AdminPersonStatus): { label: string; tone: 'done' | 'pending' | 'idle' } {
  if (person.completed) return { label: 'Al corriente', tone: 'done' };
  if (person.started) return { label: 'Pendiente', tone: 'pending' };
  return { label: 'Sin empezar', tone: 'idle' };
}

export function AdminPage() {
  const [initialState] = useState(readInitialAdminState);
  const [session, setSession] = useState<StoredSession | null>(initialState.session);
  const [notice, setNotice] = useState<string | null>(initialState.notice);
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const normalizedPath = pathname.replace(/\/+$/, '');
  const isResultsRoute = normalizedPath === '/admin/resultados';
  const isPresentationReviewRoute = normalizedPath === '/admin/presentacion';
  const isPresentationModeRoute = normalizedPath === '/admin/presentacion/presentar';
  const accessToken = searchParams.get('access');
  const [exchanging, setExchanging] = useState(() => Boolean(accessToken) && session === null);

  // Los accesos de Admins (?access=<token>) abren el panel sin contraseña.
  useEffect(() => {
    if (!accessToken) return undefined;
    if (session) {
      navigate('/admin', { replace: true });
      return undefined;
    }

    let cancelled = false;
    setExchanging(true);
    api
      .adminLoginWithLink(accessToken)
      .then((login) => {
        if (cancelled) return;
        storeAdminSession(login);
        setNotice(null);
        setSession({ token: login.token, expiresAt: login.expiresAt, name: login.name });
      })
      .catch((caught) => {
        if (cancelled) return;
        const message =
          caught instanceof ApiError && (caught.code === 'NOT_ADMIN' || caught.status === 401)
            ? 'Ese acceso no tiene permisos de administrador.'
            : caught instanceof Error
              ? caught.message
              : 'No pudimos validar tu link de administrador.';
        setNotice(message);
      })
      .finally(() => {
        if (cancelled) return;
        setExchanging(false);
        navigate('/admin', { replace: true });
      });

    return () => {
      cancelled = true;
    };
  }, [accessToken, session, navigate]);

  const handleLoggedIn = useCallback((login: AdminLoginResponse) => {
    storeAdminSession(login);
    setNotice(null);
    setSession({ token: login.token, expiresAt: login.expiresAt, name: login.name });
  }, []);

  const handleLogout = useCallback((message?: string) => {
    clearStoredAdminSession();
    setSession(null);
    setNotice(message ?? null);
  }, []);

  const handleExpired = useCallback(() => {
    handleLogout('Tu sesión expiró. Vuelve a iniciar sesión para continuar.');
  }, [handleLogout]);

  if (!session) {
    if (exchanging) return <AdminExchangeScreen />;
    return <AdminLogin onLoggedIn={handleLoggedIn} notice={notice} />;
  }

  if (isResultsRoute) {
    return (
      <AdminResults
        token={session.token}
        onLogout={() => handleLogout('Sesión cerrada.')}
        onExpired={handleExpired}
      />
    );
  }

  if (isPresentationModeRoute) {
    return (
      <AdminPresentation
        token={session.token}
        onClose={() => navigate('/admin')}
        onExpired={handleExpired}
      />
    );
  }

  if (isPresentationReviewRoute) {
    return (
      <AdminPresentationReviewPage
        token={session.token}
        onLogout={() => handleLogout('Sesión cerrada.')}
        onExpired={handleExpired}
      />
    );
  }

  return (
    <AdminDashboard
      token={session.token}
      onLogout={() => handleLogout('Sesión cerrada.')}
      onExpired={handleExpired}
    />
  );
}

function AdminExchangeScreen() {
  return (
    <div className="admin-login">
      <div className="admin-login__shell admin-login__shell--single">
        <main className="admin-login__main">
          <div className="login-card login-card--status" role="status" aria-live="polite">
            <span className="login-card__icon" aria-hidden="true">
              <LoaderCircle size={22} className="spin" />
            </span>
            <span className="eyebrow eyebrow--berry">{APP_NAME}</span>
            <h2>Validando tu acceso…</h2>
            <p className="login-card__lead">
              Estamos reconociendo tu acceso de administrador.
            </p>
          </div>
        </main>
      </div>
      <AdminFooter />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Login                                                               */
/* ------------------------------------------------------------------ */

function AdminLogin({
  onLoggedIn,
  notice,
}: {
  onLoggedIn: (login: AdminLoginResponse) => void;
  notice: string | null;
}) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    if (password.length === 0) {
      setError('Escribe la contraseña de administrador.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const login = await api.adminLogin(password);
      onLoggedIn(login);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : 'No pudimos iniciar sesión. Inténtalo de nuevo.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="admin-login">
      <div className="admin-login__shell">
        <aside className="admin-login__aside">
          <Snowfall density="dense" />
          <HangingOrnaments count={2} />
          <div className="admin-login__aside-inner">
            <Logo variant="light" />
            <div className="admin-login__pitch">
              <span className="eyebrow eyebrow--gold">Solo administración</span>
              <h1>
                Hola, Admins.
                <br />
                <em>Todo bajo control.</em>
              </h1>
              <p>
                Desde aquí ven quién ya contestó y pueden enviar recordatorios a quienes faltan. Las
                respuestas de los demás nunca se muestran.
              </p>
            </div>
            <ul className="admin-login__points">
              <li>
                <span>
                  <Users size={17} aria-hidden="true" />
                </span>
                <div>
                  <strong>Participación en vivo</strong>
                  <p>Quién va al corriente, quién falta y cuándo fue su última actividad.</p>
                </div>
              </li>
              <li>
                <span>
                  <Bell size={17} aria-hidden="true" />
                </span>
                <div>
                  <strong>Recordatorios con un clic</strong>
                  <p>Avisos dentro de la app y mensajes listos para WhatsApp.</p>
                </div>
              </li>
              <li>
                <span>
                  <Link2 size={17} aria-hidden="true" />
                </span>
                <div>
                  <strong>Un link general</strong>
                  <p>Comparte un solo link; cada persona elige su nombre al entrar.</p>
                </div>
              </li>
            </ul>
          </div>
        </aside>

        <main className="admin-login__main">
          <form className="login-card" onSubmit={handleSubmit} noValidate>
            <span className="login-card__icon" aria-hidden="true">
              <Lock size={22} />
            </span>
            <span className="eyebrow eyebrow--berry">{APP_NAME}</span>
            <h2>Entrar al panel</h2>
            <p className="login-card__lead">
              Escribe la contraseña maestra de administrador para ver la participación de la familia.
            </p>

            {notice ? (
              <div className="form-notice" role="status">
                <Info size={16} aria-hidden="true" />
                <span>{notice}</span>
              </div>
            ) : null}

            <label htmlFor="admin-password" className="field-label">
              Contraseña de administrador
            </label>
            <div className={`password-field${error ? ' has-error' : ''}`}>
              <input
                id="admin-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                autoFocus
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (error) setError(null);
                }}
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'admin-password-error' : undefined}
                placeholder="Tu contraseña secreta"
              />
              <button
                type="button"
                className="password-field__toggle"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                aria-pressed={showPassword}
              >
                {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
              </button>
            </div>

            {error ? (
              <p id="admin-password-error" className="form-error" role="alert">
                <CircleAlert size={16} aria-hidden="true" />
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              className="btn btn--primary btn--block login-card__submit"
              disabled={submitting || password.length === 0}
            >
              {submitting ? <LoaderCircle size={17} className="spin" aria-hidden="true" /> : null}
              {submitting ? 'Entrando…' : 'Entrar al panel'}
              {!submitting ? <ArrowRight size={17} aria-hidden="true" /> : null}
            </button>

            <div className="login-card__foot">
              <ShieldCheck size={15} aria-hidden="true" />
              <span>
                Acceso exclusivo de Admins. La sesión se cierra al cerrar esta pestaña. También
                pueden entrar desde su nombre (eligiéndolo en el link general) con el botón «Panel de admin».
              </span>
            </div>
            <Link to="/" className="login-card__back">
              <ArrowLeft size={15} aria-hidden="true" />
              Volver al inicio
            </Link>
          </form>
        </main>
      </div>
      <AdminFooter />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Dashboard                                                           */
/* ------------------------------------------------------------------ */

function AdminHeader({
  onLogout,
  active,
}: {
  onLogout: () => void;
  active?: 'avance' | 'resultados';
}) {
  return (
    <>
      <header className="site-header admin-header">
        <div className="container site-header__inner">
          <Logo variant="light" compact />
          <div className="site-header__right">
            <nav className="admin-header-nav" aria-label="Secciones de administración">
              <Link
                to="/admin"
                className={`admin-header-nav__link${active === 'avance' ? ' is-active' : ''}`}
                aria-current={active === 'avance' ? 'page' : undefined}
              >
                <Users size={15} aria-hidden="true" />
                <span>Avance</span>
              </Link>
              <Link
                to="/admin/resultados"
                className={`admin-header-nav__link${active === 'resultados' ? ' is-active' : ''}`}
                aria-current={active === 'resultados' ? 'page' : undefined}
              >
                <Trophy size={15} aria-hidden="true" />
                <span>Resultados</span>
              </Link>
            </nav>
            <Link to="/" className="header-admin-link">
              <ExternalLink size={15} aria-hidden="true" />
              <span>Ir al inicio</span>
            </Link>
          </div>
        </div>
      </header>
      <div className="container admin-session-bar">
        <a
          href="/admin"
          className="admin-session-bar__link"
          onClick={(event) => {
            event.preventDefault();
            onLogout();
          }}
        >
          Salir
        </a>
      </div>
    </>
  );
}

function AdminPresentationReviewPage({
  token,
  onLogout,
  onExpired,
}: {
  token: string;
  onLogout: () => void;
  onExpired: () => void;
}) {
  return (
    <div className="admin-page">
      <AdminHeader onLogout={onLogout} />
      <main className="admin-main container admin-presentation-review">
        <div className="admin-presentation-review__top">
          <nav className="admin-breadcrumb" aria-label="Miga de pan">
            <Link to="/admin" className="admin-breadcrumb__link">
              <ArrowLeft size={14} aria-hidden="true" />
              Panel de administración
            </Link>
            <span className="admin-breadcrumb__sep" aria-hidden="true">
              /
            </span>
            <span className="admin-breadcrumb__current" aria-current="page">
              Presentación
            </span>
          </nav>
          <Link
            to="/admin/presentacion/presentar"
            className="btn btn--primary btn--small"
          >
            <Presentation size={15} aria-hidden="true" />
            Iniciar presentación
          </Link>
        </div>
        <AdminPresentationImages token={token} onExpired={onExpired} />
      </main>
      <AdminFooter />
    </div>
  );
}

function AdminDashboard({
  token,
  onLogout,
  onExpired,
}: {
  token: string;
  onLogout: () => void;
  onExpired: () => void;
}) {
  const toast = useToast();
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [genericPath, setGenericPath] = useState('/v');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [view, setView] = useState<AdminView>('participation');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [participantQuery, setParticipantQuery] = useState('');
  const [reminderTarget, setReminderTarget] = useState<ReminderTarget | null>(null);
  const [photoPerson, setPhotoPerson] = useState<AdminPersonStatus | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copiedTimerRef = useRef<number | null>(null);

  const load = useCallback(
    async (mode: 'initial' | 'quiet' | 'manual' = 'quiet'): Promise<boolean> => {
      if (mode === 'initial') setLoading(true);
      if (mode === 'manual') setRefreshing(true);
      try {
        const [nextOverview, nextLinks] = await Promise.all([
          api.adminOverview(token),
          api.adminLinks(token),
        ]);
        setOverview(nextOverview);
        setGenericPath(nextLinks.path);
        setLoadError(null);
        return true;
      } catch (caught) {
        if (caught instanceof ApiError && caught.status === 401) {
          onExpired();
          return false;
        }
        const message =
          caught instanceof Error ? caught.message : 'No pudimos cargar el panel. Inténtalo de nuevo.';
        if (mode === 'initial') setLoadError(message);
        else if (mode === 'manual') toast.error(message);
        return false;
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, onExpired, toast],
  );

  useEffect(() => {
    void load('initial');
    const interval = window.setInterval(() => {
      void load('quiet');
    }, 45_000);
    const handleFocus = () => {
      void load('quiet');
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') void load('quiet');
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [load]);

  useEffect(
    () => () => {
      if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
    },
    [],
  );

  const handleCopy = useCallback(
    async (id: string, text: string, successMessage: string) => {
      const copied = await copyText(text);
      if (!copied) {
        toast.error('No pudimos copiar al portapapeles. Selecciona el texto y cópialo manualmente.');
        return;
      }
      setCopiedId(id);
      if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = window.setTimeout(() => setCopiedId(null), 1800);
      toast.success(successMessage);
    },
    [toast],
  );

  const handleReminderSent = useCallback(
    async (result: SendReminderResponse) => {
      setReminderTarget(null);
      if (result.sentCount > 0) {
        toast.success(
          `Recordatorio enviado a ${result.sentCount} ${result.sentCount === 1 ? 'persona' : 'personas'}.`,
        );
      } else {
        toast.info('No se envió el recordatorio: esas personas ya están al corriente.');
      }
      await load('quiet');
    },
    [load, toast],
  );

  if (loading && !overview) {
    return (
      <div className="admin-page">
        <AdminHeader onLogout={onLogout} active="avance" />
        <main className="admin-main container">
          <div className="admin-state" role="status" aria-live="polite">
            <LoaderCircle size={28} className="spin" aria-hidden="true" />
            <h2>Cargando el panel…</h2>
            <p>Estamos reuniendo la participación de la familia.</p>
          </div>
        </main>
        <AdminFooter />
      </div>
    );
  }

  if (!overview) {
    return (
      <div className="admin-page">
        <AdminHeader onLogout={onLogout} active="avance" />
        <main className="admin-main container">
          <div className="admin-state admin-state--error" role="alert">
            <span className="admin-state__icon" aria-hidden="true">
              <CircleAlert size={26} />
            </span>
            <h2>No pudimos cargar el panel</h2>
            <p>{loadError ?? 'Ocurrió un problema de conexión. Inténtalo de nuevo.'}</p>
            <div className="admin-state__actions">
              <button type="button" className="btn btn--primary" onClick={() => void load('initial')}>
                <RefreshCw size={16} aria-hidden="true" />
                Reintentar
              </button>
              <button type="button" className="btn btn--ghost" onClick={onLogout}>
                Cerrar sesión
              </button>
            </div>
          </div>
        </main>
        <AdminFooter />
      </div>
    );
  }

  const { stats, phase, people } = overview;
  const adminName = overview.admin.name;
  const pendingPeople = people.filter((person) => person.pending);
  const completedPeople = people.filter((person) => person.completed);
  const statusPeople =
    statusFilter === 'pending'
      ? pendingPeople
      : statusFilter === 'completed'
        ? completedPeople
        : people;
  const normalizedParticipantQuery = normalizeSearch(participantQuery);
  const filteredPeople = normalizedParticipantQuery
    ? statusPeople.filter((person) =>
        normalizeSearch(person.name).includes(normalizedParticipantQuery),
      )
    : statusPeople;
  const phaseClosed = phase === 'closed';
  const canRemind = pendingPeople.length > 0 && !phaseClosed;
  const genericUrl = buildVoterUrl(genericPath);

  return (
    <div className="admin-page">
      <AdminHeader onLogout={onLogout} active="avance" />
      <main className="admin-main container">
        <div className="admin-intro">
          <div>
            <span className="eyebrow eyebrow--berry">Panel de administración</span>
            <h1 className="admin-title">Hola, {adminName}</h1>
            <p className="admin-lead">
              Así va la familia en los Family Awards 2026. Consulta quién ya contestó, comparte el
              link general y envía recordatorios a quienes faltan.
            </p>
          </div>
          <div className="admin-intro__meta">
            <PhasePill phase={phase} tone="dark" />
            <span className="admin-updated">Actualizado {formatShortDateTime(overview.serverTime)}</span>
            <Link
              to="/admin/presentacion/presentar"
              className="btn btn--primary btn--small admin-presentation-button"
              title={
                phaseClosed
                  ? undefined
                  : 'Vista previa: los nominados, votos y ganadores aún pueden cambiar'
              }
            >
              <Presentation size={15} aria-hidden="true" />
              Ver presentación
            </Link>
            <button
              type="button"
              className="btn btn--quiet btn--small"
              onClick={() => void load('manual')}
              disabled={refreshing}
            >
              <RefreshCw size={15} className={refreshing ? 'spin' : undefined} aria-hidden="true" />
              {refreshing ? 'Actualizando…' : 'Actualizar'}
            </button>
          </div>
        </div>

        <div className={`admin-phase-note admin-phase-note--${phase}`}>
          <Info size={17} aria-hidden="true" />
          <p>
            <strong>{phaseLabel(phase)}.</strong> {phaseDescription(phase)}
          </p>
        </div>

        <section className="admin-stats" aria-label="Resumen de participación">
          <div className="stat-card stat-card--green">
            <div className="stat-card__top">
              <span className="stat-card__icon" aria-hidden="true">
                <CheckCheck size={19} />
              </span>
              <span className="stat-card__tag">Al corriente</span>
            </div>
            <div className="stat-card__value">
              {stats.completed}
              <small>/{stats.total}</small>
            </div>
            <p>Ya contestaron todo lo que corresponde a esta etapa.</p>
          </div>
          <div className="stat-card stat-card--gold">
            <div className="stat-card__top">
              <span className="stat-card__icon" aria-hidden="true">
                <Clock size={19} />
              </span>
              <span className="stat-card__tag">Pendientes</span>
            </div>
            <div className="stat-card__value">{stats.pending}</div>
            <p>Personas a las que aún se les puede recordar.</p>
          </div>
          <div className="stat-card stat-card--berry">
            <div className="stat-card__top">
              <span className="stat-card__icon" aria-hidden="true">
                <UserRound size={19} />
              </span>
              <span className="stat-card__tag">Sin empezar</span>
            </div>
            <div className="stat-card__value">{stats.notStarted}</div>
            <p>Aún no registran ninguna respuesta.</p>
          </div>
          <div className="stat-card stat-card--cream">
            <div className="stat-card__top">
              <span className="stat-card__icon" aria-hidden="true">
                <Trophy size={19} />
              </span>
              <span className="stat-card__tag">Avance general</span>
            </div>
            <div className="stat-card__value">{stats.completionPercent}%</div>
            <div
              className="stat-card__bar"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={stats.completionPercent}
              aria-label="Porcentaje de personas al corriente"
            >
              <span style={{ width: `${stats.completionPercent}%` }} />
            </div>
            <p>
              {stats.completed} de {stats.total} personas al corriente.
            </p>
          </div>
        </section>

        <div className="admin-tabs" role="group" aria-label="Secciones del panel">
          <button
            type="button"
            className={`admin-tab${view === 'participation' ? ' is-active' : ''}`}
            aria-pressed={view === 'participation'}
            onClick={() => setView('participation')}
          >
            <Users size={17} aria-hidden="true" />
            Participación
            <span className="admin-tab__count">
              {stats.completed}/{stats.total}
            </span>
          </button>
          <button
            type="button"
            className={`admin-tab${view === 'links' ? ' is-active' : ''}`}
            aria-pressed={view === 'links'}
            onClick={() => setView('links')}
          >
            <Link2 size={17} aria-hidden="true" />
            Link general
            <span className="admin-tab__count">1</span>
          </button>
          <Link to="/admin/presentacion" className="admin-tab">
            <Presentation size={17} aria-hidden="true" />
            Presentación
          </Link>
        </div>

        {view === 'participation' ? (
          <section className="admin-section" aria-label="Participación de la familia">
            <div className="admin-privacy">
              <ShieldCheck size={18} aria-hidden="true" />
              <p>
                <strong>Solo participación.</strong> Aquí ves quién ha contestado, su avance y su
                última actividad. Las respuestas, textos, votos y mensajes se consultan aparte en
                «Resultados».
              </p>
            </div>

            <div className="admin-toolbar">
              <div className="admin-toolbar__filters">
                <div className="filter-tabs filter-tabs--admin" role="group" aria-label="Filtrar personas">
                  <button
                    type="button"
                    className={`filter-tab${statusFilter === 'all' ? ' is-active' : ''}`}
                    aria-pressed={statusFilter === 'all'}
                    onClick={() => setStatusFilter('all')}
                  >
                    Todos <span>{people.length}</span>
                  </button>
                  <button
                    type="button"
                    className={`filter-tab${statusFilter === 'pending' ? ' is-active' : ''}`}
                    aria-pressed={statusFilter === 'pending'}
                    onClick={() => setStatusFilter('pending')}
                  >
                    Pendientes <span>{pendingPeople.length}</span>
                  </button>
                  <button
                    type="button"
                    className={`filter-tab${statusFilter === 'completed' ? ' is-active' : ''}`}
                    aria-pressed={statusFilter === 'completed'}
                    onClick={() => setStatusFilter('completed')}
                  >
                    Al corriente <span>{completedPeople.length}</span>
                  </button>
                </div>
                <div className="admin-search">
                  <Search size={16} aria-hidden="true" />
                  <input
                    type="search"
                    value={participantQuery}
                    onChange={(event) => setParticipantQuery(event.target.value)}
                    placeholder="Buscar persona…"
                    aria-label="Buscar persona en participación"
                  />
                  {participantQuery ? (
                    <button
                      type="button"
                      className="admin-search__clear"
                      onClick={() => setParticipantQuery('')}
                      aria-label="Limpiar búsqueda de participación"
                    >
                      <X size={14} aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </div>
              <div className="admin-toolbar__actions">
                <button
                  type="button"
                  className="btn btn--primary"
                  disabled={!canRemind}
                  title={
                    phaseClosed
                      ? 'Las votaciones ya cerraron.'
                      : pendingPeople.length === 0
                        ? 'Todos están al corriente.'
                        : 'Enviar un aviso dentro de la app a quienes faltan.'
                  }
                  onClick={() => setReminderTarget({ mode: 'bulk' })}
                >
                  <Megaphone size={17} aria-hidden="true" />
                  Enviar recordatorio
                  {pendingPeople.length > 0 ? (
                    <span className="btn__count">{pendingPeople.length}</span>
                  ) : null}
                </button>
              </div>
            </div>

            {phaseClosed ? (
              <p className="admin-inline-note">
                <Lock size={15} aria-hidden="true" />
                Las votaciones cerraron; los recordatorios y envíos por WhatsApp están desactivados.
              </p>
            ) : null}

            <div className="admin-table-card">
              <table className="people-table">
                <thead>
                  <tr>
                    <th scope="col">Persona</th>
                    <th scope="col">Estado</th>
                    <th scope="col">Avance</th>
                    <th scope="col">Última actividad</th>
                    <th scope="col">Último recordatorio</th>
                    <th scope="col">
                      <span className="sr-only">Acciones</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPeople.map((person) => {
                    const badge = statusBadge(person);
                    const voterUrl = genericUrl;
                    const percent =
                      person.requiredActions > 0
                        ? Math.min(100, Math.round((person.answeredActions / person.requiredActions) * 100))
                        : 0;
                    const whatsappUrl =
                      person.pending && voterUrl
                        ? buildWhatsAppUrl(person.name, voterUrl, phase, adminName)
                        : null;
                    return (
                      <tr key={person.id} data-person-id={person.id}>
                        <td data-label="Persona">
                          <div className="person-cell">
                            {person.photoUrl ? (
                              <button
                                type="button"
                                className="person-cell__photo-btn"
                                onClick={() => setPhotoPerson(person)}
                                aria-label={`Ver foto de perfil de ${person.name} en grande`}
                                title="Ver foto en grande"
                              >
                                <Avatar
                                  name={person.name}
                                  id={person.id}
                                  size="sm"
                                  photoUrl={person.photoUrl}
                                />
                                <span className="person-cell__photo-zoom" aria-hidden="true">
                                  <Eye size={11} />
                                </span>
                              </button>
                            ) : (
                              <Avatar
                                name={person.name}
                                id={person.id}
                                size="sm"
                                photoUrl={person.photoUrl}
                              />
                            )}
                            <div>
                              <span className="person-cell__name-row">
                                <strong>{person.name}</strong>
                                <AdminAliasBadge alias={person.alias} />
                                {person.id === 'luis' ? (
                                  <span className="person-cell__tag">Admin</span>
                                ) : null}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td data-label="Estado">
                          <span className={`status-badge status-badge--${badge.tone}`}>
                            {badge.tone === 'done' ? <Check size={12} aria-hidden="true" /> : null}
                            {badge.label}
                          </span>
                        </td>
                        <td data-label="Avance">
                          <div className="person-progress" title={`${person.answeredActions} de ${person.requiredActions} respuestas`}>
                            <div className="mini-progress" aria-hidden="true">
                              <span style={{ width: `${percent}%` }} />
                            </div>
                            <span className="person-progress__text">
                              {person.answeredActions}/{person.requiredActions}
                            </span>
                          </div>
                        </td>
                        <td data-label="Última actividad">
                          <span className="table-muted">
                            {person.lastActivityAt
                              ? formatRelativeActivity(person.lastActivityAt, overview.serverTime)
                              : 'Sin actividad'}
                          </span>
                        </td>
                        <td data-label="Último recordatorio">
                          <span className="table-muted">
                            {person.lastNotifiedAt
                              ? formatRelativeActivity(person.lastNotifiedAt, overview.serverTime)
                              : '—'}
                          </span>
                        </td>
                        <td data-label="Acciones">
                          <div className="row-actions">
                            <button
                              type="button"
                              className={`icon-btn icon-btn--bordered${copiedId === person.id ? ' is-copied' : ''}`}
                              onClick={() => void handleCopy(person.id, voterUrl, 'Link general copiado.')}
                              aria-label={`Copiar link general para ${person.name}`}
                              title="Copiar link general"
                            >
                              {copiedId === person.id ? (
                                <Check size={17} aria-hidden="true" />
                              ) : (
                                <Copy size={17} aria-hidden="true" />
                              )}
                            </button>
                            {whatsappUrl ? (
                              <a
                                className="icon-btn icon-btn--bordered icon-btn--wa"
                                href={whatsappUrl}
                                target="_blank"
                                rel="noreferrer"
                                aria-label={`Recordar por WhatsApp a ${person.name}`}
                                title="Recordar por WhatsApp"
                              >
                                <MessageCircle size={17} aria-hidden="true" />
                              </a>
                            ) : null}
                            {person.pending && !phaseClosed ? (
                              <button
                                type="button"
                                className="icon-btn icon-btn--bordered icon-btn--bell"
                                onClick={() => setReminderTarget({ mode: 'single', person })}
                                aria-label={`Enviar recordatorio en la app a ${person.name}`}
                                title="Enviar recordatorio en la app"
                              >
                                <Bell size={17} aria-hidden="true" />
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {filteredPeople.length === 0 ? (
                <div className="admin-table-empty">
                  <CheckCheck size={22} aria-hidden="true" />
                  <p>
                    {participantQuery.trim()
                      ? `No hay personas que coincidan con «${participantQuery.trim()}».`
                      : statusFilter === 'pending'
                        ? '¡Todos están al corriente! No hay personas pendientes.'
                        : statusFilter === 'completed'
                          ? 'Todavía no hay personas al corriente en esta etapa.'
                          : 'No hay personas para mostrar.'}
                  </p>
                </div>
              ) : null}
            </div>
          </section>
        ) : null}

        {view === 'links' ? (
          <section className="admin-section" aria-label="Link general">
            <div className="admin-links-head">
              <div className="admin-privacy">
                <ShieldCheck size={18} aria-hidden="true" />
                <p>
                  <strong>Un solo link para toda la familia.</strong> Compártelo con todos: al abrirlo
                  cada persona elige su nombre de la lista y entra a su papeleta. Ya no hay links
                  individuales por persona.
                </p>
              </div>
              <button
                type="button"
                className="btn btn--soft"
                onClick={() => void handleCopy('general', genericUrl, 'Link general copiado.')}
              >
                {copiedId === 'general' ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                {copiedId === 'general' ? 'Link copiado' : 'Copiar link general'}
              </button>
            </div>

            <div className="admin-links-note">
              <Info size={15} aria-hidden="true" />
              <p>
                El link general es permanente mientras no cambies la URL de la app. Los botones de
                WhatsApp abren la conversación con el mensaje y el link general ya escritos para que
                solo elijas el contacto.
              </p>
            </div>

            <div className="link-card link-general-card">
              <div className="link-card__head">
                <span className="link-card__icon" aria-hidden="true">
                  <Link2 size={20} />
                </span>
                <div className="link-card__title">
                  <strong>Link general</strong>
                  <span className="table-muted">Cada persona elige su nombre al entrar</span>
                </div>
              </div>
              <code className="link-card__url" title={genericUrl}>
                {genericUrl}
              </code>
              <div className="link-card__actions">
                <button
                  type="button"
                  className="btn btn--small btn--soft"
                  onClick={() => void handleCopy('general-card', genericUrl, 'Link general copiado.')}
                >
                  {copiedId === 'general-card' ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                  {copiedId === 'general-card' ? 'Copiado' : 'Copiar link'}
                </button>
                <a
                  className="btn btn--small btn--ghost"
                  href={genericPath}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLink size={15} aria-hidden="true" />
                  Abrir
                </a>
              </div>
            </div>
          </section>
        ) : null}
      </main>
      <AdminFooter />

      {photoPerson?.photoUrl ? (
        <Modal
          open
          onClose={() => setPhotoPerson(null)}
          titleId="admin-photo-viewer-title"
          className="admin-photo-modal"
        >
          <div className="admin-photo-modal__head">
            <Avatar
              name={photoPerson.name}
              id={photoPerson.id}
              size="md"
              photoUrl={photoPerson.photoUrl}
            />
            <div>
              <span className="section-eyebrow">Foto de perfil</span>
              <div className="admin-photo-modal__name-row">
                <h2 id="admin-photo-viewer-title">{photoPerson.name}</h2>
                <AdminAliasBadge alias={photoPerson.alias} />
              </div>
            </div>
          </div>
          <img
            className="admin-photo-modal__img"
            src={photoPerson.photoUrl}
            alt={`Foto de perfil de ${photoPerson.name}`}
          />
          <div className="modal__actions">
            <button type="button" className="btn btn--ghost" onClick={() => setPhotoPerson(null)}>
              Cerrar
            </button>
          </div>
        </Modal>
      ) : null}

      {reminderTarget ? (
        <ReminderModal
          token={token}
          target={reminderTarget}
          pendingPeople={pendingPeople}
          phase={phase}
          adminName={adminName}
          onClose={() => setReminderTarget(null)}
          onSent={handleReminderSent}
          onExpired={onExpired}
          onPhotoClick={(person) => setPhotoPerson(person)}
        />
      ) : null}

    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Resultados                                                          */
/* ------------------------------------------------------------------ */

type ResultsTab = 'choice' | 'open' | 'messages';

function AdminResults({
  token,
  onLogout,
  onExpired,
}: {
  token: string;
  onLogout: () => void;
  onExpired: () => void;
}) {
  const toast = useToast();
  const [results, setResults] = useState<AdminResultsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<ResultsTab>('choice');

  const load = useCallback(
    async (mode: 'initial' | 'quiet' | 'manual' = 'quiet'): Promise<boolean> => {
      if (mode === 'initial') setLoading(true);
      if (mode === 'manual') setRefreshing(true);
      try {
        const next = await api.adminResults(token);
        setResults(next);
        setLoadError(null);
        return true;
      } catch (caught) {
        if (caught instanceof ApiError && caught.status === 401) {
          onExpired();
          return false;
        }
        const message =
          caught instanceof Error
            ? caught.message
            : 'No pudimos cargar los resultados. Inténtalo de nuevo.';
        if (mode === 'initial') setLoadError(message);
        else if (mode === 'manual') toast.error(message);
        return false;
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, onExpired, toast],
  );

  useEffect(() => {
    void load('initial');
    const interval = window.setInterval(() => {
      void load('quiet');
    }, 45_000);
    const handleFocus = () => {
      void load('quiet');
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') void load('quiet');
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [load]);

  if (loading && !results) {
    return (
      <div className="admin-page">
        <AdminHeader onLogout={onLogout} active="resultados" />
        <main className="admin-main container">
          <div className="admin-state" role="status" aria-live="polite">
            <LoaderCircle size={28} className="spin" aria-hidden="true" />
            <h2>Cargando resultados…</h2>
            <p>Estamos reuniendo los votos y respuestas de la familia.</p>
          </div>
        </main>
        <AdminFooter />
      </div>
    );
  }

  if (!results) {
    return (
      <div className="admin-page">
        <AdminHeader onLogout={onLogout} active="resultados" />
        <main className="admin-main container">
          <div className="admin-state admin-state--error" role="alert">
            <span className="admin-state__icon" aria-hidden="true">
              <CircleAlert size={26} />
            </span>
            <h2>No pudimos cargar los resultados</h2>
            <p>{loadError ?? 'Ocurrió un problema de conexión. Inténtalo de nuevo.'}</p>
            <div className="admin-state__actions">
              <button type="button" className="btn btn--primary" onClick={() => void load('initial')}>
                <RefreshCw size={16} aria-hidden="true" />
                Reintentar
              </button>
              <button type="button" className="btn btn--ghost" onClick={onLogout}>
                Cerrar sesión
              </button>
            </div>
          </div>
        </main>
        <AdminFooter />
      </div>
    );
  }

  const { phase, questions, openQuestions, messages } = results;

  return (
    <div className="admin-page">
      <AdminHeader onLogout={onLogout} active="resultados" />
      <main className="admin-main container admin-results">
        <Link to="/admin" className="admin-results__back">
          <ArrowLeft size={16} aria-hidden="true" />
          Volver al panel
        </Link>

        <div className="admin-intro">
          <div>
            <span className="eyebrow eyebrow--berry">Resultados</span>
            <h1 className="admin-title">Resultados de la votación</h1>
            <p className="admin-lead">
              Consulta los votos por opción, las respuestas recibidas en las preguntas abiertas y los
              mensajes finales de la familia.
            </p>
          </div>
          <div className="admin-intro__meta">
            <PhasePill phase={phase} tone="dark" />
            <span className="admin-updated">
              Actualizado {formatShortDateTime(results.serverTime)}
            </span>
            <button
              type="button"
              className="btn btn--quiet btn--small"
              onClick={() => void load('manual')}
              disabled={refreshing}
            >
              <RefreshCw size={15} className={refreshing ? 'spin' : undefined} aria-hidden="true" />
              {refreshing ? 'Actualizando…' : 'Actualizar'}
            </button>
          </div>
        </div>

        <div className="admin-tabs admin-results__tabs" role="tablist" aria-label="Tipos de resultados">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'choice'}
            className={`admin-tab${tab === 'choice' ? ' is-active' : ''}`}
            onClick={() => setTab('choice')}
          >
            <CheckCheck size={17} aria-hidden="true" />
            Preguntas de opción
            <span className="admin-tab__count">{questions.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'open'}
            className={`admin-tab${tab === 'open' ? ' is-active' : ''}`}
            onClick={() => setTab('open')}
          >
            <MessageCircle size={17} aria-hidden="true" />
            Preguntas abiertas
            <span className="admin-tab__count">{openQuestions.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'messages'}
            className={`admin-tab${tab === 'messages' ? ' is-active' : ''}`}
            onClick={() => setTab('messages')}
          >
            <Send size={17} aria-hidden="true" />
            Mensajes finales
            <span className="admin-tab__count">{messages.length}</span>
          </button>
        </div>

        {tab === 'choice' ? (
          <section
            className="admin-section results-section"
            role="tabpanel"
            aria-label="Resultados de preguntas de opción"
          >
            {questions.map((question) => {
              const maxVotes = Math.max(0, ...question.options.map((option) => option.votes));
              const leaderCount =
                maxVotes > 0
                  ? question.options.filter((option) => option.votes === maxVotes).length
                  : 0;
              return (
                <article
                  key={question.id}
                  className="result-card"
                  data-question-id={question.id}
                >
                  <header className="result-card__head">
                    <span className="result-card__number" aria-hidden="true">
                      {String(question.number).padStart(2, '0')}
                    </span>
                    <div className="result-card__heading">
                      <span className="result-card__eyebrow">{question.category}</span>
                      <h2 className="result-card__title">{question.title}</h2>
                    </div>
                    <span className="result-card__total">
                      {question.totalVotes} {question.totalVotes === 1 ? 'voto' : 'votos'}
                    </span>
                  </header>
                  <ul className="result-option-list">
                    {question.options.map((option) => {
                      const percent =
                        question.totalVotes > 0
                          ? Math.round((option.votes / question.totalVotes) * 100)
                          : 0;
                      const isLeading = option.votes > 0 && option.votes === maxVotes;
                      return (
                        <li
                          key={option.id}
                          className={`result-option${isLeading ? ' is-leading' : ''}`}
                          data-option-id={option.id}
                        >
                          <span className="result-option__label">
                            {isLeading ? <ResultWinnerStar half={leaderCount > 1} /> : null}
                            <span>{option.label}</span>
                            <AdminAliasBadge alias={option.alias} />
                          </span>
                          <span className="result-option__bar" aria-hidden="true">
                            <span style={{ width: `${percent}%` }} />
                          </span>
                          <strong className="result-option__votes">{option.votes}</strong>
                        </li>
                      );
                    })}
                  </ul>
                </article>
              );
            })}
          </section>
        ) : null}

        {tab === 'open' ? (
          <section
            className="admin-section results-section"
            role="tabpanel"
            aria-label="Resultados de preguntas abiertas"
          >
            {openQuestions.map((question) => {
              const maxFinalVotes = Math.max(0, ...question.options.map((option) => option.finalVotes));
              const leaderCount =
                maxFinalVotes > 0
                  ? question.options.filter((option) => option.finalVotes === maxFinalVotes).length
                  : 0;
              return (
              <article key={question.id} className="result-card" data-question-id={question.id}>
                <header className="result-card__head">
                  <span className="result-card__number" aria-hidden="true">
                    {String(question.number).padStart(2, '0')}
                  </span>
                  <div className="result-card__heading">
                    <span className="result-card__eyebrow">{question.category}</span>
                    <h2 className="result-card__title">{question.title}</h2>
                  </div>
                  <span className="result-card__total">
                    {question.totalSubmissions}{' '}
                    {question.totalSubmissions === 1 ? 'respuesta' : 'respuestas'}
                  </span>
                </header>
                {question.options.length === 0 ? (
                  <p className="result-empty">Todavía no se recibieron respuestas para esta pregunta.</p>
                ) : (
                  <ul className="open-result-list">
                    {question.options.map((option) => {
                      const isLeading =
                        option.finalVotes > 0 && option.finalVotes === maxFinalVotes;
                      return (
                      <li
                        key={option.optionId}
                        className={`open-result${isLeading ? ' is-leading' : ''}`}
                        data-option-id={option.optionId}
                      >
                        <div className="open-result__top">
                          <div className="open-result__title">
                            {isLeading ? <ResultWinnerStar half={leaderCount > 1} /> : null}
                            <p className="open-result__text">“{option.text}”</p>
                          </div>
                          <span className="open-result__votes">
                            {option.finalVotes}{' '}
                            {option.finalVotes === 1 ? 'voto final' : 'votos finales'}
                          </span>
                        </div>
                      </li>
                      );
                    })}
                  </ul>
                )}
              </article>
              );
            })}
          </section>
        ) : null}

        {tab === 'messages' ? (
          <section
            className="admin-section results-section"
            role="tabpanel"
            aria-label="Mensajes finales"
          >
            <article className="result-card result-card--messages">
              <header className="result-card__head">
                <span
                  className="result-card__number result-card__number--icon"
                  aria-hidden="true"
                >
                  <Send size={17} />
                </span>
                <div className="result-card__heading">
                  <span className="result-card__eyebrow">Sorpresa</span>
                  <h2 className="result-card__title">Un mensaje para el año</h2>
                </div>
                <span className="result-card__total">
                  {messages.length} {messages.length === 1 ? 'mensaje' : 'mensajes'}
                </span>
              </header>
              {messages.length === 0 ? (
                <p className="result-empty">Todavía no hay mensajes escritos.</p>
              ) : (
                <ul className="final-message-list">
                  {messages.map((message) => (
                    <li
                      key={message.personId}
                      className="final-message"
                      data-person-id={message.personId}
                    >
                      <Avatar name={message.personName} id={message.personId} size="sm" />
                      <div className="final-message__body">
                        <div className="final-message__head">
                          <strong className="final-message__name">{message.personName}</strong>
                          <AdminAliasBadge alias={message.alias} />
                          <span className="final-message__time">
                            {formatShortDateTime(message.submittedAt)}
                          </span>
                        </div>
                        <p className="final-message__text">“{message.message}”</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </article>
          </section>
        ) : null}
      </main>
      <AdminFooter />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Modal de recordatorio                                               */
/* ------------------------------------------------------------------ */

function ReminderModal({
  token,
  target,
  pendingPeople,
  phase,
  adminName,
  onClose,
  onSent,
  onExpired,
  onPhotoClick,
}: {
  token: string;
  target: ReminderTarget;
  pendingPeople: AdminPersonStatus[];
  phase: Phase;
  adminName: string;
  onClose: () => void;
  onSent: (result: SendReminderResponse) => void;
  onExpired: () => void;
  onPhotoClick?: (person: AdminPersonStatus) => void;
}) {
  const [message, setMessage] = useState(() => defaultReminderMessage(phase, adminName));
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const recipients = target.mode === 'bulk' ? pendingPeople : [target.person];
  const cleaned = normalizeFreeText(message);
  const charCount = countCharacters(cleaned);
  const tooLong = charCount > TEXT_LIMITS.notificationMax;
  const isEmpty = cleaned.length === 0;
  const canSend = !submitting && !tooLong && !isEmpty && recipients.length > 0;

  function close() {
    if (!submitting) onClose();
  }

  async function handleSend() {
    if (submitting) return;
    if (isEmpty) {
      setError('Escribe un mensaje para enviar.');
      return;
    }
    if (tooLong) {
      setError(`El mensaje no puede superar los ${TEXT_LIMITS.notificationMax} caracteres.`);
      return;
    }
    if (recipients.length === 0) {
      setError('No hay personas pendientes a quienes enviar el recordatorio.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const result = await api.sendReminder(token, {
        ...(target.mode === 'single' ? { personIds: [target.person.id] } : {}),
        message: cleaned,
      });
      onSent(result);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        onExpired();
        return;
      }
      setError(
        caught instanceof Error ? caught.message : 'No pudimos enviar el recordatorio. Inténtalo de nuevo.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal open onClose={close} titleId="reminder-modal-title" dismissible={!submitting} className="reminder-modal">
      <div className="modal__icon modal__icon--note" aria-hidden="true">
        <Megaphone size={22} />
      </div>
      <h2 id="reminder-modal-title" className="modal__title">
        {target.mode === 'single' ? `Recordar a ${target.person.name}` : 'Enviar recordatorio'}
      </h2>
      <p className="modal__text">
        Se enviará un aviso dentro de la app a las personas que aún tienen respuestas pendientes.
        Solo ellas lo verán al entrar con el link general y elegir su nombre.
      </p>

      <div className="reminder-recipients">
        <span className="reminder-recipients__label">
          {recipients.length === 1 ? 'Destinatario' : `Destinatarios (${recipients.length})`}
        </span>
        <div className="reminder-recipients__list">
          {recipients.map((person) => (
            <span key={person.id} className="recipient-chip">
              {person.photoUrl && onPhotoClick ? (
                <button
                  type="button"
                  className="recipient-chip__photo"
                  onClick={() => onPhotoClick(person)}
                  aria-label={`Ver foto de perfil de ${person.name} en grande`}
                  title="Ver foto en grande"
                >
                  <Avatar name={person.name} id={person.id} size="xs" photoUrl={person.photoUrl} />
                </button>
              ) : (
                <Avatar name={person.name} id={person.id} size="xs" photoUrl={person.photoUrl} />
              )}
              <span className="recipient-chip__name">{person.name}</span>
              <AdminAliasBadge alias={person.alias} />
            </span>
          ))}
        </div>
        {target.mode === 'bulk' ? (
          <p className="reminder-recipients__note">
            Quien ya terminó sus respuestas se omite automáticamente, aunque aparezca en la lista.
          </p>
        ) : null}
      </div>

      <label htmlFor="reminder-message" className="field-label">
        Mensaje
      </label>
      <textarea
        id="reminder-message"
        className={`textarea${tooLong ? ' has-error' : ''}`}
        rows={3}
        value={message}
        onChange={(event) => {
          setMessage(event.target.value);
          if (error) setError(null);
        }}
        aria-invalid={tooLong}
        aria-describedby="reminder-message-meta"
        autoFocus
      />
      <div className="nomination-form__meta" id="reminder-message-meta">
        <span>Se muestra como aviso en la papeleta de cada persona.</span>
        <span className={`char-count${tooLong ? ' is-over' : ''}`}>
          {charCount}/{TEXT_LIMITS.notificationMax}
        </span>
      </div>

      {error ? (
        <p className="form-error" role="alert">
          <CircleAlert size={16} aria-hidden="true" />
          {error}
        </p>
      ) : null}

      <div className="modal__actions">
        <button type="button" className="btn btn--ghost" onClick={close} disabled={submitting}>
          Cancelar
        </button>
        <button type="button" className="btn btn--primary" onClick={() => void handleSend()} disabled={!canSend}>
          {submitting ? (
            <LoaderCircle size={16} className="spin" aria-hidden="true" />
          ) : (
            <Send size={16} aria-hidden="true" />
          )}
          {submitting
            ? 'Enviando…'
            : recipients.length === 1
              ? 'Enviar recordatorio'
              : `Enviar a ${recipients.length} pendientes`}
        </button>
      </div>
    </Modal>
  );
}
