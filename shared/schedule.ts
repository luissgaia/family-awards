import type { Phase, ScheduleInfo } from './types';

/**
 * Fechas del evento en hora de México (America/Mexico_City, UTC-6 todo el año).
 *
 * - Postulaciones de preguntas abiertas y votos directos por persona: hasta el 23 de diciembre, 23:59:59.999.
 * - Votación final de preguntas abiertas (entre las respuestas recibidas): del 24 al 29 de diciembre.
 * - Todo cierra el 29 de diciembre a las 23:59:59.999.
 */
export const FINAL_VOTING_START_AT = '2026-12-24T06:00:00.000Z'; // 24 dic 2026, 00:00:00 CST
export const NOMINATIONS_CLOSE_AT = '2026-12-24T05:59:59.999Z'; // 23 dic 2026, 23:59:59.999 CST
export const FINAL_VOTING_END_AT = '2026-12-30T05:59:59.999Z'; // 29 dic 2026, 23:59:59.999 CST

const FINAL_START_MS = Date.parse(FINAL_VOTING_START_AT);
const FINAL_END_MS = Date.parse(FINAL_VOTING_END_AT);

export const SCHEDULE_INFO: ScheduleInfo = {
  eventYear: 2026,
  timezone: 'America/Mexico_City',
  timezoneLabel: 'Hora de México (UTC-6)',
  nominationsCloseAt: NOMINATIONS_CLOSE_AT,
  finalVotingStartAt: FINAL_VOTING_START_AT,
  finalVotingEndAt: FINAL_VOTING_END_AT,
};

export function getPhase(now: Date): Phase {
  const time = now.getTime();
  if (!Number.isFinite(time)) {
    throw new Error('Fecha inválida para calcular la fase.');
  }
  if (time < FINAL_START_MS) return 'nominations';
  if (time <= FINAL_END_MS) return 'final';
  return 'closed';
}

export function getDeadlineForPhase(phase: Phase): string | null {
  if (phase === 'nominations') return NOMINATIONS_CLOSE_AT;
  if (phase === 'final') return FINAL_VOTING_END_AT;
  return null;
}

export function phaseLabel(phase: Phase): string {
  switch (phase) {
    case 'nominations':
      return 'Postulaciones abiertas';
    case 'final':
      return 'Votación final abierta';
    case 'closed':
      return 'Votaciones cerradas';
  }
}
