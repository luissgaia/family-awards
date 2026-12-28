import { describe, expect, it } from 'vitest';
import { createApp, nominationOptionId, type ApiResponse } from '../amplify/functions/api/app';
import { MemoryRepository } from '../amplify/functions/api/memory-repository';
import { MemoryPhotoStorage } from '../amplify/functions/api/photo-storage';
import { deriveVoterToken, type Secrets } from '../amplify/functions/api/security';
import { PEOPLE } from '../shared/people';
import { PHOTO_LIMITS } from '../shared/photos';
import { CHOICE_QUESTIONS, FIXED_VOTE_QUESTIONS, MESSAGE_QUESTIONS, OPEN_QUESTIONS, PERSON_QUESTIONS, QUESTIONS } from '../shared/questions';
import { getPhase } from '../shared/schedule';
import type {
  AdminLinksResponse,
  AdminOverview,
  AdminResultsResponse,
  MarkNotificationsReadResponse,
  PeopleResponse,
  PhotoUploadResponse,
  SendReminderResponse,
  VoterState,
} from '../shared/types';

const SECRETS: Secrets = {
  adminPassword: 'test-admin-password-123',
  linkSecret: 'test-link-secret-0123456789abcdefghijklmnopqrstuvwxyz',
  sessionSecret: 'test-session-secret-0123456789abcdefghijklmnopqrstuvwxyz',
};

const NOMINATIONS_TIME = '2026-12-15T12:00:00-06:00';
const FINAL_TIME = '2026-12-26T10:00:00-06:00';
const CLOSED_TIME = '2026-12-30T00:00:01-06:00';

function setup(initialNow = NOMINATIONS_TIME, secrets: Secrets = SECRETS) {
  const repo = new MemoryRepository();
  const photoStorage = new MemoryPhotoStorage();
  let now = new Date(initialNow);
  let failureDelayCalls = 0;
  let idCounter = 0;
  const app = createApp({
    repo,
    photoStorage,
    secrets,
    clock: () => new Date(now.getTime()),
    sleep: async () => {
      failureDelayCalls += 1;
    },
    generateId: () => `notif-${String(++idCounter).padStart(6, '0')}`,
    onUnexpectedError: () => undefined,
  });

  async function call(
    method: string,
    path: string,
    options: {
      token?: string;
      adminToken?: string;
      body?: unknown;
      rawBody?: string;
      headers?: Record<string, string>;
    } = {},
  ): Promise<ApiResponse> {
    const headers: Record<string, string> = { ...(options.headers ?? {}) };
    if (options.token) headers['x-voter-token'] = options.token;
    if (options.adminToken) headers.authorization = `Bearer ${options.adminToken}`;
    return app.handle({
      method,
      path,
      headers,
      body: options.rawBody ?? (options.body === undefined ? undefined : JSON.stringify(options.body)),
    });
  }

  async function loginAdmin(): Promise<string> {
    const response = await call('POST', '/admin/login', {
      body: { password: secrets.adminPassword },
    });
    expect(response.statusCode).toBe(200);
    return JSON.parse(response.body).token as string;
  }

  return {
    app,
    repo,
    photoStorage,
    call,
    loginAdmin,
    setNow: (value: string) => {
      now = new Date(value);
    },
    getNow: () => new Date(now.getTime()),
    getFailureDelayCalls: () => failureDelayCalls,
  };
}

function parse<T>(response: ApiResponse): T {
  return JSON.parse(response.body) as T;
}

function tokenFor(personId: string, secrets: Secrets = SECRETS): string {
  return deriveVoterToken(personId, secrets.linkSecret);
}

async function completeNominations(
  ctx: ReturnType<typeof setup>,
  personId: string,
  suffix = personId,
): Promise<void> {
  const token = tokenFor(personId);
  for (const question of PERSON_QUESTIONS) {
    const response = await ctx.call('POST', '/votes', {
      token,
      body: { questionId: question.id, optionId: 'elena' },
    });
    expect(response.statusCode).toBe(201);
  }
  for (const question of CHOICE_QUESTIONS) {
    const response = await ctx.call('POST', '/votes', {
      token,
      body: { questionId: question.id, optionId: question.choices?.[0]?.id ?? 'gta-vi' },
    });
    expect(response.statusCode).toBe(201);
  }
  for (const question of OPEN_QUESTIONS) {
    const response = await ctx.call('POST', '/nominations', {
      token,
      body: { questionId: question.id, text: `Respuesta de ${suffix} para ${question.id}` },
    });
    expect(response.statusCode).toBe(201);
  }
  for (const question of MESSAGE_QUESTIONS) {
    const response = await ctx.call('POST', '/nominations', {
      token,
      body: { questionId: question.id, text: `Mensaje de ${suffix} para cerrar el año` },
    });
    expect(response.statusCode).toBe(201);
  }
}

async function completeFinals(ctx: ReturnType<typeof setup>, personId: string, optionIdByQuestion: Record<string, string>): Promise<void> {
  const token = tokenFor(personId);
  for (const question of OPEN_QUESTIONS) {
    const response = await ctx.call('POST', '/votes', {
      token,
      body: { questionId: question.id, optionId: optionIdByQuestion[question.id] },
    });
    expect(response.statusCode).toBe(201);
  }
}

describe('salud, CORS y rutas', () => {
  it('responde health sin autenticación y preflight OPTIONS con CORS', async () => {
    const ctx = setup();
    const health = await ctx.call('GET', '/health');
    expect(health.statusCode).toBe(200);
    expect(parse<{ ok: boolean; service: string }>(health)).toMatchObject({
      ok: true,
      service: 'family-awards-api',
    });
    expect(health.headers['cache-control']).toBe('no-store');

    const options = await ctx.call('OPTIONS', '/votes');
    expect(options.statusCode).toBe(204);
    expect(options.headers['access-control-allow-origin']).toBe('*');
    expect(options.headers['access-control-allow-headers']).toContain('X-Voter-Token');
    expect(options.headers['access-control-allow-headers']).toContain('Authorization');
  });

  it('responde 405 con Allow y 404 en rutas desconocidas', async () => {
    const ctx = setup();
    const wrongMethod = await ctx.call('POST', '/health');
    expect(wrongMethod.statusCode).toBe(405);
    expect(wrongMethod.headers.Allow).toBe('GET');

    const unknown = await ctx.call('GET', '/no-existe');
    expect(unknown.statusCode).toBe(404);
    expect(parse<{ error: { code: string } }>(unknown).error.code).toBe('NOT_FOUND');
  });

  it('tolera una diagonal final en las rutas', async () => {
    const ctx = setup();
    const response = await ctx.call('GET', '/health/');
    expect(response.statusCode).toBe(200);
  });
});

describe('configuración de secretos', () => {
  it('falla cerrado si los secretos no están configurados, sin afectar /health', async () => {
    const ctx = setup(NOMINATIONS_TIME, {
      adminPassword: 'corta',
      linkSecret: 'corta',
      sessionSecret: 'corta',
    });
    const health = await ctx.call('GET', '/health');
    expect(health.statusCode).toBe(200);

    const me = await ctx.call('GET', '/me', { token: 'x'.repeat(43) });
    expect(me.statusCode).toBe(503);
    expect(parse<{ error: { code: string } }>(me).error.code).toBe('SERVER_NOT_CONFIGURED');

    const login = await ctx.call('POST', '/admin/login', { body: { password: 'corta' } });
    expect(login.statusCode).toBe(503);
  });
});

