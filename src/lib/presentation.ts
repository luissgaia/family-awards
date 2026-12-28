import type {
  AdminMessageResult,
  AdminResultsResponse,
} from '../../shared/types';
import type { QuestionCategory } from '../../shared/questions';
import { getQuestion } from '../../shared/questions';

export const PRESENTATION_IMAGES_STORAGE_KEY = 'family_awards_presentation_images_v1';

export const QUESTION_IMAGES: Record<string, string> = {
  chismoso: '/presentation/chismoso.jpg',
  dramatico: '/presentation/dramatico.jpg',
  carcel: '/presentation/carcel.jpg',
  consentido: '/presentation/consentido.jpg',
  tragon: '/presentation/tragon.jpg',
  impuntual: '/presentation/impuntual.jpg',
  toxico: '/presentation/toxico.jpg',
  oso: '/presentation/oso.jpg',
  zombi: '/presentation/zombi.jpg',
  razon: '/presentation/razon.jpg',
  consejero: '/presentation/consejero.jpg',
  pelea: '/presentation/pelea.jpg',
  gatada: '/presentation/gatada.jpg',
  acontecimiento: '/presentation/acontecimiento.jpg',
  mensaje: '/presentation/mensaje.jpg',
};

export const CATEGORY_IMAGES: Record<QuestionCategory, string> = {
  Personalidad: '/presentation/categoria-personalidad.jpg',
  Hábitos: '/presentation/categoria-habitos.jpg',
  Ocurrencias: '/presentation/categoria-ocurrencias.jpg',
  Convivencia: '/presentation/consejero.jpg',
  Especiales: '/presentation/acontecimiento.jpg',
  Sorpresa: '/presentation/mensaje.jpg',
};

export const COLLAGE_POOL = [
  '/presentation/acontecimiento.jpg',
  '/presentation/pelea.jpg',
  '/presentation/gatada.jpg',
];

export const MESSAGE_QUESTION = getQuestion('mensaje');

export const DEFAULT_FINAL_IMAGE = '/presentation/acontecimiento.jpg';

export interface PresentationImageOverrides {
  /** URL manual por pregunta (reemplaza la imagen relacionada a la categoría). */
  questions: Record<string, string>;
  /** URL manual por nominado/postulación (`questionId:optionId`). */
  nominees: Record<string, string>;
  /** Nominados adicionales elegidos por el admin para categorías con un solo nominado votado. */
  autoNominees: Record<string, string[]>;
  /** URL manual de la imagen del slide final. */
  finalImage: string;
}

export function createEmptyOverrides(): PresentationImageOverrides {
  return { questions: {}, nominees: {}, autoNominees: {}, finalImage: '' };
}

export function readPresentationImageOverrides(): PresentationImageOverrides {
  try {
    const raw = localStorage.getItem(PRESENTATION_IMAGES_STORAGE_KEY);
    if (!raw) return createEmptyOverrides();
    const parsed = JSON.parse(raw) as Partial<PresentationImageOverrides>;
    const cleanMap = (value: unknown): Record<string, string> => {
      if (typeof value !== 'object' || value === null) return {};
      const entries = Object.entries(value as Record<string, unknown>).filter(
        (entry): entry is [string, string] =>
          typeof entry[1] === 'string' && entry[1].trim().length > 0,
      );
      return Object.fromEntries(entries);
    };
    return {
      questions: cleanMap(parsed.questions),
      nominees: cleanMap(parsed.nominees),
      autoNominees: (() => {
        if (typeof parsed.autoNominees !== 'object' || parsed.autoNominees === null) return {};
        const entries = Object.entries(
          parsed.autoNominees as Record<string, unknown>,
        ).filter((entry): entry is [string, string[]] => {
          if (!Array.isArray(entry[1])) return false;
          return entry[1].every(
            (id): id is string => typeof id === 'string' && id.trim().length > 0,
          );
        });
        return Object.fromEntries(entries);
      })(),
      finalImage: typeof parsed.finalImage === 'string' ? parsed.finalImage : '',
    };
  } catch {
    return createEmptyOverrides();
  }
}

