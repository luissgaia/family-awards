import { Link } from 'react-router-dom';
import { Lock, Sparkles, TreePine, Users } from 'lucide-react';
import { APP_NAME, APP_TAGLINE } from '../../shared/brand';
import { HangingOrnaments } from '../components/HangingOrnaments';
import { Logo } from '../components/Logo';
import { NamePicker } from '../components/NamePicker';
import { Snowfall } from '../components/Snowfall';

export function LandingPage() {
  return (
    <div className="landing">
      <Snowfall density="dense" />
      <div className="landing__glow landing__glow--gold" aria-hidden="true" />
      <div className="landing__glow landing__glow--berry" aria-hidden="true" />
      <HangingOrnaments count={3} />

      <header className="landing-nav container">
        <Logo variant="light" markOnly />
      </header>

      <main className="landing-main container">
        <div className="landing-hero">
          <div className="landing-hero__copy">
            <span className="eyebrow eyebrow--gold">
              <Sparkles size={15} aria-hidden="true" />
              Edición 2026
            </span>
            <h1 className="landing-title">
              Family <em>Awards</em>
              <span className="landing-title__year">2026</span>
            </h1>
            <p className="landing-lead">
              {APP_TAGLINE}. Quince categorías, diez nominados y una sola noche para repartir la fama
              (y la vergüenza).
            </p>
            <p className="landing-sub">
              Elige tu nombre para abrir tu papeleta: vota una sola vez por pregunta, postula tus
              mejores anécdotas y vuelve del 24 al 29 de diciembre para la votación final. La
              premiación será el 31 de diciembre.
              <TreePine className="landing-sub__tree" size={17} aria-hidden="true" />
            </p>

            <div className="access-card">
              <div className="access-card__head">
                <span className="access-card__icon" aria-hidden="true">
                  <Users size={20} />
                </span>
                <div>
                  <strong>Elige tu nombre</strong>
                  <p>Busca tu nombre en la lista para abrir tu papeleta.</p>
                </div>
              </div>
              <NamePicker variant="landing" />
              <p className="access-card__help">
                ¿No encuentras tu nombre? Pídeselo a un admin.
              </p>
            </div>
          </div>
        </div>
      </main>

      <footer className="landing-footer container">
        <span>© 2026 {APP_NAME} · Votaciones en línea</span>
        <Link to="/admin" className="landing-footer__admin">
          <Lock size={14} aria-hidden="true" />
          Admin
        </Link>
      </footer>
    </div>
  );
}
