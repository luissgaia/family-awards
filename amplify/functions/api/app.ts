import { createHash, randomUUID } from 'node:crypto';
import { ADMIN_NAME, APP_NAME } from '../../../shared/brand';
import {
  ALIAS_MAX_LENGTH,
  PEOPLE,
  getPerson,
  isAdminPersonId,
  isPersonId,
  type Person,
} from '../../../shared/people';
import {
  PHOTO_LIMITS,
  buildPhotoKey,
  isAllowedPhotoType,
  isPhotoKeyForPerson,
} from '../../../shared/photos';
import {
  FIXED_VOTE_QUESTIONS,
  MESSAGE_QUESTIONS,
  OPEN_QUESTIONS,
  QUESTIONS,
  TEXT_LIMITS,
  getQuestion,
  requiredActionsForPhase,
  type Question,
} from '../../../shared/questions';
import { SCHEDULE_INFO, getPhase } from '../../../shared/schedule';
import { countCharacters, normalizeFreeText } from '../../../shared/text';
import type {
  AdminLinksResponse,
  AdminLoginResponse,
  AdminMessageResult,
  AdminOpenQuestionResult,
  AdminOpenResultOption,
  AdminOverview,
  AdminPersonStatus,
  AdminQuestionResult,
  AdminResultsResponse,
  MarkNotificationsReadResponse,
  MyNomination,
  MyVote,
  NotificationView,
  OkResponse,
  OptionView,
  PeopleResponse,
  Phase,
  PhotoUploadResponse,
  ScheduleInfo,
  SendReminderResponse,
  VoterQuestionView,
  VoterSessionResponse,
  VoterState,
} from '../../../shared/types';
import { AppError, isAppError } from './errors';
import type { PhotoStorage } from './photo-storage';
import {
  createAdminSession,
  deriveVoterToken,
  resolveVoterToken,
  secretsLookConfigured,
  verifyAdminPassword,
  verifyAdminSession,
  type AdminIdentity,
  type Secrets,
} from './security';
import {
  nominationSk,
  notificationsPk,
  userPk,
  voteSk,
  type AnswerRecord,
  type NominationRecord,
  type NotificationRecord,
  type Repository,
} from './repository';

export interface ApiRequest {
  method: string;
  path: string;
  headers?: Record<string, string | undefined>;
  body?: string;
}

export interface ApiResponse {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}

export interface AppOptions {
  repo: Repository;
  secrets: Secrets;
  photoStorage?: PhotoStorage;
  clock?: () => Date;
  sleep?: (ms: number) => Promise<void>;
  generateId?: () => string;
  onUnexpectedError?: (error: unknown) => void;
}

export interface App {
  handle(request: ApiRequest): Promise<ApiResponse>;
}

const MAX_BODY_BYTES = 16 * 1024;
const LOGIN_FAILURE_DELAY_MS = 350;
const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;

const CORS_HEADERS: Record<string, string> = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
  'access-control-allow-headers': 'Content-Type, Authorization, X-Voter-Token',
  'access-control-max-age': '600',
};

const JSON_HEADERS: Record<string, string> = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  ...CORS_HEADERS,
};

type HeaderMap = Record<string, string>;

function normalizeHeaders(headers: Record<string, string | undefined> | undefined): HeaderMap {
  const normalized: HeaderMap = {};
  if (!headers) return normalized;
  for (const [key, value] of Object.entries(headers)) {
    if (typeof value === 'string') normalized[key.toLowerCase()] = value;
  }
  return normalized;
}

function jsonResponse(
  statusCode: number,
  payload: unknown,
  extraHeaders?: Record<string, string>,
): ApiResponse {
  return {
    statusCode,
    headers: { ...JSON_HEADERS, ...extraHeaders },
    body: JSON.stringify(payload),
  };
}

function errorResponse(error: AppError): ApiResponse {
  return jsonResponse(
    error.statusCode,
    { error: { code: error.code, message: error.message } },
    error.headers,
  );
}

function optionsResponse(): ApiResponse {
  return {
    statusCode: 204,
    headers: { ...CORS_HEADERS, 'cache-control': 'no-store' },
    body: '',
  };
}

function methodNotAllowed(allowed: string): AppError {
  return new AppError(405, 'METHOD_NOT_ALLOWED', 'Método no permitido.', { Allow: allowed });
}