describe('acceso del votante', () => {
  it('rechaza token ausente, inválido o de otra persona', async () => {
    const ctx = setup();
    expect((await ctx.call('GET', '/me')).statusCode).toBe(401);
    expect((await ctx.call('GET', '/me', { token: 'no-es-un-token' })).statusCode).toBe(401);
    expect((await ctx.call('GET', '/me', { token: 'a'.repeat(43) })).statusCode).toBe(401);

    const valid = await ctx.call('GET', '/me', { token: tokenFor('cecilia') });
    expect(valid.statusCode).toBe(200);
    const state = parse<VoterState>(valid);
    expect(state.person).toEqual({ id: 'cecilia', name: 'Cecilia', alias: null, photoUrl: null });
    expect(state.canAccessAdmin).toBe(false);
    expect(state.phase).toBe('nominations');
    expect(state.requiredActions).toBe(15);
    expect(state.completedActions).toBe(0);
    expect(state.questions).toHaveLength(15);
    expect(state.notifications).toEqual([]);

    const victor = parse<VoterState>(await ctx.call('GET', '/me', { token: tokenFor('victor') }));
    expect(victor.canAccessAdmin).toBe(true);
  });

  it('entrega la papeleta inicial: 11 preguntas por persona con 10 opciones, 3 abiertas y 1 mensaje sorpresa', async () => {
    const ctx = setup();
    const state = parse<VoterState>(await ctx.call('GET', '/me', { token: tokenFor('cecilia') }));
    expect(state.questions).toHaveLength(QUESTIONS.length);
    expect(state.questions).toHaveLength(15);
    expect(state.questions.map((question) => question.id)).toEqual(QUESTIONS.map((question) => question.id));
    expect(state.questions.filter((question) => question.type === 'person')).toHaveLength(11);
    expect(state.questions.filter((question) => question.type === 'choice')).toHaveLength(0);
    expect(state.questions.filter((question) => question.type === 'open')).toHaveLength(3);
    expect(state.questions.filter((question) => question.type === 'message')).toHaveLength(1);
    const messageQuestion = state.questions.find((question) => question.type === 'message')!;
    expect(messageQuestion).toMatchObject({
      id: 'mensaje',
      number: 15,
      category: 'Sorpresa',
      canNominate: true,
      canVote: false,
      voteKind: null,
      options: [],
      myNomination: null,
    });

    for (const question of state.questions) {
      if (question.type === 'person') {
        expect(question.canVote).toBe(true);
        expect(question.canNominate).toBe(false);
        expect(question.voteKind).toBe('person');
        expect(question.options).toHaveLength(PEOPLE.length);
        expect(question.options).toHaveLength(10);
        expect(question.options.map((option) => option.label)).toEqual(PEOPLE.map((person) => person.name));
      } else if (question.type === 'choice') {
        expect(question.canVote).toBe(true);
        expect(question.canNominate).toBe(false);
        expect(question.voteKind).toBe('choice');
        expect(question.myNomination).toBeNull();
      } else {
        expect(question.canVote).toBe(false);
        expect(question.canNominate).toBe(true);
        expect(question.voteKind).toBeNull();
        expect(question.options).toEqual([]);
        expect(question.myNomination).toBeNull();
      }
      expect(question.myVote).toBeNull();
    }
  });

  it('no acepta métodos incorrectos en rutas de votante', async () => {
    const ctx = setup();
    const token = tokenFor('cecilia');
    const response = await ctx.call('POST', '/me', { token });
    expect(response.statusCode).toBe(405);
    expect(response.headers.Allow).toBe('GET');
  });
});

describe('votos por persona', () => {
  it('registra un solo voto por pregunta y no permite editarlo', async () => {
    const ctx = setup();
    const token = tokenFor('cecilia');

    const first = await ctx.call('POST', '/votes', {
      token,
      body: { questionId: 'chismoso', optionId: 'elena' },
    });
    expect(first.statusCode).toBe(201);
    expect(parse(first)).toEqual({ ok: true });

    const again = await ctx.call('POST', '/votes', {
      token,
      body: { questionId: 'chismoso', optionId: 'daniel' },
    });
    expect(again.statusCode).toBe(409);
    expect(parse<{ error: { code: string } }>(again).error.code).toBe('ALREADY_ANSWERED');

    const state = parse<VoterState>(await ctx.call('GET', '/me', { token }));
    const question = state.questions.find((item) => item.id === 'chismoso')!;
    expect(question.myVote).toMatchObject({
      optionId: 'elena',
      optionLabel: 'Elena',
      kind: 'person',
    });
    expect(question.canVote).toBe(false);
    expect(question.voteKind).toBeNull();
    expect(question.options).toEqual([]);
    expect(state.completedActions).toBe(1);
  });

  it('valida pregunta, opción y cuerpo de la solicitud', async () => {
    const ctx = setup();
    const token = tokenFor('cecilia');

    const badQuestion = await ctx.call('POST', '/votes', {
      token,
      body: { questionId: 'no-existe', optionId: 'elena' },
    });
    expect(badQuestion.statusCode).toBe(400);

    const badOption = await ctx.call('POST', '/votes', {
      token,
      body: { questionId: 'chismoso', optionId: 'messi' },
    });
    expect(badOption.statusCode).toBe(400);

    const disabledPerson = await ctx.call('POST', '/votes', {
      token,
      body: { questionId: 'chismoso', optionId: 'victor' },
    });
    expect(disabledPerson.statusCode).toBe(201);

    const badJson = await ctx.call('POST', '/votes', { token, rawBody: '{nope' });
    expect(badJson.statusCode).toBe(400);

    const arrayBody = await ctx.call('POST', '/votes', { token, rawBody: '["x"]' });
    expect(arrayBody.statusCode).toBe(400);

    const noAuth = await ctx.call('POST', '/votes', {
      body: { questionId: 'chismoso', optionId: 'elena' },
    });
    expect(noAuth.statusCode).toBe(401);

    const tooBig = await ctx.call('POST', '/votes', {
      token,
      rawBody: JSON.stringify({ questionId: 'chismoso', optionId: 'elena', padding: 'x'.repeat(20_000) }),
    });
    expect(tooBig.statusCode).toBe(413);
  });

  it('mantiene privacidad entre votantes: cada quien ve solo su voto', async () => {
    const ctx = setup();
    await ctx.call('POST', '/votes', {
      token: tokenFor('cecilia'),
      body: { questionId: 'tragon', optionId: 'jorge' },
    });
    const cecilia = parse<VoterState>(await ctx.call('GET', '/me', { token: tokenFor('cecilia') }));
    const daniel = parse<VoterState>(await ctx.call('GET', '/me', { token: tokenFor('daniel') }));
    expect(cecilia.questions.find((q) => q.id === 'tragon')!.myVote?.optionLabel).toBe('Jorge');
    const danielQuestion = daniel.questions.find((q) => q.id === 'tragon')!;
    expect(danielQuestion.myVote).toBeNull();
    expect(danielQuestion.canVote).toBe(true);
    expect(danielQuestion.options.map((option) => option.label)).toContain('Jorge');
    expect(JSON.stringify(danielQuestion)).not.toContain('optionLabel');
    expect(JSON.stringify(danielQuestion)).not.toContain('castAt');
  });
});

describe('postulaciones de preguntas abiertas', () => {
  it('guarda una sola postulación por pregunta, limpia espacios y bloquea edición', async () => {
    const ctx = setup();
    const token = tokenFor('cecilia');
    const response = await ctx.call('POST', '/nominations', {
      token,
      body: { questionId: 'gatada', text: '  Elena   llegó al baile\ncon dos pasteles y un mariachi  ' },
    });
    expect(response.statusCode).toBe(201);

    const again = await ctx.call('POST', '/nominations', {
      token,
      body: { questionId: 'gatada', text: 'Otra versión distinta' },
    });
    expect(again.statusCode).toBe(409);
    expect(parse<{ error: { code: string } }>(again).error.code).toBe('ALREADY_ANSWERED');

    const state = parse<VoterState>(await ctx.call('GET', '/me', { token }));
    const gatada = state.questions.find((q) => q.id === 'gatada')!;
    expect(gatada.myNomination?.text).toBe('Elena llegó al baile con dos pasteles y un mariachi');
    expect(gatada.canNominate).toBe(false);
    expect(gatada.canVote).toBe(false);
    expect(state.completedActions).toBe(1);

    const acontecimiento = state.questions.find((q) => q.id === 'acontecimiento')!;
    expect(acontecimiento.canNominate).toBe(true);
    expect(acontecimiento.myNomination).toBeNull();
  });

  it('valida longitud, tipo de pregunta y fase', async () => {
    const ctx = setup();
    const token = tokenFor('cecilia');

    const tooShort = await ctx.call('POST', '/nominations', {
      token,
      body: { questionId: 'gatada', text: '  a  ' },
    });
    expect(tooShort.statusCode).toBe(400);
    expect(parse<{ error: { code: string } }>(tooShort).error.code).toBe('INVALID_TEXT');

    const tooLong = await ctx.call('POST', '/nominations', {
      token,
      body: { questionId: 'gatada', text: 'a'.repeat(281) },
    });
    expect(tooLong.statusCode).toBe(400);

    const personQuestion = await ctx.call('POST', '/nominations', {
      token,
      body: { questionId: 'chismoso', text: 'Texto que no aplica' },
    });
    expect(personQuestion.statusCode).toBe(400);
    expect(parse<{ error: { code: string } }>(personQuestion).error.code).toBe('NOT_OPEN_QUESTION');

    const missingText = await ctx.call('POST', '/nominations', {
      token,
      body: { questionId: 'gatada', text: 123 },
    });
    expect(missingText.statusCode).toBe(400);

    const wrongQuestion = await ctx.call('POST', '/nominations', {
      token,
      body: { questionId: 'otra', text: 'Texto válido' },
    });
    expect(wrongQuestion.statusCode).toBe(400);
  });

  it('oculta las postulaciones de otras personas durante la fase de postulaciones', async () => {
    const ctx = setup();
    await ctx.call('POST', '/nominations', {
      token: tokenFor('cecilia'),
      body: { questionId: 'gatada', text: 'La vez del pastel volador de Elena' },
    });
    const daniel = await ctx.call('GET', '/me', { token: tokenFor('daniel') });
    expect(daniel.statusCode).toBe(200);
    expect(daniel.body).not.toContain('pastel volador');
    expect(parse<VoterState>(daniel).questions.find((q) => q.id === 'gatada')!.myNomination).toBeNull();
  });

  it('no permite votar preguntas abiertas durante la fase de postulaciones', async () => {
    const ctx = setup();
    const response = await ctx.call('POST', '/votes', {
      token: tokenFor('cecilia'),
      body: { questionId: 'gatada', optionId: 'n_cualquiera' },
    });
    expect(response.statusCode).toBe(403);
    expect(parse<{ error: { code: string } }>(response).error.code).toBe('PHASE_NOT_OPEN');
  });

  it('rechaza postulaciones cuando ya cerró el periodo', async () => {
    const ctx = setup();
    ctx.setNow(FINAL_TIME);
    const response = await ctx.call('POST', '/nominations', {
      token: tokenFor('cecilia'),
      body: { questionId: 'gatada', text: 'Elena y el pastel' },
    });
    expect(response.statusCode).toBe(403);
    expect(parse<{ error: { code: string } }>(response).error.code).toBe('PHASE_CLOSED');
  });
});

