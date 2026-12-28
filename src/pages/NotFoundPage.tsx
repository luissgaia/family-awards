import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { HangingOrnaments } from '../components/HangingOrnaments';
import { Logo } from '../components/Logo';
import { Snowfall } from '../components/Snowfall';

export function NotFoundPage() {
  return (
    <div className="state-screen state-screen--dark">
      <Snowfall density="normal" />
      <HangingOrnaments count={2} />
      <header className="state-screen__nav">
        <Logo variant="light" compact />
      </header>
      <div className="state-screen__body">
        <div className="state-card" role="main">
          <span className="state-card__icon" aria-hidden="true">
            <Compass size={24} />
          </span>
          <span className="eyebrow eyebrow--gold">Error 404</span>
          <h1>Esta página se perdió en la nieve</h1>
          <p>
            La dirección que abriste no existe o cambió. Si buscabas tu papeleta, entra con el link
            personal que te compartió un admin.
          </p>
          <div className="state-card__actions">
            <Link to="/" className="btn btn--primary">
              <ArrowLeft size={16} aria-hidden="true" />
              Volver al inicio
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
