import type { Phase } from './types';

export type QuestionType = 'person' | 'open' | 'choice' | 'message';
export type QuestionCategory =
  | 'Personalidad'
  | 'Hábitos'
  | 'Ocurrencias'
  | 'Convivencia'
  | 'Especiales'
  | 'Sorpresa';

export interface ChoiceOption {
  readonly id: string;
  readonly label: string;
}

export interface Question {
  readonly id: string;
  readonly number: number;
  readonly type: QuestionType;
  readonly category: QuestionCategory;
  readonly title: string;
  readonly description: string;
  readonly placeholder?: string;
  /** Opciones fijas para preguntas de tipo `choice` (opcional). */
  readonly choices?: readonly ChoiceOption[];
}

export const QUESTION_CATEGORIES: readonly QuestionCategory[] = [
  'Personalidad',
  'Hábitos',
  'Ocurrencias',
  'Convivencia',
  'Especiales',
  'Sorpresa',
];

/**
 * 15 preguntas en total:
 *  - 11 categorías de voto directo por una de las 10 personas
 *    (4 personalidad, 2 hábitos, 3 ocurrencias y 2 convivencia).
 *  - "La pelea mayor del año", "La gatada del año" y "El acontecimiento del año":
 *    preguntas abiertas de dos fases. Hasta el 23 dic se envía una postulación de
 *    texto libre; del 24 al 29 dic las respuestas recibidas se votan como opciones.
 *  - "Pregunta sorpresa: un mensaje para el año": mensaje libre de una sola vez
 *    (agradecimiento, anécdota, etc.) que se responde hasta el cierre.
 *
 * Para convertir una pregunta especial de abierta a voto directo (o al revés),
 * cambia únicamente su propiedad `type`. El resto de la app se adapta sola.
 */
export const QUESTIONS = [
  {
    id: 'chismoso',
    number: 1,
    type: 'person',
    category: 'Personalidad',
    title: 'El/la más chismoso(a)',
    description: '¿Quién siempre sabe todo antes que los demás?',
  },
  {
    id: 'dramatico',
    number: 2,
    type: 'person',
    category: 'Personalidad',
    title: 'El/la más dramático(a)',
    description: '¿Quién convierte cualquier anécdota en una novela épica?',
  },
  {
    id: 'carcel',
    number: 3,
    type: 'person',
    category: 'Ocurrencias',
    title: 'El/la más probable de terminar en la cárcel por accidente',
    description: '¿Quién tiene más probabilidades de meterse en problemas por un accidente absurdo?',
  },
  {
    id: 'consentido',
    number: 4,
    type: 'person',
    category: 'Personalidad',
    title: 'El/la más consentido(a)',
    description: '¿Quién tiene la manga más ancha y siempre se sale con la suya?',
  },
  {
    id: 'tragon',
    number: 5,
    type: 'person',
    category: 'Hábitos',
    title: 'El/la más tragón(a)',
    description: '¿Quién nunca deja nada en el plato?',
  },
  {
    id: 'impuntual',
    number: 6,
    type: 'person',
    category: 'Hábitos',
    title: 'El/la más impuntual',
    description: '¿Quién siempre llega tarde, aunque diga que ya va en camino?',
  },
  {
    id: 'toxico',
    number: 7,
    type: 'person',
    category: 'Personalidad',
    title: 'El/la más tóxico(a)',
    description: '¿Quién tiene las reacciones más intensas?',
  },
  {
    id: 'oso',
    number: 8,
    type: 'person',
    category: 'Ocurrencias',
    title: 'El/la que más oso hace',
    description: '¿Quién protagoniza las escenas más incómodas y divertidas?',
  },
  {
    id: 'zombi',
    number: 9,
    type: 'person',
    category: 'Ocurrencias',
    title: 'El/la que abandonaría primero a los demás durante un apocalipsis zombi',
    description: '¿Quién saldría corriendo primero si los zombis llegaran a la reunión?',
  },
  {
    id: 'razon',
    number: 10,
    type: 'person',
    category: 'Convivencia',
    title: 'El/la que siempre quiere tener la razón',
    description: '¿Quién no suelta el argumento hasta salirse con la suya?',
  },
  {
    id: 'consejero',
    number: 11,
    type: 'person',
    category: 'Convivencia',
    title: 'El/la más buen(a) consejero(a)',
    description: '¿A quién buscas cuando necesitas un consejo?',
  },
  {
    id: 'pelea',
    number: 12,
    type: 'open',
    category: 'Especiales',
    title: 'La pelea mayor del año',
    description: '¿Quiénes?, ¿Qué pasó?',
    placeholder: 'Ej. Fue entre… y pasó que…',
  },
  {
    id: 'gatada',
    number: 13,
    type: 'open',
    category: 'Especiales',
    title: 'La gatada del año',
    description:
      '¿Quién protagonizó la mayor gatada del año? Escribe el nombre de la persona y cuéntanos qué hizo o qué le hicieron.',
    placeholder: 'Ej. Elena llegó al baile con dos pasteles y…',
  },
  {
    id: 'acontecimiento',
    number: 14,
    type: 'open',
    category: 'Especiales',
    title: 'El acontecimiento del año',
    description: '¿Cuál fue el acontecimiento que marcó el año en la familia? Cuéntanos qué pasó.',
    placeholder: 'Ej. La vez que toda la familia terminó cantando en la madrugada…',
  },
  {
    id: 'mensaje',
    number: 15,
    type: 'message',
    category: 'Sorpresa',
    title: 'Pregunta sorpresa: un mensaje para el año',
    description:
      'Para cerrar, escríbenos lo que quieras recordar de este año: un agradecimiento, una anécdota, unas palabras para la familia o lo que te salga del corazón.',
    placeholder: 'Ej. Gracias por este año, por las risas, por acompañarme…',
  },
] as const satisfies readonly Question[];