describe('fase final de preguntas abiertas', () => {
  it('activa las postulaciones como opciones únicas, ordenadas y anónimas del 24 al 29 de diciembre', async () => {
    const ctx = setup();
    await ctx.call('POST', '/nominations', {
      token: tokenFor('cecilia'),
      body: { questionId: 'gatada', text: 'Elena y el pastel volador' },
    });
    ctx.setNow('2026-12-15T12:00:01-06:00');
    await ctx.call('POST', '/nominations', {
      token: tokenFor('daniel'),
      body: { questionId: 'gatada', text: '  elena y el pastel volador ' },
    });
    ctx.setNow('2026-12-15T12:00:02-06:00');
    await ctx.call('POST', '/nominations', {
      token: tokenFor('laura'),
      body: { questionId: 'gatada', text: 'Daniel cantando en la posada' },
    });
    await ctx.call('POST', '/nominations', {
      token: tokenFor('tomas'),
      body: { questionId: 'gatada', text: 'Isabel y la piñata épica' },
    });

    ctx.setNow(FINAL_TIME);
    const state = parse<VoterState>(await ctx.call('GET', '/me', { token: tokenFor('mariana') }));
    expect(state.phase).toBe('final');
    // Mariana no nominó y solo "gatada" tiene postulaciones: 1 voto final + 1 mensaje sorpresa.
    expect(state.requiredActions).toBe(2);
    expect(state.completedActions).toBe(0);

    // Los votos de opción múltiple ya cerraron en fase final.
    const chismoso = state.questions.find((q) => q.id === 'chismoso')!;
    expect(chismoso.canVote).toBe(false);
    expect(chismoso.voteKind).toBeNull();

    const gatada = state.questions.find((q) => q.id === 'gatada')!;
    expect(gatada.canVote).toBe(true);
    expect(gatada.voteKind).toBe('final');
    expect(gatada.options.map((option) => option.label)).toEqual([
      'Daniel cantando en la posada',
      'Elena y el pastel volador',
      'Isabel y la piñata épica',
    ]);
    expect(gatada.options.every((option) => !option.isOwnNomination)).toBe(true);
    // No se expone quién escribió cada postulación.
    expect(JSON.stringify(gatada.options)).not.toContain('cecilia');
    expect(JSON.stringify(gatada.options)).not.toContain('daniel');

    const acontecimiento = state.questions.find((q) => q.id === 'acontecimiento')!;
    expect(acontecimiento.canVote).toBe(false);
    expect(acontecimiento.voteKind).toBeNull();
    expect(acontecimiento.options).toEqual([]);
  });

  it('permite votar una sola vez por una opción finalista y conserva la postulación propia', async () => {
    const ctx = setup();
    const ceciliaToken = tokenFor('cecilia');
    await ctx.call('POST', '/nominations', {
      token: ceciliaToken,
      body: { questionId: 'gatada', text: 'Elena y el pastel volador' },
    });
    await ctx.call('POST', '/nominations', {
      token: tokenFor('daniel'),
      body: { questionId: 'gatada', text: 'Daniel cantando en la posada' },
    });

    ctx.setNow(FINAL_TIME);
    const marianaState = parse<VoterState>(await ctx.call('GET', '/me', { token: tokenFor('mariana') }));
    const options = marianaState.questions.find((q) => q.id === 'gatada')!.options;
    const target = options.find((option) => option.label === 'Daniel cantando en la posada')!;

    const vote = await ctx.call('POST', '/votes', {
      token: tokenFor('mariana'),
      body: { questionId: 'gatada', optionId: target.id },
    });
    expect(vote.statusCode).toBe(201);

    const again = await ctx.call('POST', '/votes', {
      token: tokenFor('mariana'),
      body: { questionId: 'gatada', optionId: options.find((option) => option.id !== target.id)!.id },
    });
    expect(again.statusCode).toBe(409);

    const invalid = await ctx.call('POST', '/votes', {
      token: tokenFor('mariana'),
      body: { questionId: 'gatada', optionId: 'n_no_existe' },
    });
    expect(invalid.statusCode).toBe(400);

    const after = parse<VoterState>(await ctx.call('GET', '/me', { token: tokenFor('mariana') }));
    const gatada = after.questions.find((q) => q.id === 'gatada')!;
    expect(gatada.myVote).toMatchObject({
      optionId: target.id,
      optionLabel: 'Daniel cantando en la posada',
      kind: 'final',
    });
    expect(gatada.myNomination).toBeNull();
    expect(gatada.canVote).toBe(false);
    expect(gatada.options).toEqual([]);

    const cecilia = parse<VoterState>(await ctx.call('GET', '/me', { token: ceciliaToken }));
    const ceciliaGatada = cecilia.questions.find((q) => q.id === 'gatada')!;
    expect(ceciliaGatada.myNomination?.text).toBe('Elena y el pastel volador');
    expect(ceciliaGatada.myVote).toBeNull();

    // Otra persona puede votar por la misma opción sin problema.
    const secondVoter = await ctx.call('POST', '/votes', {
      token: tokenFor('victor'),
      body: { questionId: 'gatada', optionId: target.id },
    });
    expect(secondVoter.statusCode).toBe(201);
  });

  it('permite votar por la postulación propia si quedó como finalista', async () => {
    const ctx = setup();
    const ceciliaToken = tokenFor('cecilia');
    await ctx.call('POST', '/nominations', {
      token: ceciliaToken,
      body: { questionId: 'acontecimiento', text: 'La posada en casa de Laura' },
    });
    ctx.setNow(FINAL_TIME);
    const state = parse<VoterState>(await ctx.call('GET', '/me', { token: ceciliaToken }));
    const q = state.questions.find((item) => item.id === 'acontecimiento')!;
    expect(q.options).toHaveLength(1);
    expect(q.options[0]!.isOwnNomination).toBe(true);
    const response = await ctx.call('POST', '/votes', {
      token: ceciliaToken,
      body: { questionId: 'acontecimiento', optionId: q.options[0]!.id },
    });
    expect(response.statusCode).toBe(201);
  });

  it('no deja a nadie pendiente en una pregunta abierta que quedó sin postulaciones', async () => {
    const ctx2 = setup();
    const token = tokenFor('cecilia');
    for (const question of PERSON_QUESTIONS) {
      await ctx2.call('POST', '/votes', { token, body: { questionId: question.id, optionId: 'isabel' } });
    }
    for (const question of CHOICE_QUESTIONS) {
      await ctx2.call('POST', '/votes', { token, body: { questionId: question.id, optionId: 'gta-vi' } });
    }
    await ctx2.call('POST', '/nominations', {
      token,
      body: { questionId: 'gatada', text: 'La gatada de Cecilia' },
    });
    await ctx2.call('POST', '/nominations', {
      token,
      body: { questionId: 'mensaje', text: 'Gracias por este año en familia' },
    });
    // "acontecimiento" queda sin ninguna postulación.
    ctx2.setNow(FINAL_TIME);
    const state = parse<VoterState>(await ctx2.call('GET', '/me', { token }));
    // En fase final solo cuenta 1 voto final posible (gatada) + 1 mensaje sorpresa (ya enviado).
    expect(state.requiredActions).toBe(2);
    expect(state.completedActions).toBe(1);
    const gatada = state.questions.find((q) => q.id === 'gatada')!;
    const acontecimiento = state.questions.find((q) => q.id === 'acontecimiento')!;
    expect(gatada.canVote).toBe(true);
    expect(acontecimiento.canVote).toBe(false);
    expect(acontecimiento.options).toEqual([]);
    await ctx2.call('POST', '/votes', {
      token,
      body: { questionId: 'gatada', optionId: gatada.options[0]!.id },
    });
    const done = parse<VoterState>(await ctx2.call('GET', '/me', { token }));
    expect(done.completedActions).toBe(2);
    expect(done.requiredActions).toBe(2);

    const adminToken = await ctx2.loginAdmin();
    const overview = parse<AdminOverview>(
      await ctx2.call('GET', '/admin/overview', { adminToken }),
    );
    const ceciliaStatus = overview.people.find((person) => person.id === 'cecilia')!;
    expect(ceciliaStatus).toMatchObject({ answeredActions: 2, requiredActions: 2, completed: true });
  });

  it('rechaza votos de opción múltiple durante la fase final', async () => {
    const ctx = setup(FINAL_TIME);
    const personVote = await ctx.call('POST', '/votes', {
      token: tokenFor('cecilia'),
      body: { questionId: 'chismoso', optionId: 'sofia' },
    });
    expect(personVote.statusCode).toBe(403);
    expect(parse<{ error: { code: string } }>(personVote).error.code).toBe('PHASE_CLOSED');
  });
});

