import { Sparkles } from 'lucide-react';
import { PEOPLE } from '../../shared/people';
import {
  FIXED_VOTE_QUESTIONS,
  OPEN_QUESTIONS,
  QUESTIONS,
} from '../../shared/questions';
import {
  FINAL_VOTING_END_AT,
  FINAL_VOTING_START_AT,
  NOMINATIONS_CLOSE_AT,
} from '../../shared/schedule';
import { formatShortDate } from '../lib/format';

/**
 * "Pase" de Family Awards. Se usa como pantalla de carga al entrar
 * al elegir un nombre en el link general (y puede mostrarse en cualquier otra vista que lo pida).
 */
export function AwardsTicket({ loading = false }: { loading?: boolean }) {
  const finalStartShort = formatShortDate(FINAL_VOTING_START_AT).replace(/\s+[a-záéíóú]+$/i, '');
  const finalEndShort = formatShortDate(FINAL_VOTING_END_AT);
  const datesLabel = `${formatShortDate(NOMINATIONS_CLOSE_AT)} · ${finalStartShort}–${finalEndShort}`;

  return (
    <div className={`ticket${loading ? ' ticket--loading' : ''}`} aria-label="Pase de Family Awards 2026">
      <div className="ticket__inner">
        <div className="ticket__header">
          <span>Pase</span>
          <span>Edición 2026</span>
        </div>
        <h2 className="ticket__title">
          Una noche.
          <br />
          Quince premios.
          <br />
          <em>Cero piedad.</em>
        </h2>
        <ul className="ticket__facts">
          <li>
            <span>{QUESTIONS.length}</span>
            <small>categorías</small>
          </li>
          <li>
            <span>{PEOPLE.length}</span>
            <small>nominados</small>
          </li>
          <li>
            <span>1</span>
            <small>voto por pregunta</small>
          </li>
        </ul>
        <div className="ticket__perforation" aria-hidden="true" />
        <div className="ticket__foot">
          <span>
            {FIXED_VOTE_QUESTIONS.length} votos directos + {OPEN_QUESTIONS.length} preguntas abiertas
          </span>
          <span>{datesLabel}</span>
        </div>
      </div>
      <span className="ticket__seal" aria-hidden="true">
        <Sparkles size={18} />
      </span>
    </div>
  );
}