function parseBodyObject(body: string | undefined): Record<string, unknown> {
  if (body === undefined || body === '') return {};
  if (Buffer.byteLength(body, 'utf8') > MAX_BODY_BYTES) {
    throw new AppError(413, 'PAYLOAD_TOO_LARGE', 'La solicitud es demasiado grande.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    throw new AppError(400, 'INVALID_JSON', 'El cuerpo de la solicitud no es válido.');
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new AppError(400, 'INVALID_BODY', 'El cuerpo de la solicitud debe ser un objeto JSON.');
  }
  return parsed as Record<string, unknown>;
}

/**
 * Identificador determinista y anónimo de una postulación. Dos respuestas
 * equivalentes (sin distinguir mayúsculas, acentos ni espacios) se agrupan
 * como una sola opción al votar, sin exponer quién la escribió.
 */
export function nominationOptionId(questionId: string, text: string): string {
  const normalized = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  const digest = createHash('sha256').update(`${questionId}\u0000${normalized}`, 'utf8').digest('hex');
  return `n_${digest.slice(0, 20)}`;
}

function relevantAnswerKeys(phase: Phase): Set<string> {
  const keys = new Set<string>();
  for (const question of QUESTIONS) {
    if (question.type === 'message') {
      keys.add(nominationSk(question.id));
    } else if (question.type === 'open') {
      keys.add(phase === 'nominations' ? nominationSk(question.id) : voteSk(question.id));
    } else if (phase === 'nominations') {
      keys.add(voteSk(question.id));
    }
  }
  return keys;
}

interface ParticipationSummary {
  answeredActions: number;
  requiredActions: number;
  completed: boolean;
  started: boolean;
  lastActivityAt: string | null;
}

function summarizeAnswers(
  answers: AnswerRecord[],
  phase: Phase,
  finalizableOpenQuestions: number,
): ParticipationSummary {
  const validKeys = relevantAnswerKeys(phase);
  const validAnswers = answers.filter((answer) => validKeys.has(answer.sk));
  const requiredActions = requiredActionsForPhase(phase, finalizableOpenQuestions);
  const answeredActions = Math.min(validAnswers.length, requiredActions);
  let lastActivityAt: string | null = null;
  for (const answer of validAnswers) {
    if (!lastActivityAt || answer.createdAt > lastActivityAt) lastActivityAt = answer.createdAt;
  }
  return {
    answeredActions,
    requiredActions,
    completed: answeredActions >= requiredActions,
    started: answeredActions > 0,
    lastActivityAt,
  };
}

function defaultReminderMessage(phase: Phase, adminName: string): string {
  if (phase === 'nominations') {
    return `🎄 ${adminName} te recuerda que aún tienes respuestas pendientes en ${APP_NAME}. Entra con el link general, elige tu nombre y contesta antes del 23 de diciembre.`;
  }
  return `🎄 ${adminName} te recuerda que aún tienes votos pendientes en ${APP_NAME}. Las votaciones finales cierran el 29 de diciembre.`;
}

export function createApp(options: AppOptions): App {
  const { repo, secrets, photoStorage } = options;
  const clock = options.clock ?? (() => new Date());
  const sleep =
    options.sleep ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const generateId = options.generateId ?? (() => randomUUID());
  const onUnexpectedError =
    options.onUnexpectedError ??
    ((error: unknown) => {
      console.error('Unexpected API error:', error instanceof Error ? error.name : 'unknown');
    });

  function requireConfiguredSecrets(): void {
    if (!secretsLookConfigured(secrets)) {
      throw new AppError(
        503,
        'SERVER_NOT_CONFIGURED',
        'La aplicación aún no está configurada. Avisa al administrador.',
      );
    }
  }

  function requireVoter(headers: HeaderMap): Person {
    requireConfiguredSecrets();
    const token = headers['x-voter-token'];
    const person = resolveVoterToken(token, secrets.linkSecret);
    if (!person) {
      throw new AppError(
        401,
        'UNAUTHORIZED',
        'Tu acceso no es válido. Vuelve al link general y elige tu nombre de nuevo.',
      );
    }
    return person;
  }

  function requireAdmin(headers: HeaderMap): AdminIdentity {
    requireConfiguredSecrets();
    const authorization = headers['authorization'];
    if (!authorization) {
      throw new AppError(401, 'ADMIN_UNAUTHORIZED', 'Inicia sesión como administrador.');
    }
    const match = /^Bearer\s+(.+)$/i.exec(authorization.trim());
    const token = match?.[1];
    const admin = token ? verifyAdminSession(token, clock(), secrets.sessionSecret) : null;
    if (!admin) {
      throw new AppError(
        401,
        'ADMIN_UNAUTHORIZED',
        'Tu sesión de administrador expiró o no es válida. Vuelve a iniciar sesión.',
      );
    }
    return admin;
  }

  function requirePhotoStorage(): PhotoStorage {
    if (!photoStorage) {
      throw new AppError(
        503,
        'PHOTO_STORAGE_UNAVAILABLE',
        'La carga de fotos no está disponible en este momento. Inténtalo más tarde.',
      );
    }
    return photoStorage;
  }

  async function resolvePhotoUrl(photoKey: string | null): Promise<string | null> {
    if (!photoKey || !photoStorage) return null;
    try {
      return await photoStorage.getUrl(photoKey);
    } catch (error) {
      onUnexpectedError(error);
      return null;
    }
  }

  async function listFinalists(questionId: string): Promise<OptionView[]> {
    const nominations = await repo.listNominations(questionId);
    const byOption = new Map<string, { text: string; createdAt: string; personId: string }>();
    for (const nomination of nominations) {
      if (nomination.entity !== 'nomination') continue;
      if (typeof nomination.optionId !== 'string' || typeof nomination.text !== 'string') continue;
      const current = byOption.get(nomination.optionId);
      if (
        !current ||
        nomination.createdAt < current.createdAt ||
        (nomination.createdAt === current.createdAt && nomination.personId < current.personId)
      ) {
        byOption.set(nomination.optionId, {
          text: nomination.text,
          createdAt: nomination.createdAt,
          personId: nomination.personId,
        });
      }
    }
    return [...byOption.entries()]
      .map(([id, value]) => ({ id, label: value.text }))
      .sort((a, b) => a.label.localeCompare(b.label, 'es', { sensitivity: 'base' }));
  }

  async function buildVoterState(person: Person, now: Date): Promise<VoterState> {
    const phase = getPhase(now);
    const [answers, finalistEntries, notifications, photoKey, alias] = await Promise.all([
      repo.listUserAnswers(person.id),
      phase !== 'nominations'
        ? Promise.all(
            OPEN_QUESTIONS.map(async (question) => [question.id, await listFinalists(question.id)] as const),
          )
        : Promise.resolve([] as Array<readonly [string, OptionView[]]>),
      repo.listNotifications(person.id),
      repo.getPhotoKey(person.id),
      repo.getAlias(person.id),
    ]);
    const photoUrl = await resolvePhotoUrl(photoKey);
    const finalistsByQuestion = new Map<string, OptionView[]>(finalistEntries);
    const finalizableOpenQuestions = finalistEntries.filter(([, options]) => options.length > 0).length;
    const answersBySk = new Map<string, AnswerRecord>(answers.map((answer) => [answer.sk, answer]));
    const summary = summarizeAnswers(answers, phase, finalizableOpenQuestions);

    const questions: VoterQuestionView[] = QUESTIONS.map((question: Question) => {
      const nomination =
        question.type === 'open' || question.type === 'message'
          ? answersBySk.get(nominationSk(question.id))
          : undefined;
      const vote = answersBySk.get(voteSk(question.id));
      const base = {
        id: question.id,
        number: question.number,
        type: question.type,
        category: question.category,
        title: question.title,
        description: question.description,
        ...(question.placeholder ? { placeholder: question.placeholder } : {}),
      };

      if (question.type === 'message') {
        const myNomination: MyNomination | null =
          nomination && nomination.entity === 'nomination'
            ? { text: nomination.text, submittedAt: nomination.createdAt }
            : null;
        const canNominate = phase !== 'closed' && !myNomination;
        return {
          ...base,
          myNomination,
          myVote: null,
          canNominate,
          canVote: false,
          voteKind: null,
          options: [],
        };
      }

      if (question.type !== 'open') {
        const directKind = question.type === 'choice' ? 'choice' : 'person';
        const allOptions: OptionView[] =
          question.type === 'choice'
            ? (question.choices ?? []).map((choice) => ({ id: choice.id, label: choice.label }))
            : PEOPLE.map((option) => ({ id: option.id, label: option.name }));
        const fallbackLabel =
          question.type === 'choice'
            ? (question.choices ?? []).find((choice) => choice.id === vote?.optionId)?.label
            : getPerson(vote?.optionId ?? '')?.name;
        const canVote = phase === 'nominations' && !vote;
        const myVote: MyVote | null =
          vote && vote.entity === 'vote'
            ? {
                optionId: vote.optionId,
                optionLabel: vote.optionLabel || fallbackLabel || '—',
                castAt: vote.createdAt,
                kind: vote.voteKind === 'final' ? 'final' : directKind,
              }
            : null;
        return {
          ...base,
          myNomination: null,
          myVote,
          canNominate: false,
          canVote,
          voteKind: canVote ? directKind : null,
          options: canVote ? allOptions : [],
        };
      }

      const myNomination: MyNomination | null =
        nomination && nomination.entity === 'nomination'
          ? { text: nomination.text, submittedAt: nomination.createdAt }
          : null;
      const myVote: MyVote | null =
        vote && vote.entity === 'vote'
          ? {
              optionId: vote.optionId,
              optionLabel: vote.optionLabel,
              castAt: vote.createdAt,
              kind: 'final',
            }
          : null;
      const canNominate = phase === 'nominations' && !myNomination;
      const ownOptionId = nomination?.entity === 'nomination' ? nomination.optionId : null;
      const finalists = (phase === 'final' ? (finalistsByQuestion.get(question.id) ?? []) : []).map(
        (option) =>
          ownOptionId !== null && option.id === ownOptionId
            ? { ...option, isOwnNomination: true }
            : option,
      );
      const canVote = phase === 'final' && !myVote && finalists.length > 0;

      return {
        ...base,
        myNomination,
        myVote,
        canNominate,
        canVote,
        voteKind: canVote ? 'final' : null,
        options: canVote ? finalists : [],
      };
    });

    const notificationViews: NotificationView[] = notifications.map((notification) => ({
      id: notification.sk,
      message: notification.message,
      createdAt: notification.createdAt,
      readAt: notification.readAt,
      createdBy: notification.createdBy || 'Administrador',
    }));

    return {
      person: { id: person.id, name: person.name, alias, photoUrl },
      canAccessAdmin: isAdminPersonId(person.id),
      serverTime: now.toISOString(),
      phase,
      schedule: { ...SCHEDULE_INFO },
      requiredActions: summary.requiredActions,
      completedActions: summary.answeredActions,
      questions,
      notifications: notificationViews,
    };
  }

  async function buildAdminOverview(admin: AdminIdentity, now: Date): Promise<AdminOverview> {
    const phase = getPhase(now);
    const [finalistLists, people] = await Promise.all([
      phase === 'nominations'
        ? Promise.resolve([] as OptionView[][])
        : Promise.all(OPEN_QUESTIONS.map((question) => listFinalists(question.id))),
      Promise.all(
        PEOPLE.map(async (person) => {
          const [answers, notifications, photoKey, alias] = await Promise.all([
            repo.listUserAnswers(person.id),
            repo.listNotifications(person.id),
            repo.getPhotoKey(person.id),
            repo.getAlias(person.id),
          ]);
          return { person, answers, notifications, photoKey, alias };
        }),
      ),
    ]);
    const photoUrls = await Promise.all(people.map(({ photoKey }) => resolvePhotoUrl(photoKey)));
    const finalizableOpenQuestions = finalistLists.filter((options) => options.length > 0).length;
    const statuses: AdminPersonStatus[] = people.map(({ person, answers, notifications, alias }, index) => {
      const summary = summarizeAnswers(answers, phase, finalizableOpenQuestions);
      return {
        id: person.id,
        name: person.name,
        alias,
        photoUrl: photoUrls[index] ?? null,
        answeredActions: summary.answeredActions,
        requiredActions: summary.requiredActions,
        completed: summary.completed,
        started: summary.started,
        pending: !summary.completed,
        lastActivityAt: summary.lastActivityAt,
        lastNotifiedAt: notifications[0]?.createdAt ?? null,
      };
    });
    const completed = statuses.filter((person) => person.completed).length;
    const notStarted = statuses.filter((person) => !person.started).length;
    return {
      admin: { name: admin.name },
      serverTime: now.toISOString(),
      phase,
      schedule: { ...SCHEDULE_INFO } satisfies ScheduleInfo,
      stats: {
        total: statuses.length,
        completed,
        pending: statuses.length - completed,
        notStarted,
        completionPercent: statuses.length === 0 ? 0 : Math.round((completed / statuses.length) * 100),
      },
      people: statuses,
    };
  }

  async function buildAdminResults(now: Date): Promise<AdminResultsResponse> {
    const [answersByPerson, openNominations, messageNominations] = await Promise.all([
      Promise.all(
        PEOPLE.map(async (person) => ({
          person,
          answers: await repo.listUserAnswers(person.id),
          alias: await repo.getAlias(person.id),
        })),
      ),
      Promise.all(
        OPEN_QUESTIONS.map(async (question) => [question.id, await repo.listNominations(question.id)] as const),
      ),
      Promise.all(MESSAGE_QUESTIONS.map((question) => repo.listNominations(question.id))),
    ]);
    const allAnswers = answersByPerson.flatMap(({ answers }) => answers);
    const aliasByPerson = new Map<string, string | null>(
      answersByPerson.map(({ person, alias }) => [person.id, alias]),
    );
    const openNominationsById = new Map(openNominations);
    const peopleOrder = new Map<string, number>(PEOPLE.map((person, index) => [person.id, index]));
    const personName = (personId: string) => getPerson(personId)?.name ?? personId;
    const personAlias = (personId: string) => aliasByPerson.get(personId) ?? null;

    const questions: AdminQuestionResult[] = FIXED_VOTE_QUESTIONS.map((question) => {
      const baseOptions =
        question.type === 'choice'
          ? (question.choices ?? []).map((choice) => ({ id: choice.id, label: choice.label }))
          : PEOPLE.map((person) => ({ id: person.id, label: person.name }));
      const counts = new Map<string, number>(baseOptions.map((option) => [option.id, 0]));
      for (const answer of allAnswers) {
        if (
          answer.entity === 'vote' &&
          answer.questionId === question.id &&
          counts.has(answer.optionId)
        ) {
          counts.set(answer.optionId, (counts.get(answer.optionId) ?? 0) + 1);
        }
      }
      const options = baseOptions.map((option) => ({
        ...option,
        alias: question.type === 'person' ? personAlias(option.id) : null,
        votes: counts.get(option.id) ?? 0,
      }));
      return {
        id: question.id,
        number: question.number,
        type: question.type,
        category: question.category,
        title: question.title,
        description: question.description,
        totalVotes: options.reduce((sum, option) => sum + option.votes, 0),
        options,
      };
    });

    const openQuestions: AdminOpenQuestionResult[] = OPEN_QUESTIONS.map((question) => {
      const records = openNominationsById.get(question.id) ?? [];
      const finalVotesByOption = new Map<string, number>();
      for (const answer of allAnswers) {
        if (answer.entity === 'vote' && answer.questionId === question.id) {
          finalVotesByOption.set(answer.optionId, (finalVotesByOption.get(answer.optionId) ?? 0) + 1);
        }
      }
      const grouped = new Map<
        string,
        { option: AdminOpenResultOption; submissions: number }
      >();
      for (const record of records) {
        if (record.entity !== 'nomination') continue;
        const current = grouped.get(record.optionId);
        if (!current) {
          grouped.set(record.optionId, {
            option: {
              optionId: record.optionId,
              text: record.text,
              finalVotes: finalVotesByOption.get(record.optionId) ?? 0,
            },
            submissions: 1,
          });
        } else {
          current.submissions += 1;
        }
      }
      const options = [...grouped.values()]
        .map(({ option }) => option)
        .sort(
          (a, b) =>
            b.finalVotes - a.finalVotes ||
            a.text.localeCompare(b.text, 'es', { sensitivity: 'base' }),
        );
      return {
        id: question.id,
        number: question.number,
        category: question.category,
        title: question.title,
        description: question.description,
        totalSubmissions: [...grouped.values()].reduce(
          (sum, entry) => sum + entry.submissions,
          0,
        ),
        options,
      };
    });

    const messageRecords = messageNominations.flat();
    const messageQuestionIds = new Set(MESSAGE_QUESTIONS.map((question) => question.id));
    const messages: AdminMessageResult[] = messageRecords
      .filter(
        (record) =>
          record.entity === 'nomination' && messageQuestionIds.has(record.questionId),
      )
      .map((record) => ({
        personId: record.personId,
        personName: personName(record.personId),
        alias: personAlias(record.personId),
        submittedAt: record.createdAt,
        message: record.text,
      }))
      .sort(
        (a, b) =>
          (peopleOrder.get(a.personId) ?? Number.MAX_SAFE_INTEGER) -
            (peopleOrder.get(b.personId) ?? Number.MAX_SAFE_INTEGER) ||
          a.submittedAt.localeCompare(b.submittedAt),
      );

    return {
      serverTime: now.toISOString(),
      phase: getPhase(now),
      questions,
      openQuestions,
      messages,
    };
  }

  async function handleSendReminder(
    body: Record<string, unknown>,
    now: Date,
    admin: AdminIdentity,
  ): Promise<SendReminderResponse> {
    const phase = getPhase(now);
    if (phase === 'closed') {
      throw new AppError(409, 'VOTING_CLOSED', 'Las votaciones ya cerraron; ya no se pueden enviar recordatorios.');
    }

    let message: string;
    if (body.message === undefined || body.message === null) {
      message = defaultReminderMessage(phase, admin.name);
    } else {
      if (typeof body.message !== 'string') {
        throw new AppError(400, 'INVALID_MESSAGE', 'El mensaje no es válido.');
      }
      message = normalizeFreeText(body.message);
      if (message.length === 0) {
        throw new AppError(400, 'INVALID_MESSAGE', 'El mensaje no puede estar vacío.');
      }
      if (countCharacters(message) > TEXT_LIMITS.notificationMax) {
        throw new AppError(
          400,
          'INVALID_MESSAGE',
          `El mensaje no puede superar los ${TEXT_LIMITS.notificationMax} caracteres.`,
        );
      }
    }

    let candidatePeople: Person[];
    let invalidSkipped = 0;
    if (body.personIds === undefined) {
      candidatePeople = [...PEOPLE];
    } else {
      if (!Array.isArray(body.personIds) || body.personIds.length > PEOPLE.length) {
        throw new AppError(400, 'INVALID_RECIPIENTS', 'Los destinatarios no son válidos.');
      }
      const uniqueIds = new Set<string>();
      for (const rawId of body.personIds) {
        if (typeof rawId !== 'string' || rawId.length === 0 || rawId.length > 64) {
          throw new AppError(400, 'INVALID_RECIPIENTS', 'Los destinatarios no son válidos.');
        }
        uniqueIds.add(rawId);
      }
      candidatePeople = [];
      for (const id of uniqueIds) {
        const person = getPerson(id);
        if (person) candidatePeople.push(person);
        else invalidSkipped += 1;
      }
      const order = new Map<string, number>(PEOPLE.map((person, index) => [person.id, index]));
      candidatePeople.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
      if (candidatePeople.length === 0) {
        throw new AppError(400, 'INVALID_RECIPIENTS', 'No hay destinatarios válidos.');
      }
    }

    const finalistLists = await Promise.all(
      OPEN_QUESTIONS.map((question) => listFinalists(question.id)),
    );
    const finalizableOpenQuestions = finalistLists.filter((options) => options.length > 0).length;
    const createdAt = now.toISOString();
    const pendingPeople = (
      await Promise.all(
        candidatePeople.map(async (person) => {
          const answers = await repo.listUserAnswers(person.id);
          const summary = summarizeAnswers(answers, phase, finalizableOpenQuestions);
          return summary.completed ? null : person;
        }),
      )
    ).filter((person): person is Person => person !== null);

    const records: NotificationRecord[] = pendingPeople.map((person) => ({
      pk: notificationsPk(person.id),
      sk: `${createdAt}#${generateId()}`,
      entity: 'notification',
      personId: person.id,
      message,
      createdAt,
      createdBy: admin.name,
      readAt: null,
    }));

    if (records.length > 0) {
      await repo.putNotifications(records);
    }

    return {
      sentCount: records.length,
      skippedCount: invalidSkipped + (candidatePeople.length - records.length),
      sentAt: createdAt,
    };
  }

  async function route(request: ApiRequest): Promise<ApiResponse> {
    const method = request.method.toUpperCase();
    if (method === 'OPTIONS') return optionsResponse();

    const rawPath = request.path && request.path.length > 0 ? request.path : '/';
    const path = rawPath.length > 1 ? rawPath.replace(/\/+$/, '') : rawPath;
    const headers = normalizeHeaders(request.headers);

    if (path === '/health') {
      if (method !== 'GET') throw methodNotAllowed('GET');
      return jsonResponse(200, {
        ok: true,
        service: 'family-awards-api',
        time: clock().toISOString(),
      });
    }

    requireConfiguredSecrets();

    switch (path) {
      case '/people': {
        if (method !== 'GET') throw methodNotAllowed('GET');
        const people = await Promise.all(
          PEOPLE.map(async (person) => ({
            id: person.id,
            name: person.name,
            photoUrl: await resolvePhotoUrl(await repo.getPhotoKey(person.id)),
          })),
        );
        return jsonResponse(200, { people } satisfies PeopleResponse);
      }

      case '/voter/session': {
        if (method !== 'POST') throw methodNotAllowed('POST');
        const body = parseBodyObject(request.body);
        if (typeof body.personId !== 'string' || !isPersonId(body.personId)) {
          throw new AppError(400, 'INVALID_PERSON', 'Elige un nombre válido de la lista.');
        }
        const person = getPerson(body.personId)!;
        return jsonResponse(200, {
          token: deriveVoterToken(person.id, secrets.linkSecret),
          person: { id: person.id, name: person.name },
        } satisfies VoterSessionResponse);
      }

      case '/me': {
        if (method !== 'GET') throw methodNotAllowed('GET');
        const person = requireVoter(headers);
        const now = clock();
        return jsonResponse(200, await buildVoterState(person, now));
      }

      case '/me/alias': {
        if (method !== 'POST') throw methodNotAllowed('POST');
        const person = requireVoter(headers);
        const body = parseBodyObject(request.body);
        if (!('alias' in body)) {
          throw new AppError(400, 'INVALID_ALIAS', 'Indica el alias que quieres guardar.');
        }
        let alias: string | null = null;
        if (body.alias !== null) {
          if (typeof body.alias !== 'string') {
            throw new AppError(400, 'INVALID_ALIAS', 'El alias no es válido.');
          }
          const normalized = normalizeFreeText(body.alias);
          if (countCharacters(normalized) > ALIAS_MAX_LENGTH) {
            throw new AppError(
              400,
              'INVALID_ALIAS',
              `El alias no puede superar los ${ALIAS_MAX_LENGTH} caracteres.`,
            );
          }
          alias = normalized.length > 0 ? normalized : null;
        }
        const now = clock();
        await repo.setAlias(person.id, alias, now.toISOString());
        return jsonResponse(200, { ok: true } satisfies OkResponse);
      }

      case '/me/photo/upload-url': {
        if (method !== 'POST') throw methodNotAllowed('POST');
        const person = requireVoter(headers);
        const storage = requirePhotoStorage();
        const body = parseBodyObject(request.body);
        if (!isAllowedPhotoType(body.contentType)) {
          throw new AppError(400, 'INVALID_PHOTO_TYPE', 'Usa una imagen JPG, PNG o WEBP.');
        }
        const key = buildPhotoKey(person.id, generateId(), body.contentType);
        const target = await storage.createUpload(key, body.contentType, PHOTO_LIMITS.maxBytes);
        return jsonResponse(200, {
          uploadUrl: target.uploadUrl,
          fields: target.fields,
          key,
          expiresInSeconds: target.expiresInSeconds,
        } satisfies PhotoUploadResponse);
      }

      case '/me/photo/confirm': {
        if (method !== 'POST') throw methodNotAllowed('POST');
        const person = requireVoter(headers);
        const storage = requirePhotoStorage();
        const body = parseBodyObject(request.body);
        if (typeof body.key !== 'string' || !isPhotoKeyForPerson(body.key, person.id)) {
          throw new AppError(400, 'INVALID_PHOTO_KEY', 'La foto indicada no es válida.');
        }
        const key = body.key;
        const uploaded = await storage.inspect(key);
        if (!uploaded) {
          throw new AppError(
            400,
            'PHOTO_NOT_FOUND',
            'No encontramos la foto subida. Inténtalo de nuevo.',
          );
        }
        if (
          !isAllowedPhotoType(uploaded.contentType) ||
          uploaded.size <= 0 ||
          uploaded.size > PHOTO_LIMITS.maxBytes
        ) {
          throw new AppError(
            400,
            'INVALID_PHOTO',
            `La foto debe ser JPG, PNG o WEBP y pesar menos de ${PHOTO_LIMITS.maxMegabytes} MB.`,
          );
        }
        const now = clock();
        const previousKey = await repo.getPhotoKey(person.id);
        await repo.setPhotoKey(person.id, key, now.toISOString());
        if (previousKey && previousKey !== key) {
          try {
            await storage.delete(previousKey);
          } catch (error) {
            onUnexpectedError(error);
          }
        }
        return jsonResponse(200, { ok: true } satisfies OkResponse);
      }

      case '/me/photo/remove': {
        if (method !== 'POST') throw methodNotAllowed('POST');
        const person = requireVoter(headers);
        const now = clock();
        const previousKey = await repo.getPhotoKey(person.id);
        await repo.setPhotoKey(person.id, null, now.toISOString());
        if (previousKey && photoStorage) {
          try {
            await photoStorage.delete(previousKey);
          } catch (error) {
            onUnexpectedError(error);
          }
        }
        return jsonResponse(200, { ok: true } satisfies OkResponse);
      }

      case '/nominations': {
        if (method !== 'POST') throw methodNotAllowed('POST');
        const person = requireVoter(headers);
        const body = parseBodyObject(request.body);
        if (typeof body.questionId !== 'string') {
          throw new AppError(400, 'INVALID_QUESTION', 'La pregunta no es válida.');
        }
        const question = getQuestion(body.questionId);
        if (!question) {
          throw new AppError(400, 'INVALID_QUESTION', 'La pregunta no existe.');
        }
        const isOpenQuestion = question.type === 'open';
        const isMessageQuestion = question.type === 'message';
        if (!isOpenQuestion && !isMessageQuestion) {
          throw new AppError(
            400,
            'NOT_OPEN_QUESTION',
            'Esta pregunta se contesta eligiendo una opción.',
          );
        }
        const now = clock();
        const phase = getPhase(now);
        if (phase === 'closed') {
          throw new AppError(403, 'PHASE_CLOSED', 'Las votaciones ya cerraron el 29 de diciembre.');
        }
        if (isOpenQuestion && phase !== 'nominations') {
          throw new AppError(
            403,
            'PHASE_CLOSED',
            'El periodo de postulaciones ya cerró el 23 de diciembre.',
          );
        }
        if (typeof body.text !== 'string') {
          throw new AppError(400, 'INVALID_TEXT', 'Escribe tu respuesta.');
        }
        const text = normalizeFreeText(body.text);
        const length = countCharacters(text);
        const minLength = isMessageQuestion ? TEXT_LIMITS.messageMin : TEXT_LIMITS.nominationMin;
        const maxLength = isMessageQuestion ? TEXT_LIMITS.messageMax : TEXT_LIMITS.nominationMax;
        if (length < minLength) {
          throw new AppError(
            400,
            'INVALID_TEXT',
            `Escribe una respuesta de al menos ${minLength} caracteres.`,
          );
        }
        if (length > maxLength) {
          throw new AppError(
            400,
            'INVALID_TEXT',
            `La respuesta no puede superar los ${maxLength} caracteres.`,
          );
        }
        const record: NominationRecord = {
          pk: userPk(person.id),
          sk: nominationSk(question.id),
          entity: 'nomination',
          questionId: question.id,
          personId: person.id,
          text,
          optionId: isOpenQuestion ? nominationOptionId(question.id, text) : '',
          createdAt: now.toISOString(),
        };
        const created = await repo.putAnswerIfAbsent(record);
        if (!created) {
          throw new AppError(
            409,
            'ALREADY_ANSWERED',
            isMessageQuestion
              ? 'Ya enviaste tu mensaje y no se puede editar.'
              : 'Ya enviaste tu postulación para esta pregunta y no se puede editar.',
          );
        }
        return jsonResponse(201, { ok: true } satisfies OkResponse);
      }

      case '/votes': {
        if (method !== 'POST') throw methodNotAllowed('POST');
        const person = requireVoter(headers);
        const body = parseBodyObject(request.body);
        if (typeof body.questionId !== 'string') {
          throw new AppError(400, 'INVALID_QUESTION', 'La pregunta no es válida.');
        }
        const question = getQuestion(body.questionId);
        if (!question) {
          throw new AppError(400, 'INVALID_QUESTION', 'La pregunta no existe.');
        }
        if (question.type === 'message') {
          throw new AppError(
            400,
            'NOT_VOTEABLE',
            'La pregunta sorpresa se contesta escribiendo un mensaje.',
          );
        }
        if (typeof body.optionId !== 'string' || body.optionId.length === 0 || body.optionId.length > 100) {
          throw new AppError(400, 'INVALID_OPTION', 'La opción seleccionada no es válida.');
        }
        const now = clock();
        const phase = getPhase(now);

        let optionLabel: string;
        let voteKind: 'person' | 'choice' | 'final';
        if (question.type === 'person') {
          if (phase !== 'nominations') {
            throw new AppError(
              403,
              'PHASE_CLOSED',
              phase === 'final'
                ? 'Las votaciones de opción múltiple cerraron el 23 de diciembre.'
                : 'Las votaciones ya cerraron el 29 de diciembre.',
            );
          }
          if (!isPersonId(body.optionId)) {
            throw new AppError(400, 'INVALID_OPTION', 'La opción seleccionada no es válida.');
          }
          optionLabel = getPerson(body.optionId)!.name;
          voteKind = 'person';
        } else if (question.type === 'choice') {
          if (phase !== 'nominations') {
            throw new AppError(
              403,
              'PHASE_CLOSED',
              phase === 'final'
                ? 'Las votaciones de opción múltiple cerraron el 23 de diciembre.'
                : 'Las votaciones ya cerraron el 29 de diciembre.',
            );
          }
          const selected = (question.choices ?? []).find((choice) => choice.id === body.optionId);
          if (!selected) {
            throw new AppError(400, 'INVALID_OPTION', 'La opción seleccionada no es válida.');
          }
          optionLabel = selected.label;
          voteKind = 'choice';
        } else {
          if (phase === 'nominations') {
            throw new AppError(
              403,
              'PHASE_NOT_OPEN',
              'La votación de esta categoría abre el 24 de diciembre, cuando cierren las postulaciones.',
            );
          }
          if (phase === 'closed') {
            throw new AppError(403, 'PHASE_CLOSED', 'Las votaciones ya cerraron el 29 de diciembre.');
          }
          const finalists = await listFinalists(question.id);
          const selected = finalists.find((finalist) => finalist.id === body.optionId);
          if (!selected) {
            throw new AppError(
              400,
              'INVALID_OPTION',
              'Esa opción ya no está disponible. Actualiza la página e inténtalo de nuevo.',
            );
          }
          optionLabel = selected.label;
          voteKind = 'final';
        }

        const record = {
          pk: userPk(person.id),
          sk: voteSk(question.id),
          entity: 'vote' as const,
          questionId: question.id,
          personId: person.id,
          voteKind,
          optionId: body.optionId,
          optionLabel,
          createdAt: now.toISOString(),
        };
        const created = await repo.putAnswerIfAbsent(record);
        if (!created) {
          throw new AppError(
            409,
            'ALREADY_ANSWERED',
            'Ya registramos tu voto para esta pregunta y no se puede editar.',
          );
        }
        return jsonResponse(201, { ok: true } satisfies OkResponse);
      }

      case '/notifications/read': {
        if (method !== 'POST') throw methodNotAllowed('POST');
        const person = requireVoter(headers);
        const body = parseBodyObject(request.body);
        let ids: string[] | undefined;
        if (body.ids !== undefined) {
          if (!Array.isArray(body.ids) || body.ids.length > 200) {
            throw new AppError(400, 'INVALID_IDS', 'Las notificaciones indicadas no son válidas.');
          }
          ids = [];
          for (const rawId of body.ids) {
            if (typeof rawId !== 'string' || rawId.length === 0 || rawId.length > 100) {
              throw new AppError(400, 'INVALID_IDS', 'Las notificaciones indicadas no son válidas.');
            }
            ids.push(rawId);
          }
        }
        const now = clock();
        const markedCount = await repo.markNotificationsRead(person.id, ids, now.toISOString());
        return jsonResponse(200, { markedCount } satisfies MarkNotificationsReadResponse);
      }

      case '/admin/login': {
        if (method !== 'POST') throw methodNotAllowed('POST');
        const body = parseBodyObject(request.body);

        // 1) Contraseña maestra: sesión de administrador genérica.
        if (body.password !== undefined) {
          if (typeof body.password !== 'string' || body.password.length === 0) {
            throw new AppError(400, 'INVALID_CREDENTIALS', 'Escribe la contraseña de administrador.');
          }
          if (!verifyAdminPassword(body.password, secrets.adminPassword)) {
            await sleep(LOGIN_FAILURE_DELAY_MS);
            throw new AppError(401, 'INVALID_CREDENTIALS', 'La contraseña no es correcta.');
          }
          const session = createAdminSession(clock(), secrets.sessionSecret, 'admin', ADMIN_SESSION_TTL_MS);
          return jsonResponse(200, { ...session, name: ADMIN_NAME } satisfies AdminLoginResponse);
        }

        // 2) Link personal con rol admin (Admins), sin contraseña.
        const voterToken = headers['x-voter-token'];
        if (typeof voterToken === 'string' && voterToken.length > 0) {
          const person = resolveVoterToken(voterToken, secrets.linkSecret);
          const adminId = person?.id;
          if (!person || !isAdminPersonId(adminId)) {
            await sleep(LOGIN_FAILURE_DELAY_MS);
            throw new AppError(
              401,
              'NOT_ADMIN',
              'Este acceso no tiene permisos de administrador.',
            );
          }
          const session = createAdminSession(clock(), secrets.sessionSecret, adminId, ADMIN_SESSION_TTL_MS);
          return jsonResponse(200, { ...session, name: person.name } satisfies AdminLoginResponse);
        }

        throw new AppError(
          400,
          'INVALID_CREDENTIALS',
          'Escribe la contraseña de administrador o entra desde tu nombre con permisos de admin.',
        );
      }

      case '/admin/overview': {
        if (method !== 'GET') throw methodNotAllowed('GET');
        const admin = requireAdmin(headers);
        return jsonResponse(200, await buildAdminOverview(admin, clock()));
      }

      case '/admin/results': {
        if (method !== 'GET') throw methodNotAllowed('GET');
        requireAdmin(headers);
        return jsonResponse(200, await buildAdminResults(clock()));
      }

      case '/admin/links': {
        if (method !== 'GET') throw methodNotAllowed('GET');
        requireAdmin(headers);
        return jsonResponse(200, { path: '/v' } satisfies AdminLinksResponse);
      }

      case '/admin/notifications': {
        if (method !== 'POST') throw methodNotAllowed('POST');
        const admin = requireAdmin(headers);
        const body = parseBodyObject(request.body);
        return jsonResponse(200, await handleSendReminder(body, clock(), admin));
      }

      default:
        throw new AppError(404, 'NOT_FOUND', 'El recurso solicitado no existe.');
    }
  }

  return {
    async handle(request: ApiRequest): Promise<ApiResponse> {
      try {
        return await route(request);
      } catch (error) {
        if (isAppError(error)) return errorResponse(error);
        onUnexpectedError(error);
        return errorResponse(
          new AppError(500, 'INTERNAL_ERROR', 'Algo salió mal. Inténtalo de nuevo en unos minutos.'),
        );
      }
    },
  };
}