describe('pregunta sorpresa: mensaje para cerrar el año', () => {
  it('guarda un solo mensaje por persona, lo bloquea y permite enviarlo también en la fase final', async () => {
    const ctx = setup();
    const token = tokenFor('cecilia');
    const before = parse<VoterState>(await ctx.call('GET', '/me', { token }));
    const mensaje = before.questions.find((question) => question.id === 'mensaje')!;
    expect(mensaje).toMatchObject({
      id: 'mensaje',
      number: 15,
      type: 'message',
      category: 'Sorpresa',
      canNominate: true,
      canVote: false,
      myNomination: null,
      myVote: null,
    });

    const tooShort = await ctx.call('POST', '/nominations', {
      token,
      body: { questionId: 'mensaje', text: '  a ' },
    });
    expect(tooShort.statusCode).toBe(400);
    const tooLong = await ctx.call('POST', '/nominations', {
      token,
      body: { questionId: 'mensaje', text: 'x'.repeat(501) },
    });
    expect(tooLong.statusCode).toBe(400);
    const asVote = await ctx.call('POST', '/votes', {
      token,
      body: { questionId: 'mensaje', optionId: 'algo' },
    });
    expect(asVote.statusCode).toBe(400);
    expect(parse<{ error: { code: string } }>(asVote).error.code).toBe('NOT_VOTEABLE');

    const sent = await ctx.call('POST', '/nominations', {
      token,
      body: { questionId: 'mensaje', text: '  Gracias por este año, familia.\nLos quiero mucho.  ' },
    });
    expect(sent.statusCode).toBe(201);
    const again = await ctx.call('POST', '/nominations', {
      token,
      body: { questionId: 'mensaje', text: 'Otro mensaje distinto' },
    });
    expect(again.statusCode).toBe(409);
    expect(parse<{ error: { code: string } }>(again).error.code).toBe('ALREADY_ANSWERED');

    const after = parse<VoterState>(await ctx.call('GET', '/me', { token }));
    const messageAfter = after.questions.find((question) => question.id === 'mensaje')!;
    expect(messageAfter.myNomination?.text).toBe('Gracias por este año, familia. Los quiero mucho.');
    expect(messageAfter.canNominate).toBe(false);
    expect(messageAfter.myVote).toBeNull();
    expect(after.completedActions).toBe(1);

    // Otra persona puede enviarlo durante la fase final si no lo envió antes.
    ctx.setNow(FINAL_TIME);
    const danielToken = tokenFor('daniel');
    const danielBefore = parse<VoterState>(await ctx.call('GET', '/me', { token: danielToken }));
    const danielMessage = danielBefore.questions.find((question) => question.id === 'mensaje')!;
    expect(danielMessage.canNominate).toBe(true);
    const danielSent = await ctx.call('POST', '/nominations', {
      token: danielToken,
      body: { questionId: 'mensaje', text: 'Un abrazo enorme para todos este año.' },
    });
    expect(danielSent.statusCode).toBe(201);

    ctx.setNow(CLOSED_TIME);
    const late = await ctx.call('POST', '/nominations', {
      token: tokenFor('mariana'),
      body: { questionId: 'mensaje', text: 'Mensaje demasiado tarde' },
    });
    expect(late.statusCode).toBe(403);
    expect(parse<{ error: { code: string } }>(late).error.code).toBe('PHASE_CLOSED');
  });
});

describe('límites de fechas y cierre', () => {
  it('calcula las fases exactamente en los límites de diciembre (hora de México)', () => {
    expect(getPhase(new Date('2026-12-23T23:59:59.999-06:00'))).toBe('nominations');
    expect(getPhase(new Date('2026-12-24T00:00:00.000-06:00'))).toBe('final');
    expect(getPhase(new Date('2026-12-29T23:59:59.999-06:00'))).toBe('final');
    expect(getPhase(new Date('2026-12-30T00:00:00.000-06:00'))).toBe('closed');
    expect(getPhase(new Date('2026-12-14T17:00:00-06:00'))).toBe('nominations');
  });

  it('cierra todo después del 29 de diciembre pero conserva las respuestas propias', async () => {
    const ctx = setup();
    await completeNominations(ctx, 'cecilia');
    ctx.setNow(FINAL_TIME);
    const finalState = parse<VoterState>(await ctx.call('GET', '/me', { token: tokenFor('cecilia') }));
    const finals = finalState.questions.filter((question) => question.type === 'open');
    for (const question of finals) {
      const target = question.options[0]!;
      await ctx.call('POST', '/votes', {
        token: tokenFor('cecilia'),
        body: { questionId: question.id, optionId: target.id },
      });
    }
    expect(parse<VoterState>(await ctx.call('GET', '/me', { token: tokenFor('cecilia') })).completedActions).toBe(4);

    ctx.setNow(CLOSED_TIME);
    const closed = parse<VoterState>(await ctx.call('GET', '/me', { token: tokenFor('cecilia') }));
    expect(closed.phase).toBe('closed');
    expect(closed.requiredActions).toBe(4);
    expect(closed.completedActions).toBe(4);
    for (const question of closed.questions) {
      expect(question.canVote).toBe(false);
      expect(question.canNominate).toBe(false);
      expect(question.options).toEqual([]);
      if (question.type === 'message') {
        expect(question.myVote).toBeNull();
        expect(question.myNomination).not.toBeNull();
      } else {
        expect(question.myVote).not.toBeNull();
      }
    }
    expect(closed.questions.filter((q) => q.type === 'open').every((q) => q.myNomination !== null)).toBe(true);

    const latePersonVote = await ctx.call('POST', '/votes', {
      token: tokenFor('daniel'),
      body: { questionId: 'chismoso', optionId: 'cecilia' },
    });
    expect(latePersonVote.statusCode).toBe(403);
    expect(parse<{ error: { code: string } }>(latePersonVote).error.code).toBe('PHASE_CLOSED');

    const lateFinalVote = await ctx.call('POST', '/votes', {
      token: tokenFor('daniel'),
      body: { questionId: 'gatada', optionId: 'n_cualquiera' },
    });
    expect(lateFinalVote.statusCode).toBe(403);

    const lateNomination = await ctx.call('POST', '/nominations', {
      token: tokenFor('daniel'),
      body: { questionId: 'gatada', text: 'Demasiado tarde' },
    });
    expect(lateNomination.statusCode).toBe(403);
  });
});