export type QuestionId = (typeof QUESTIONS)[number]['id'];

const QUESTIONS_BY_ID = new Map<string, Question>(QUESTIONS.map((question) => [question.id, question]));

export function getQuestion(id: string): Question | undefined {
  return QUESTIONS_BY_ID.get(id);
}

export function isQuestionId(value: unknown): value is QuestionId {
  return typeof value === 'string' && QUESTIONS_BY_ID.has(value);
}

const QUESTION_LIST: readonly Question[] = QUESTIONS;

export const PERSON_QUESTIONS: readonly Question[] = QUESTION_LIST.filter((question) => question.type === 'person');
export const OPEN_QUESTIONS: readonly Question[] = QUESTION_LIST.filter((question) => question.type === 'open');
export const CHOICE_QUESTIONS: readonly Question[] = QUESTION_LIST.filter((question) => question.type === 'choice');
export const MESSAGE_QUESTIONS: readonly Question[] = QUESTION_LIST.filter((question) => question.type === 'message');

/** Preguntas que se responden con un voto directo (personas u opciones fijas). */
export const FIXED_VOTE_QUESTIONS: readonly Question[] = QUESTION_LIST.filter(
  (question) => question.type === 'person' || question.type === 'choice',
);

/**
 * Acciones que se esperan de una persona según la fase vigente:
 *  - Postulaciones: todas las preguntas (11 votos directos + 3 postulaciones
 *    + 1 mensaje sorpresa) = 15.
 *  - Fase final / cierre: únicamente los votos finales posibles (preguntas
 *    abiertas que sí tienen al menos una postulación) + el mensaje sorpresa.
 *    Los votos de opción múltiple y las postulaciones ya no se pueden hacer
 *    después del cierre del primer periodo.
 */
export function requiredActionsForPhase(
  phase: Phase,
  finalizableOpenQuestions: number = OPEN_QUESTIONS.length,
): number {
  if (phase === 'nominations') return QUESTIONS.length;
  const finalizable = Math.max(0, Math.min(OPEN_QUESTIONS.length, finalizableOpenQuestions));
  return finalizable + MESSAGE_QUESTIONS.length;
}

export const TEXT_LIMITS = {
  nominationMin: 3,
  nominationMax: 280,
  messageMin: 3,
  messageMax: 500,
  notificationMax: 200,
} as const;