export function savePresentationImageOverrides(overrides: PresentationImageOverrides): void {
  try {
    localStorage.setItem(PRESENTATION_IMAGES_STORAGE_KEY, JSON.stringify(overrides));
  } catch {
    // Si localStorage no está disponible, los cambios viven solo en memoria.
  }
}

export function nomineeImageKey(questionId: string, optionId: string): string {
  return `${questionId}:${optionId}`;
}

export function defaultQuestionImage(questionId: string, category: QuestionCategory): string {
  return QUESTION_IMAGES[questionId] ?? CATEGORY_IMAGES[category];
}

export function resolveQuestionImage(
  questionId: string,
  category: QuestionCategory,
  overrides: PresentationImageOverrides,
): string {
  const custom = overrides.questions[questionId]?.trim();
  return custom || defaultQuestionImage(questionId, category);
}

export function resolveNomineeImage(
  questionId: string,
  optionId: string,
  fallback: string | null,
  overrides: PresentationImageOverrides,
): string | null {
  const custom = overrides.nominees[nomineeImageKey(questionId, optionId)]?.trim();
  return custom || fallback;
}

export function resolveFinalImage(overrides: PresentationImageOverrides): string {
  return overrides.finalImage.trim() || DEFAULT_FINAL_IMAGE;
}

export function collageImages(mainImage: string): string[] {
  return [mainImage, ...COLLAGE_POOL.filter((image) => image !== mainImage)].slice(0, 3);
}

export interface ChoiceWinner {
  id: string;
  label: string;
  alias: string | null;
  votes: number;
  /** URL manual opcional; si es null se usa la foto de perfil/placeholder. */
  imageOverride: string | null;
  /** true cuando la app lo agregó como acompañante al existir un solo nominado con votos. */
  autoSelected?: boolean;
}

export interface OpenWinner {
  optionId: string;
  text: string;
  finalVotes: number;
  /** Imagen que se mostrará en el collage (URL manual o predeterminada). */
  image: string;
  /** true cuando la app la agregó como acompañante al existir una sola postulación con votos. */
  autoSelected?: boolean;
}

export interface AutoNomineeConfig {
  votedNomineeId: string;
  selectedIds: string[];
  candidates: Array<{ id: string; label: string; alias: string | null }>;
}

export interface CoverSlide {
  kind: 'cover';
  questionId: 'portada';
}

export interface ChoiceSlide {
  kind: 'choice';
  stage: 'nominees' | 'winner';
  questionId: string;
  number: number;
  category: QuestionCategory;
  title: string;
  description: string;
  image: string;
  nominees: ChoiceWinner[];
  winners: ChoiceWinner[];
  /** Presente solo si hay un único nominado votado y se agregaron 2 acompañantes. */
  autoFill?: AutoNomineeConfig;
}

export interface OpenSlide {
  kind: 'open';
  stage: 'nominees' | 'winner';
  questionId: string;
  number: number;
  category: QuestionCategory;
  title: string;
  description: string;
  image: string;
  winners: OpenWinner[];
  votedOptions: OpenWinner[];
  /** Postulaciones que se muestran en la lámina de nominados (votadas + adicionales automáticas). */
  nominees: OpenWinner[];
  /** Presente solo si hay una única postulación votada y se agregaron acompañantes. */
  autoFill?: AutoNomineeConfig;
}

export interface MessagesSlide {
  kind: 'messages';
  questionId: 'mensaje';
  number: number;
  category: QuestionCategory;
  title: string;
  description: string;
  image: string;
  messages: AdminMessageResult[];
}

export interface FinalSlide {
  kind: 'final';
  questionId: 'final';
  image: string;
}

export type PresentationSlide =
  | CoverSlide
  | ChoiceSlide
  | OpenSlide
  | MessagesSlide
  | FinalSlide;

function sortByName<T>(items: readonly T[], getName: (item: T) => string): T[] {
  return [...items].sort((a, b) =>
    getName(a).localeCompare(getName(b), 'es', { sensitivity: 'base' }),
  );
}

function defaultAutoNomineeIds(
  questionNumber: number,
  candidates: readonly { id: string }[],
): string[] {
  if (candidates.length === 0) return [];
  const start = questionNumber % candidates.length;
  const ids: string[] = [];
  for (let offset = 0; offset < 2 && offset < candidates.length; offset += 1) {
    const candidate = candidates[(start + offset) % candidates.length];
    if (candidate) ids.push(candidate.id);
  }
  return ids;
}