describe('administración', () => {
  it('valida la contraseña, aplica un retraso en fallos y emite una sesión con caducidad', async () => {
    const ctx = setup();
    const wrong = await ctx.call('POST', '/admin/login', { body: { password: 'incorrecta' } });
    expect(wrong.statusCode).toBe(401);
    expect(ctx.getFailureDelayCalls()).toBe(1);

    const empty = await ctx.call('POST', '/admin/login', { body: { password: '' } });
    expect(empty.statusCode).toBe(400);

    const login = await ctx.call('POST', '/admin/login', { body: { password: SECRETS.adminPassword } });
    expect(login.statusCode).toBe(200);
    const session = parse<{ token: string; expiresAt: string; name: string }>(login);
    expect(session.name).toBe('Admin');
    expect(session.token.split('.')).toHaveLength(5);
    expect(session.token.split('.')[1]).toBe('admin');
    expect(new Date(session.expiresAt).getTime() - ctx.getNow().getTime()).toBe(12 * 60 * 60 * 1000);

    const overview = await ctx.call('GET', '/admin/overview', { adminToken: session.token });
    expect(overview.statusCode).toBe(200);

    // Token manipulado
    const tampered = `${session.token.slice(0, -1)}${session.token.endsWith('A') ? 'B' : 'A'}`;
    expect((await ctx.call('GET', '/admin/overview', { adminToken: tampered })).statusCode).toBe(401);

    // Vence a las 12 horas exactas
    ctx.setNow(new Date(ctx.getNow().getTime() + 12 * 60 * 60 * 1000).toISOString());
    expect((await ctx.call('GET', '/admin/overview', { adminToken: session.token })).statusCode).toBe(401);
  });

  it('permite entrar como admin con el link personal de Laura o Víctor, sin contraseña', async () => {
    const ctx = setup();

    // Laura: su link personal emite una sesión de administrador firmada como Laura.
    const lauraLogin = await ctx.call('POST', '/admin/login', {
      token: tokenFor('laura'),
      body: {},
    });
    expect(lauraLogin.statusCode).toBe(200);
    const lauraSession = parse<{ token: string; expiresAt: string; name: string }>(lauraLogin);
    expect(lauraSession.name).toBe('Laura');
    expect(lauraSession.token.split('.')[1]).toBe('laura');

    const overview = parse<AdminOverview>(
      await ctx.call('GET', '/admin/overview', { adminToken: lauraSession.token }),
    );
    expect(overview.admin.name).toBe('Laura');
    expect(overview.stats.total).toBe(10);

    const links = await ctx.call('GET', '/admin/links', { adminToken: lauraSession.token });
    expect(links.statusCode).toBe(200);
    expect(parse<AdminLinksResponse>(links)).toEqual({ path: '/v' });

    // Recordatorio predeterminado firmado por Laura y registrado como creado por él.
    const send = await ctx.call('POST', '/admin/notifications', {
      adminToken: lauraSession.token,
      body: { personIds: ['daniel'] },
    });
    expect(send.statusCode).toBe(200);
    const daniel = parse<VoterState>(await ctx.call('GET', '/me', { token: tokenFor('daniel') }));
    expect(daniel.notifications[0]).toMatchObject({ createdBy: 'Laura', readAt: null });
    expect(daniel.notifications[0]!.message).toContain('Laura te recuerda');
    expect(ctx.repo.snapshot().notifications[0]!.createdBy).toBe('Laura');

    // Víctor también puede entrar desde su link personal y queda identificado como Víctor.
    const victorLogin = await ctx.call('POST', '/admin/login', {
      token: tokenFor('victor'),
      body: {},
    });
    expect(victorLogin.statusCode).toBe(200);
    const victorSession = parse<{ token: string; name: string }>(victorLogin);
    expect(victorSession.name).toBe('Víctor');
    const victorOverview = parse<AdminOverview>(
      await ctx.call('GET', '/admin/overview', { adminToken: victorSession.token }),
    );
    expect(victorOverview.admin.name).toBe('Víctor');

    // Una persona sin rol admin no puede canjear su link por una sesión de admin.
    const notAdmin = await ctx.call('POST', '/admin/login', {
      token: tokenFor('cecilia'),
      body: {},
    });
    expect(notAdmin.statusCode).toBe(401);
    expect(parse<{ error: { code: string } }>(notAdmin).error.code).toBe('NOT_ADMIN');
    expect(ctx.getFailureDelayCalls()).toBe(1);

    const invalidLink = await ctx.call('POST', '/admin/login', {
      token: 'x'.repeat(43),
      body: {},
    });
    expect(invalidLink.statusCode).toBe(401);
    expect(parse<{ error: { code: string } }>(invalidLink).error.code).toBe('NOT_ADMIN');

    // Sin contraseña y sin link tampoco hay acceso.
    const emptyLogin = await ctx.call('POST', '/admin/login', { body: {} });
    expect(emptyLogin.statusCode).toBe(400);
  });

  it('marca canAccessAdmin solo para Admins en su papeleta', async () => {
    const ctx = setup();
    for (const person of PEOPLE) {
      const state = parse<VoterState>(
        await ctx.call('GET', '/me', { token: tokenFor(person.id) }),
      );
      expect(state.canAccessAdmin).toBe(person.id === 'victor' || person.id === 'laura');
    }
  });

  it('no acepta tokens de votante ni acceso sin sesión en rutas de admin', async () => {
    const ctx = setup();
    expect((await ctx.call('GET', '/admin/overview')).statusCode).toBe(401);
    expect((await ctx.call('GET', '/admin/links')).statusCode).toBe(401);
    expect((await ctx.call('POST', '/admin/notifications', { body: {} })).statusCode).toBe(401);
    expect(
      (await ctx.call('GET', '/admin/links', { adminToken: tokenFor('victor') })).statusCode,
    ).toBe(401);
    // Un admin autenticado tampoco puede usar /me sin token de votante.
    const adminToken = await ctx.loginAdmin();
    expect((await ctx.call('GET', '/me', { adminToken })).statusCode).toBe(401);
  });

  it('expone un link general y permite obtener la sesión de votante al elegir un nombre', async () => {
    const ctx = setup();
    const adminToken = await ctx.loginAdmin();
    const response = await ctx.call('GET', '/admin/links', { adminToken });
    expect(response.statusCode).toBe(200);
    expect(parse<AdminLinksResponse>(response)).toEqual({ path: '/v' });

    for (const person of PEOPLE) {
      const sessionResponse = await ctx.call('POST', '/voter/session', {
        body: { personId: person.id },
      });
      expect(sessionResponse.statusCode).toBe(200);
      const session = parse<{ token: string; person: { id: string; name: string } }>(sessionResponse);
      expect(session.person).toEqual({ id: person.id, name: person.name });
      expect(session.token).toBe(tokenFor(person.id));
      const me = parse<VoterState>(await ctx.call('GET', '/me', { token: session.token }));
      expect(me.person.id).toBe(person.id);
    }

    const invalid = await ctx.call('POST', '/voter/session', { body: { personId: 'nadie' } });
    expect(invalid.statusCode).toBe(400);
    expect(parse<{ error: { code: string } }>(invalid).error.code).toBe('INVALID_PERSON');
    const missing = await ctx.call('POST', '/voter/session', { body: {} });
    expect(missing.statusCode).toBe(400);
    expect((await ctx.call('GET', '/voter/session')).statusCode).toBe(405);
  });

  it('muestra solo quién ha contestado, nunca las respuestas de los demás', async () => {
    const ctx = setup();
    const adminToken = await ctx.loginAdmin();
    await ctx.call('POST', '/nominations', {
      token: tokenFor('cecilia'),
      body: { questionId: 'gatada', text: 'TEXTO_SECRETO_DE_CECILIA_123' },
    });
    await ctx.call('POST', '/votes', {
      token: tokenFor('cecilia'),
      body: { questionId: 'chismoso', optionId: 'daniel' },
    });

    const response = await ctx.call('GET', '/admin/overview', { adminToken });
    expect(response.statusCode).toBe(200);
    const overview = parse<AdminOverview>(response);
    expect(overview.admin.name).toBe('Admin');
    expect(overview.phase).toBe('nominations');
    expect(overview.stats).toMatchObject({ total: 10, completed: 0, pending: 10, notStarted: 9 });
    const cecilia = overview.people.find((person) => person.id === 'cecilia')!;
    expect(cecilia).toMatchObject({ answeredActions: 2, requiredActions: 15, completed: false, started: true, pending: true });
    expect(cecilia.lastActivityAt).not.toBeNull();
    expect(overview.people.find((person) => person.id === 'daniel')).toMatchObject({
      answeredActions: 0,
      started: false,
      lastActivityAt: null,
    });

    // La respuesta de Cecilia (texto y voto) no aparece en ningún lugar del panel admin.
    expect(response.body).not.toContain('TEXTO_SECRETO_DE_CECILIA_123');
    expect(response.body).not.toContain('optionLabel');
    expect(response.body).not.toContain('myVote');
    expect(response.body).not.toContain('myNomination');
    const allowedKeys = [
      'id',
      'name',
      'alias',
      'photoUrl',
      'answeredActions',
      'requiredActions',
      'completed',
      'started',
      'pending',
      'lastActivityAt',
      'lastNotifiedAt',
    ];
    for (const person of overview.people) {
      expect(Object.keys(person).sort()).toEqual([...allowedKeys].sort());
    }
  });

  it('marca como al corriente solo cuando se completan las 15 acciones y luego los 4 votos finales', async () => {
    const ctx = setup();
    const adminToken = await ctx.loginAdmin();
    await completeNominations(ctx, 'cecilia');

    let overview = parse<AdminOverview>(await ctx.call('GET', '/admin/overview', { adminToken }));
    expect(overview.stats).toMatchObject({ completed: 1, pending: 9, notStarted: 9, completionPercent: 10 });
    expect(overview.people.find((person) => person.id === 'cecilia')).toMatchObject({
      answeredActions: 15,
      requiredActions: 15,
      completed: true,
      pending: false,
    });

    ctx.setNow(FINAL_TIME);
    const finalAdminToken = await ctx.loginAdmin();
    overview = parse<AdminOverview>(await ctx.call('GET', '/admin/overview', { adminToken: finalAdminToken }));
    expect(overview.phase).toBe('final');
    expect(overview.stats).toMatchObject({ completed: 0, pending: 10, notStarted: 9 });
    expect(overview.people.find((person) => person.id === 'cecilia')).toMatchObject({
      answeredActions: 1,
      requiredActions: 4,
      completed: false,
      pending: true,
      started: true,
    });

    const ceciliaState = parse<VoterState>(await ctx.call('GET', '/me', { token: tokenFor('cecilia') }));
    const choices: Record<string, string> = {};
    for (const question of ceciliaState.questions.filter((q) => q.type === 'open')) {
      choices[question.id] = question.options[0]!.id;
    }
    await completeFinals(ctx, 'cecilia', choices);

    overview = parse<AdminOverview>(
      await ctx.call('GET', '/admin/overview', { adminToken: finalAdminToken }),
    );
    expect(overview.stats).toMatchObject({ completed: 1, pending: 9 });
    expect(overview.people.find((person) => person.id === 'cecilia')).toMatchObject({
      answeredActions: 4,
      requiredActions: 4,
      completed: true,
      pending: false,
    });
  });

  it('envía recordatorios solo a quienes tienen respuestas pendientes y permite leerlos', async () => {
    const ctx = setup();
    const adminToken = await ctx.loginAdmin();

    // Cecilia termina toda la fase de postulaciones; Daniel no ha contestado nada.
    await completeNominations(ctx, 'cecilia');

    const firstSend = await ctx.call('POST', '/admin/notifications', {
      adminToken,
      body: { message: '  ¡No se les olvide votar, familia!  ' },
    });
    expect(firstSend.statusCode).toBe(200);
    const firstResult = parse<SendReminderResponse>(firstSend);
    expect(firstResult.sentCount).toBe(9);
    expect(firstResult.skippedCount).toBe(1);

    const daniel = parse<VoterState>(await ctx.call('GET', '/me', { token: tokenFor('daniel') }));
    expect(daniel.notifications).toHaveLength(1);
    expect(daniel.notifications[0]).toMatchObject({
      message: '¡No se les olvide votar, familia!',
      readAt: null,
    });
    const cecilia = parse<VoterState>(await ctx.call('GET', '/me', { token: tokenFor('cecilia') }));
    expect(cecilia.notifications).toEqual([]);

    const overview = parse<AdminOverview>(await ctx.call('GET', '/admin/overview', { adminToken }));
    expect(overview.people.find((p) => p.id === 'cecilia')!.lastNotifiedAt).toBeNull();
    expect(overview.people.find((p) => p.id === 'daniel')!.lastNotifiedAt).toBe(firstResult.sentAt);

    // Daniel marca una como leída.
    const notificationId = daniel.notifications[0]!.id;
    const read = await ctx.call('POST', '/notifications/read', {
      token: tokenFor('daniel'),
      body: { ids: [notificationId] },
    });
    expect(read.statusCode).toBe(200);
    expect(parse<MarkNotificationsReadResponse>(read).markedCount).toBe(1);
    const danielAfterRead = parse<VoterState>(await ctx.call('GET', '/me', { token: tokenFor('daniel') }));
    expect(danielAfterRead.notifications[0]!.readAt).not.toBeNull();

    // No puede marcar notificaciones de otra persona aunque adivine el id.
    const ceciliaTry = await ctx.call('POST', '/notifications/read', {
      token: tokenFor('cecilia'),
      body: { ids: [notificationId] },
    });
    expect(parse<MarkNotificationsReadResponse>(ceciliaTry).markedCount).toBe(0);

    // Segundo envío dirigido: Cecilia se omite, Daniel recibe otra.
    const secondSend = await ctx.call('POST', '/admin/notifications', {
      adminToken,
      body: { personIds: ['cecilia', 'daniel', 'daniel', 'fantasma'] },
    });
    expect(secondSend.statusCode).toBe(200);
    const secondResult = parse<SendReminderResponse>(secondSend);
    expect(secondResult.sentCount).toBe(1);
    expect(secondResult.skippedCount).toBe(2);

    const danielTwo = parse<VoterState>(await ctx.call('GET', '/me', { token: tokenFor('daniel') }));
    expect(danielTwo.notifications).toHaveLength(2);
    expect(danielTwo.notifications[0]!.readAt).toBeNull();
    // La primera sigue leída.
    expect(danielTwo.notifications.find((n) => n.id === notificationId)!.readAt).not.toBeNull();

    // Marcar todas sin ids solo marca las no leídas.
    const readAll = await ctx.call('POST', '/notifications/read', { token: tokenFor('daniel') });
    expect(parse<MarkNotificationsReadResponse>(readAll).markedCount).toBe(1);
    const danielDone = parse<VoterState>(await ctx.call('GET', '/me', { token: tokenFor('daniel') }));
    expect(danielDone.notifications.every((n) => n.readAt !== null)).toBe(true);
  });

  it('usa mensajes predeterminados por fase y valida destinatarios y mensajes', async () => {
    const ctx = setup();
    const adminToken = await ctx.loginAdmin();

    const defaultSend = await ctx.call('POST', '/admin/notifications', {
      adminToken,
      body: { personIds: ['daniel'] },
    });
    expect(defaultSend.statusCode).toBe(200);
    const daniel = parse<VoterState>(await ctx.call('GET', '/me', { token: tokenFor('daniel') }));
    expect(daniel.notifications[0]!.message).toContain('23 de diciembre');
    expect(daniel.notifications[0]!.message).toContain('Admin');

    ctx.setNow(FINAL_TIME);
    const finalAdminToken = await ctx.loginAdmin();
    const finalPhaseMessage = await ctx.call('POST', '/admin/notifications', {
      adminToken: finalAdminToken,
      body: { personIds: ['daniel'] },
    });
    expect(finalPhaseMessage.statusCode).toBe(200);
    const danielFinal = parse<VoterState>(await ctx.call('GET', '/me', { token: tokenFor('daniel') }));
    expect(danielFinal.notifications[0]!.message).toContain('29 de diciembre');

    const emptyMessage = await ctx.call('POST', '/admin/notifications', {
      adminToken: finalAdminToken,
      body: { message: '   ' },
    });
    expect(emptyMessage.statusCode).toBe(400);
    const longMessage = await ctx.call('POST', '/admin/notifications', {
      adminToken: finalAdminToken,
      body: { message: 'x'.repeat(201) },
    });
    expect(longMessage.statusCode).toBe(400);
    const wrongType = await ctx.call('POST', '/admin/notifications', {
      adminToken: finalAdminToken,
      body: { message: 42 },
    });
    expect(wrongType.statusCode).toBe(400);
    const badRecipients = await ctx.call('POST', '/admin/notifications', {
      adminToken: finalAdminToken,
      body: { personIds: 'daniel' },
    });
    expect(badRecipients.statusCode).toBe(400);
    const unknownRecipients = await ctx.call('POST', '/admin/notifications', {
      adminToken: finalAdminToken,
      body: { personIds: ['nadie'] },
    });
    expect(unknownRecipients.statusCode).toBe(400);
    const tooManyRecipients = await ctx.call('POST', '/admin/notifications', {
      adminToken: finalAdminToken,
      body: { personIds: Array.from({ length: 17 }, () => 'cecilia') },
    });
    expect(tooManyRecipients.statusCode).toBe(400);

    ctx.setNow(CLOSED_TIME);
    const afterClose = await ctx.call('POST', '/admin/notifications', {
      adminToken: await ctx.loginAdmin(),
      body: {},
    });
    expect(afterClose.statusCode).toBe(409);
    expect(parse<{ error: { code: string } }>(afterClose).error.code).toBe('VOTING_CLOSED');
  });

  it('expone resultados: votos por opción, respuestas abiertas con autores y mensajes finales', async () => {
    const ctx = setup();
    const vote = (personId: string, questionId: string, optionId: string) =>
      ctx.call('POST', '/votes', {
        token: tokenFor(personId),
        body: { questionId, optionId },
      });
    const nominate = (personId: string, questionId: string, text: string) =>
      ctx.call('POST', '/nominations', {
        token: tokenFor(personId),
        body: { questionId, text },
      });

    // Alias para comprobar que se incluye junto al nombre en resultados.
    expect(
      (await ctx.call('POST', '/me/alias', {
        token: tokenFor('cecilia'),
        body: { alias: 'La jefa' },
      })).statusCode,
    ).toBe(200);
    expect(
      (await ctx.call('POST', '/me/alias', {
        token: tokenFor('daniel'),
        body: { alias: 'El dramático' },
      })).statusCode,
    ).toBe(200);

    // Votos de opción: 3 en chismoso (2 Elena, 1 Isabel).
    expect((await vote('cecilia', 'chismoso', 'elena')).statusCode).toBe(201);
    expect((await vote('daniel', 'chismoso', 'elena')).statusCode).toBe(201);
    expect((await vote('victor', 'chismoso', 'isabel')).statusCode).toBe(201);

    // Postulaciones: dos equivalentes de Daniel y Cecilia + una de Laura.
    expect((await nominate('cecilia', 'gatada', 'Elena y el pastel volador')).statusCode).toBe(201);
    expect((await nominate('daniel', 'gatada', '  elena y el pastel volador ')).statusCode).toBe(201);
    expect((await nominate('laura', 'gatada', 'Daniel cantando en la posada')).statusCode).toBe(201);

    // Mensajes finales.
    expect((await nominate('cecilia', 'mensaje', 'Gracias por este año en familia')).statusCode).toBe(201);
    expect((await nominate('daniel', 'mensaje', 'Un abrazo enorme para todos')).statusCode).toBe(201);

    // Votos finales en fase final: dos para "Daniel cantando en la posada".
    ctx.setNow(FINAL_TIME);
    const marianaState = parse<VoterState>(
      await ctx.call('GET', '/me', { token: tokenFor('mariana') }),
    );
    const gatadaOptions = marianaState.questions.find((q) => q.id === 'gatada')!.options;
    const danielOption = gatadaOptions.find((o) => o.label === 'Daniel cantando en la posada')!;
    expect((await vote('mariana', 'gatada', danielOption.id)).statusCode).toBe(201);
    expect((await vote('victor', 'gatada', danielOption.id)).statusCode).toBe(201);

    const adminToken = await ctx.loginAdmin();
    const response = await ctx.call('GET', '/admin/results', { adminToken });
    expect(response.statusCode).toBe(200);
    const results = parse<AdminResultsResponse>(response);
    expect(results.phase).toBe('final');
    expect(results.questions).toHaveLength(FIXED_VOTE_QUESTIONS.length);

    const chismoso = results.questions.find((q) => q.id === 'chismoso')!;
    expect(chismoso.totalVotes).toBe(3);
    expect(chismoso.options).toHaveLength(PEOPLE.length);
    expect(chismoso.options.find((o) => o.id === 'elena')!.votes).toBe(2);
    expect(chismoso.options.find((o) => o.id === 'elena')!.alias).toBeNull();
    expect(chismoso.options.find((o) => o.id === 'isabel')!.votes).toBe(1);
    expect(chismoso.options.find((o) => o.id === 'daniel')!.alias).toBe('El dramático');
    expect(chismoso.options.find((o) => o.id === 'cecilia')!.alias).toBe('La jefa');
    expect(chismoso.options.find((o) => o.id === 'jorge')!.votes).toBe(0);

    expect(results.openQuestions).toHaveLength(OPEN_QUESTIONS.length);
    const gatada = results.openQuestions.find((q) => q.id === 'gatada')!;
    expect(gatada.totalSubmissions).toBe(3);
    expect(gatada.options).toHaveLength(2);
    expect(gatada.options[0]).toMatchObject({
      text: 'Daniel cantando en la posada',
      finalVotes: 2,
    });
    expect(gatada.options[0]).not.toHaveProperty('submittedBy');
    expect(gatada.options[1]).toMatchObject({
      text: 'Elena y el pastel volador',
      finalVotes: 0,
    });
    // Los resultados nunca exponen quién escribió cada postulación.
    for (const option of gatada.options) {
      expect(Object.keys(option).sort()).toEqual(['finalVotes', 'optionId', 'text']);
    }

    expect(results.messages.map((m) => [m.personName, m.message])).toEqual([
      ['Cecilia', 'Gracias por este año en familia'],
      ['Daniel', 'Un abrazo enorme para todos'],
    ]);
    expect(results.messages.map((m) => m.alias)).toEqual(['La jefa', 'El dramático']);
    expect(results.messages[0]!.submittedAt).toBeTruthy();

    // Solo un admin autenticado puede consultar resultados.
    expect((await ctx.call('GET', '/admin/results')).statusCode).toBe(401);
    expect((await ctx.call('GET', '/admin/results', { token: tokenFor('victor') })).statusCode).toBe(401);
    expect((await ctx.call('POST', '/admin/results', { adminToken })).statusCode).toBe(405);
  });

  it('no permite que un admin envíe notificaciones a alguien que ya terminó la fase', async () => {
    const ctx = setup();
    const adminToken = await ctx.loginAdmin();
    await completeNominations(ctx, 'cecilia');
    const response = await ctx.call('POST', '/admin/notifications', {
      adminToken,
      body: { personIds: ['cecilia'] },
    });
    expect(response.statusCode).toBe(200);
    expect(parse<SendReminderResponse>(response)).toMatchObject({ sentCount: 0, skippedCount: 1 });
    const cecilia = parse<VoterState>(await ctx.call('GET', '/me', { token: tokenFor('cecilia') }));
    expect(cecilia.notifications).toEqual([]);
  });
});

