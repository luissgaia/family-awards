import { Link } from 'react-router-dom';
import { ArrowRight, Lock, Sparkles, Users } from 'lucide-react';
import { APP_NAME, APP_TAGLINE } from '../../shared/brand';
import { HangingOrnaments } from '../components/HangingOrnaments';
import { Logo } from '../components/Logo';
import { NamePicker } from '../components/NamePicker';
import { Snowfall } from '../components/Snowfall';

/** Entrada del link general (/v): la persona elige su nombre antes de ver su papeleta. */
export function VoterEntryPage() {
  return (
    <div className="landing voter-entry">
      <Snowfall density="dense" />
      <div className="landing__glow landing__glow--gold" aria-hidden="true" />
      <div className="landing__glow landing__glow--berry" aria-hidden="true" />
      <HangingOrnaments count={3} />

      <header className="landing-nav container">
        <Logo variant="light" />
        <Link to="/admin" className="landing-nav__admin">
          <Lock size={15} aria-hidden="true" />
          Admin
        </Link>
      </header>

      <main className="landing-main container">
        <div className="landing-hero">
          <div className="landing-hero__copy voter-entry__copy">
            <span className="eyebrow eyebrow--gold">
              <Sparkles size={15} aria-hidden="true" />
              Edición 2026
            </span>
            <h1 className="landing-title voter-entry__title">
              ¿Quién va a <em>votar</em>?
            </h1>
            <p className="landing-lead">
              {APP_TAGLINE}. Busca tu nombre y abre tu papeleta personal.
            </p>
            <p className="landing-sub">
              Elige tu nombre para contestar las categorías y dejar tus postulaciones.
            </p>

            <div className="access-card voter-entry__card">
              <div className="access-card__head">
                <span className="access-card__icon" aria-hidden="true">
                  <Users size={20} />
                </span>
                <div>
                  <strong>Elige tu nombre</strong>
                  <p>Busca tu nombre en la lista para abrir tu papeleta.</p>
                </div>
              </div>
              <NamePicker variant="page" autoFocus />
              <p className="access-card__help">
                ¿No encuentras tu nombre? Pídeselo a un admin.
              </p>
            </div>

            <Link to="/" className="voter-entry__back">
              Volver al inicio
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </main>

      <footer className="landing-footer container">
        <span>© 2026 {APP_NAME} · Votaciones en línea</span>
      </footer>
    </div>
  );
}