function selectAutoNomineeIds(
  questionId: string,
  questionNumber: number,
  candidates: readonly { id: string }[],
  overrides: PresentationImageOverrides,
): string[] {
  if (candidates.length === 0) return [];
  const candidateIds = new Set(candidates.map((candidate) => candidate.id));
  const defaults = defaultAutoNomineeIds(questionNumber, candidates);
  const saved = overrides.autoNominees[questionId] ?? [];
  const selectedIds: string[] = [];
  for (const id of [...saved, ...defaults]) {
    if (selectedIds.length >= 2) break;
    if (!selectedIds.includes(id) && candidateIds.has(id)) selectedIds.push(id);
  }
  return selectedIds;
}

function resolveAutoNominees(
  question: AdminResultsResponse['questions'][number],
  votedNominees: ChoiceWinner[],
  overrides: PresentationImageOverrides,
): { nominees: ChoiceWinner[]; autoFill?: AutoNomineeConfig } {
  if (question.type !== 'person' || votedNominees.length !== 1) {
    return { nominees: votedNominees };
  }
  const votedId = votedNominees[0]!.id;
  const candidates = sortByName(
    question.options.filter((option) => option.id !== votedId),
    (option) => option.label,
  );
  if (candidates.length === 0) return { nominees: votedNominees };

  const candidateById = new Map(candidates.map((option) => [option.id, option]));
  const selectedIds = selectAutoNomineeIds(
    question.id,
    question.number,
    candidates,
    overrides,
  );

  const toNominee = (
    option: AdminResultsResponse['questions'][number]['options'][number],
  ): ChoiceWinner => ({
    id: option.id,
    label: option.label,
    alias: option.alias,
    votes: option.votes,
    imageOverride: resolveNomineeImage(question.id, option.id, null, overrides),
    autoSelected: true,
  });

  const extras = selectedIds
    .map((id) => candidateById.get(id))
    .filter(
      (
        option,
      ): option is AdminResultsResponse['questions'][number]['options'][number] =>
        Boolean(option),
    )
    .map(toNominee);

  return {
    nominees: sortByName([...votedNominees, ...extras], (nominee) => nominee.label),
    autoFill: {
      votedNomineeId: votedId,
      selectedIds,
      candidates: candidates.map((option) => ({
        id: option.id,
        label: option.label,
        alias: option.alias,
      })),
    },
  };
}

function resolveAutoOpenNominees(
  question: AdminResultsResponse['openQuestions'][number],
  votedOptions: OpenWinner[],
  overrides: PresentationImageOverrides,
  baseCollage: string[],
  baseImage: string,
): { nominees: OpenWinner[]; autoFill?: AutoNomineeConfig } {
  if (votedOptions.length !== 1) return { nominees: votedOptions };
  const voted = votedOptions[0]!;
  const candidateOptions = sortByName(
    question.options.filter((option) => option.optionId !== voted.optionId),
    (option) => option.text,
  );
  if (candidateOptions.length === 0) return { nominees: votedOptions };

  const candidates = candidateOptions.map((option) => ({
    id: option.optionId,
    label: option.text,
    alias: null,
  }));
  const selectedIds = selectAutoNomineeIds(
    question.id,
    question.number,
    candidates,
    overrides,
  );
  const optionById = new Map(
    candidateOptions.map((option) => [option.optionId, option]),
  );

  const extras: OpenWinner[] = selectedIds
    .map((id) => optionById.get(id))
    .filter(
      (
        option,
      ): option is AdminResultsResponse['openQuestions'][number]['options'][number] =>
        Boolean(option),
    )
    .map((option, index) => {
      const fallbackIndex = votedOptions.length + index;
      const fallback =
        baseCollage[fallbackIndex % baseCollage.length] ?? baseImage;
      return {
        optionId: option.optionId,
        text: option.text,
        finalVotes: option.finalVotes,
        image: resolveNomineeImage(question.id, option.optionId, fallback, overrides) ?? fallback,
        autoSelected: true,
      };
    });

  return {
    nominees: sortByName([...votedOptions, ...extras], (option) => option.text),
    autoFill: {
      votedNomineeId: voted.optionId,
      selectedIds,
      candidates,
    },
  };
}