describe('fotos de perfil en S3 (almacenamiento simulado en pruebas)', () => {
  const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
  const JPG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

  it('genera una subida, confirma la foto, la muestra y reemplaza la anterior', async () => {
    const ctx = setup();
    const token = tokenFor('cecilia');

    const uploadResponse = await ctx.call('POST', '/me/photo/upload-url', {
      token,
      body: { contentType: 'image/png' },
    });
    expect(uploadResponse.statusCode).toBe(200);
    const upload = parse<PhotoUploadResponse>(uploadResponse);
    expect(upload.key).toMatch(/^profile-photos\/cecilia\/[A-Za-z0-9_-]+\.png$/);
    expect(upload.fields['Content-Type']).toBe('image/png');
    expect(upload.expiresInSeconds).toBeGreaterThan(0);
    expect(upload.uploadUrl.length).toBeGreaterThan(0);

    // Confirmar sin haber subido el objeto falla.
    const earlyConfirm = await ctx.call('POST', '/me/photo/confirm', {
      token,
      body: { key: upload.key },
    });
    expect(earlyConfirm.statusCode).toBe(400);
    expect(parse<{ error: { code: string } }>(earlyConfirm).error.code).toBe('PHOTO_NOT_FOUND');

    // El navegador sube el archivo directamente al almacenamiento.
    ctx.photoStorage.put(upload.key, 'image/png', PNG_BYTES);
    const confirm = await ctx.call('POST', '/me/photo/confirm', {
      token,
      body: { key: upload.key },
    });
    expect(confirm.statusCode).toBe(200);

    const me = parse<VoterState>(await ctx.call('GET', '/me', { token }));
    expect(me.person.photoUrl).toBe(
      `data:image/png;base64,${Buffer.from(PNG_BYTES).toString('base64')}`,
    );

    const adminToken = await ctx.loginAdmin();
    const overview = parse<AdminOverview>(
      await ctx.call('GET', '/admin/overview', { adminToken }),
    );
    expect(overview.people.find((person) => person.id === 'cecilia')!.photoUrl).toBe(me.person.photoUrl);
    expect(overview.people.find((person) => person.id === 'daniel')!.photoUrl).toBeNull();

    // Cambiar la foto guarda la nueva y borra el objeto anterior.
    const secondUploadResponse = await ctx.call('POST', '/me/photo/upload-url', {
      token,
      body: { contentType: 'image/jpeg' },
    });
    const secondUpload = parse<PhotoUploadResponse>(secondUploadResponse);
    expect(secondUpload.key).toMatch(/\.jpg$/);
    expect(secondUpload.key).not.toBe(upload.key);
    ctx.photoStorage.put(secondUpload.key, 'image/jpeg', JPG_BYTES);
    const secondConfirm = await ctx.call('POST', '/me/photo/confirm', {
      token,
      body: { key: secondUpload.key },
    });
    expect(secondConfirm.statusCode).toBe(200);
    expect(ctx.photoStorage.keys()).toEqual([secondUpload.key]);

    const meAfter = parse<VoterState>(await ctx.call('GET', '/me', { token }));
    expect(meAfter.person.photoUrl).toBe(
      `data:image/jpeg;base64,${Buffer.from(JPG_BYTES).toString('base64')}`,
    );
  });

  it('expone las fotos de perfil en el listado público de personas', async () => {
    const ctx = setup();
    const before = parse<PeopleResponse>(await ctx.call('GET', '/people'));
    expect(before.people).toHaveLength(PEOPLE.length);
    expect(before.people.map((person) => person.name)).toEqual(PEOPLE.map((person) => person.name));
    expect(before.people.every((person) => person.photoUrl === null)).toBe(true);

    const token = tokenFor('cecilia');
    const upload = parse<PhotoUploadResponse>(
      await ctx.call('POST', '/me/photo/upload-url', {
        token,
        body: { contentType: 'image/png' },
      }),
    );
    ctx.photoStorage.put(upload.key, 'image/png', PNG_BYTES);
    expect(
      (await ctx.call('POST', '/me/photo/confirm', { token, body: { key: upload.key } })).statusCode,
    ).toBe(200);

    const after = parse<PeopleResponse>(await ctx.call('GET', '/people'));
    const cecilia = after.people.find((person) => person.id === 'cecilia')!;
    const daniel = after.people.find((person) => person.id === 'daniel')!;
    expect(cecilia.photoUrl).toBe(
      `data:image/png;base64,${Buffer.from(PNG_BYTES).toString('base64')}`,
    );
    expect(daniel.photoUrl).toBeNull();
    expect((await ctx.call('POST', '/people')).statusCode).toBe(405);
  });

  it('valida tipo de imagen, propiedad de la clave y tamaño máximo', async () => {
    const ctx = setup();
    const ceciliaToken = tokenFor('cecilia');
    const danielToken = tokenFor('daniel');

    const badType = await ctx.call('POST', '/me/photo/upload-url', {
      token: ceciliaToken,
      body: { contentType: 'image/gif' },
    });
    expect(badType.statusCode).toBe(400);
    expect(parse<{ error: { code: string } }>(badType).error.code).toBe('INVALID_PHOTO_TYPE');

    const missingType = await ctx.call('POST', '/me/photo/upload-url', {
      token: ceciliaToken,
      body: {},
    });
    expect(missingType.statusCode).toBe(400);

    const noAuth = await ctx.call('POST', '/me/photo/upload-url', {
      body: { contentType: 'image/png' },
    });
    expect(noAuth.statusCode).toBe(401);

    // Cecilia no puede confirmar una clave de la carpeta de Daniel.
    const danielUpload = parse<PhotoUploadResponse>(
      await ctx.call('POST', '/me/photo/upload-url', {
        token: danielToken,
        body: { contentType: 'image/png' },
      }),
    );
    ctx.photoStorage.put(danielUpload.key, 'image/png', PNG_BYTES);
    const stolen = await ctx.call('POST', '/me/photo/confirm', {
      token: ceciliaToken,
      body: { key: danielUpload.key },
    });
    expect(stolen.statusCode).toBe(400);
    expect(parse<{ error: { code: string } }>(stolen).error.code).toBe('INVALID_PHOTO_KEY');

    const traversal = await ctx.call('POST', '/me/photo/confirm', {
      token: ceciliaToken,
      body: { key: 'profile-photos/cecilia/../daniel/archivo.png' },
    });
    expect(traversal.statusCode).toBe(400);

    // Objeto con Content-Type no permitido.
    const badObjectUpload = parse<PhotoUploadResponse>(
      await ctx.call('POST', '/me/photo/upload-url', {
        token: ceciliaToken,
        body: { contentType: 'image/png' },
      }),
    );
    ctx.photoStorage.put(badObjectUpload.key, 'text/html', PNG_BYTES);
    const badObject = await ctx.call('POST', '/me/photo/confirm', {
      token: ceciliaToken,
      body: { key: badObjectUpload.key },
    });
    expect(badObject.statusCode).toBe(400);
    expect(parse<{ error: { code: string } }>(badObject).error.code).toBe('INVALID_PHOTO');

    // Objeto que excede los 5 MB.
    const hugeUpload = parse<PhotoUploadResponse>(
      await ctx.call('POST', '/me/photo/upload-url', {
        token: ceciliaToken,
        body: { contentType: 'image/png' },
      }),
    );
    ctx.photoStorage.put(hugeUpload.key, 'image/png', new Uint8Array(PHOTO_LIMITS.maxBytes + 1));
    const huge = await ctx.call('POST', '/me/photo/confirm', {
      token: ceciliaToken,
      body: { key: hugeUpload.key },
    });
    expect(huge.statusCode).toBe(400);
    expect(parse<{ error: { code: string } }>(huge).error.code).toBe('INVALID_PHOTO');
  });

  it('permite quitar la foto, es idempotente y cada persona solo administra la suya', async () => {
    const ctx = setup();
    const ceciliaToken = tokenFor('cecilia');
    const upload = parse<PhotoUploadResponse>(
      await ctx.call('POST', '/me/photo/upload-url', {
        token: ceciliaToken,
        body: { contentType: 'image/webp' },
      }),
    );
    ctx.photoStorage.put(upload.key, 'image/webp', PNG_BYTES);
    await ctx.call('POST', '/me/photo/confirm', { token: ceciliaToken, body: { key: upload.key } });
    expect(ctx.photoStorage.keys()).toEqual([upload.key]);

    // Otra persona no ve ni puede borrar la foto de Cecilia.
    const danielBefore = parse<VoterState>(await ctx.call('GET', '/me', { token: tokenFor('daniel') }));
    expect(danielBefore.person.photoUrl).toBeNull();
    const danielRemove = await ctx.call('POST', '/me/photo/remove', { token: tokenFor('daniel') });
    expect(danielRemove.statusCode).toBe(200);
    expect(ctx.photoStorage.keys()).toEqual([upload.key]);

    const remove = await ctx.call('POST', '/me/photo/remove', { token: ceciliaToken });
    expect(remove.statusCode).toBe(200);
    expect(ctx.photoStorage.keys()).toEqual([]);
    const ceciliaAfter = parse<VoterState>(await ctx.call('GET', '/me', { token: ceciliaToken }));
    expect(ceciliaAfter.person.photoUrl).toBeNull();

    const removeAgain = await ctx.call('POST', '/me/photo/remove', { token: ceciliaToken });
    expect(removeAgain.statusCode).toBe(200);
  });

  it('responde 503 si el almacenamiento de fotos no está configurado', async () => {
    const repo = new MemoryRepository();
    const app = createApp({
      repo,
      secrets: SECRETS,
      sleep: async () => undefined,
      onUnexpectedError: () => undefined,
    });
    const response = await app.handle({
      method: 'POST',
      path: '/me/photo/upload-url',
      headers: { 'x-voter-token': tokenFor('cecilia') },
      body: JSON.stringify({ contentType: 'image/png' }),
    });
    expect(response.statusCode).toBe(503);
    expect(JSON.parse(response.body).error.code).toBe('PHOTO_STORAGE_UNAVAILABLE');
  });
});

describe('alias de perfil', () => {
  it('guarda, normaliza, actualiza y borra el alias de cada persona', async () => {
    const ctx = setup();
    const ceciliaToken = tokenFor('cecilia');
    const danielToken = tokenFor('daniel');

    const before = parse<VoterState>(await ctx.call('GET', '/me', { token: ceciliaToken }));
    expect(before.person.alias).toBeNull();

    const set = await ctx.call('POST', '/me/alias', {
      token: ceciliaToken,
      body: { alias: '  La   jefa  ' },
    });
    expect(set.statusCode).toBe(200);
    const cecilia = parse<VoterState>(await ctx.call('GET', '/me', { token: ceciliaToken }));
    expect(cecilia.person.alias).toBe('La jefa');

    // El alias es por persona.
    const daniel = parse<VoterState>(await ctx.call('GET', '/me', { token: danielToken }));
    expect(daniel.person.alias).toBeNull();

    const update = await ctx.call('POST', '/me/alias', {
      token: ceciliaToken,
      body: { alias: 'Reina de la casa' },
    });
    expect(update.statusCode).toBe(200);
    expect(
      parse<VoterState>(await ctx.call('GET', '/me', { token: ceciliaToken })).person.alias,
    ).toBe('Reina de la casa');

    const clearEmpty = await ctx.call('POST', '/me/alias', {
      token: ceciliaToken,
      body: { alias: '   ' },
    });
    expect(clearEmpty.statusCode).toBe(200);
    expect(
      parse<VoterState>(await ctx.call('GET', '/me', { token: ceciliaToken })).person.alias,
    ).toBeNull();

    await ctx.call('POST', '/me/alias', { token: ceciliaToken, body: { alias: 'Otra vez' } });
    const clearNull = await ctx.call('POST', '/me/alias', {
      token: ceciliaToken,
      body: { alias: null },
    });
    expect(clearNull.statusCode).toBe(200);
    expect(
      parse<VoterState>(await ctx.call('GET', '/me', { token: ceciliaToken })).person.alias,
    ).toBeNull();
  });

  it('valida el alias, el cuerpo y la sesión del votante', async () => {
    const ctx = setup();
    const token = tokenFor('cecilia');

    const tooLong = await ctx.call('POST', '/me/alias', {
      token,
      body: { alias: 'x'.repeat(25) },
    });
    expect(tooLong.statusCode).toBe(400);
    expect(parse<{ error: { code: string } }>(tooLong).error.code).toBe('INVALID_ALIAS');

    const maxLength = await ctx.call('POST', '/me/alias', {
      token,
      body: { alias: 'x'.repeat(24) },
    });
    expect(maxLength.statusCode).toBe(200);

    expect((await ctx.call('POST', '/me/alias', { token, body: { alias: 123 } })).statusCode).toBe(400);
    expect((await ctx.call('POST', '/me/alias', { token, body: {} })).statusCode).toBe(400);
    expect((await ctx.call('POST', '/me/alias', { body: { alias: 'Sin sesión' } })).statusCode).toBe(401);
    expect((await ctx.call('GET', '/me/alias', { token })).statusCode).toBe(405);
  });
});

describe('utilidades', () => {
  it('normaliza el identificador de opción para agrupar respuestas equivalentes', () => {
    const a = nominationOptionId('gatada', 'Elena y el pastel volador');
    const b = nominationOptionId('gatada', '  elena y el pastel volador  ');
    expect(a).toBe(b);
    expect(a).not.toBe(nominationOptionId('gatada', 'Otra gatada distinta'));
    expect(a).not.toBe(nominationOptionId('acontecimiento', 'Elena y el pastel volador'));
    expect(a).toMatch(/^n_[0-9a-f]{20}$/);
  });
});