/**
 * Construye las láminas de la presentación con los resultados ya cerrados:
 * solo preguntas con votos, únicamente ganadores (empates incluidos) y en
 * orden alfabético. Las postulaciones conservan todas las respuestas votadas
 * para armar el collage.
 */
export function buildPresentationSlides(
  results: AdminResultsResponse,
  overrides: PresentationImageOverrides = createEmptyOverrides(),
): PresentationSlide[] {
  const slides: PresentationSlide[] = [{ kind: 'cover', questionId: 'portada' }];

  for (const question of results.questions) {
    const maxVotes = Math.max(0, ...question.options.map((option) => option.votes));
    if (maxVotes <= 0) continue;
    const votedNominees = sortByName(
      question.options
        .filter((option) => option.votes > 0)
        .map((option) => ({
          id: option.id,
          label: option.label,
          alias: option.alias,
          votes: option.votes,
          imageOverride: resolveNomineeImage(question.id, option.id, null, overrides),
        })),
      (option) => option.label,
    );
    const autoResolved = resolveAutoNominees(question, votedNominees, overrides);
    const nominees = autoResolved.nominees;
    const winners = votedNominees.filter((option) => option.votes === maxVotes);
    const baseSlide = {
      kind: 'choice' as const,
      questionId: question.id,
      number: question.number,
      category: question.category,
      title: question.title,
      description: question.description,
      image: resolveQuestionImage(question.id, question.category, overrides),
      nominees,
      winners,
      ...(autoResolved.autoFill ? { autoFill: autoResolved.autoFill } : {}),
    };
    slides.push({ ...baseSlide, stage: 'nominees' });
    slides.push({ ...baseSlide, stage: 'winner' });
  }

  for (const question of results.openQuestions) {
    const maxVotes = Math.max(0, ...question.options.map((option) => option.finalVotes));
    if (maxVotes <= 0) continue;
    const baseImage = resolveQuestionImage(question.id, question.category, overrides);
    const baseCollage = collageImages(baseImage);
    const votedBase: OpenWinner[] = question.options
      .filter((option) => option.finalVotes > 0)
      .map((option, index) => {
        const fallback = baseCollage[index % baseCollage.length] ?? baseImage;
        return {
          optionId: option.optionId,
          text: option.text,
          finalVotes: option.finalVotes,
          image: resolveNomineeImage(question.id, option.optionId, fallback, overrides) ?? fallback,
        };
      });
    const votedOptions = sortByName(votedBase, (option) => option.text);
    const winners = votedOptions.filter((option) => option.finalVotes === maxVotes);
    const autoResolved = resolveAutoOpenNominees(
      question,
      votedOptions,
      overrides,
      baseCollage,
      baseImage,
    );
    const baseSlide = {
      kind: 'open' as const,
      questionId: question.id,
      number: question.number,
      category: question.category,
      title: question.title,
      description: question.description,
      image: baseImage,
      winners,
      votedOptions,
      nominees: autoResolved.nominees,
      ...(autoResolved.autoFill ? { autoFill: autoResolved.autoFill } : {}),
    };
    slides.push({ ...baseSlide, stage: 'nominees' });
    slides.push({ ...baseSlide, stage: 'winner' });
  }

  const messageQuestion = MESSAGE_QUESTION;
  slides.push({
    kind: 'messages',
    questionId: 'mensaje',
    number: messageQuestion?.number ?? 15,
    category: messageQuestion?.category ?? 'Sorpresa',
    title: messageQuestion?.title ?? 'Pregunta sorpresa: un mensaje para el año',
    description:
      messageQuestion?.description ??
      'Un mensaje para recordar este año, escrito por la familia.',
    image: resolveQuestionImage('mensaje', 'Sorpresa', overrides),
    messages: sortByName(results.messages, (message) => message.personName),
  });

  slides.push({
    kind: 'final',
    questionId: 'final',
    image: resolveFinalImage(overrides),
  });

  return slides;
}
