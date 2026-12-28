import { describe, expect, it } from 'vitest';
import {
  buildPresentationSlides,
  createEmptyOverrides,
  nomineeImageKey,
  resolveNomineeImage,
  resolveQuestionImage,
  type PresentationImageOverrides,
} from '../src/lib/presentation';
import type { AdminResultsResponse } from '../shared/types';

function makeResults(): AdminResultsResponse {
  return {
    serverTime: '2026-12-30T12:00:00.000Z',
    phase: 'closed',
    questions: [
      {
        id: 'chismoso',
        number: 1,
        type: 'person',
        category: 'Personalidad',
        title: 'El/la más chismoso(a)',
        description: '¿Quién sabe todo primero?',
        totalVotes: 10,
        options: [
          { id: 'daniel', label: 'Daniel', alias: 'El dramático', votes: 7 },
          { id: 'elena', label: 'Elena', alias: null, votes: 0 },
          { id: 'jorge', label: 'Jorge', alias: null, votes: 3 },
        ],
      },
      {
        id: 'dramatico',
        number: 2,
        type: 'person',
        category: 'Personalidad',
        title: 'El/la más dramático(a)',
        description: '¿Quién exagera todo?',
        totalVotes: 10,
        options: [
          { id: 'mariana', label: 'Mariana', alias: null, votes: 5 },
          { id: 'laura', label: 'Laura', alias: null, votes: 5 },
          { id: 'victor', label: 'Víctor', alias: null, votes: 0 },
        ],
      },
      {
        id: 'sin-votos',
        number: 3,
        type: 'person',
        category: 'Personalidad',
        title: 'Sin votos',
        description: 'No debe aparecer.',
        totalVotes: 0,
        options: [{ id: 'sin-votos', label: 'Sin votos', alias: null, votes: 0 }],
      },
    ],
    openQuestions: [
      {
        id: 'pelea',
        number: 12,
        category: 'Especiales',
        title: 'La pelea mayor del año',
        description: '¿Qué pasó?',
        totalSubmissions: 4,
        options: [
          { optionId: 'op-b', text: 'Zeta pleito', finalVotes: 4 },
          { optionId: 'op-a', text: 'Alfa pleito', finalVotes: 4 },
          { optionId: 'op-c', text: 'Beta pleito', finalVotes: 0 },
          { optionId: 'op-d', text: 'Gamma pleito', finalVotes: 2 },
        ],
      },
    ],
    messages: [
      {
        personId: 'victor',
        personName: 'Víctor',
        alias: null,
        submittedAt: '2026-12-20T10:00:00.000Z',
        message: 'Gracias por todo.',
      },
      {
        personId: 'isabel',
        personName: 'Isabel',
        alias: null,
        submittedAt: '2026-12-20T11:00:00.000Z',
        message: 'Felices fiestas.',
      },
    ],
  };
}

describe('presentación de resultados', () => {
  it('inicia con la portada del logo y muestra nominados antes del ganador', () => {
    const slides = buildPresentationSlides(makeResults());
    expect(slides[0]).toEqual({ kind: 'cover', questionId: 'portada' });
    expect(
      slides
        .filter((slide) => slide.kind === 'choice' || slide.kind === 'open')
        .map((slide) => `${slide.questionId}:${slide.stage}`),
    ).toEqual([
      'chismoso:nominees',
      'chismoso:winner',
      'dramatico:nominees',
      'dramatico:winner',
      'pelea:nominees',
      'pelea:winner',
    ]);

    const chismosoNominees = slides.find(
      (slide) => slide.kind === 'choice' && slide.questionId === 'chismoso' && slide.stage === 'nominees',
    );
    expect(chismosoNominees?.kind).toBe('choice');
    if (chismosoNominees?.kind === 'choice') {
      // Solo opciones con al menos un voto, en orden alfabético.
      expect(chismosoNominees.nominees.map((nominee) => nominee.label)).toEqual([
        'Daniel',
        'Jorge',
      ]);
      expect(chismosoNominees.winners.map((winner) => winner.label)).toEqual(['Daniel']);
    }

    const dramaticoWinner = slides.find(
      (slide) =>
        slide.kind === 'choice' && slide.questionId === 'dramatico' && slide.stage === 'winner',
    );
    if (dramaticoWinner?.kind === 'choice') {
      expect(dramaticoWinner.winners.map((winner) => winner.label)).toEqual(['Laura', 'Mariana']);
    }
  });

  it('agrega dos nominados automáticos si un solo nominado concentra todos los votos', () => {
    const results = makeResults();
    const chismoso = results.questions[0]!;
    chismoso.options = [
      { id: 'daniel', label: 'Daniel', alias: 'El dramático', votes: 7 },
      { id: 'elena', label: 'Elena', alias: null, votes: 0 },
      { id: 'jorge', label: 'Jorge', alias: 'El fiestero', votes: 0 },
      { id: 'cecilia', label: 'Cecilia', alias: 'La jefa', votes: 0 },
      { id: 'victor', label: 'Víctor', alias: 'El admin', votes: 0 },
      { id: 'sofia', label: 'Sofía', alias: null, votes: 0 },
      { id: 'tomas', label: 'Tomás', alias: null, votes: 0 },
    ];
    chismoso.totalVotes = 7;

    const slides = buildPresentationSlides(results);
    const nomineesSlide = slides.find(
      (slide) => slide.kind === 'choice' && slide.questionId === 'chismoso' && slide.stage === 'nominees',
    );
    expect(nomineesSlide?.kind).toBe('choice');
    if (nomineesSlide?.kind === 'choice') {
      expect(nomineesSlide.nominees).toHaveLength(3);
      expect(nomineesSlide.nominees.filter((nominee) => nominee.autoSelected)).toHaveLength(2);
      expect(nomineesSlide.nominees.map((nominee) => nominee.id)).toEqual([
        'daniel',
        'elena',
        'jorge',
      ]);
      expect(nomineesSlide.nominees.some((nominee) => nominee.id === 'daniel')).toBe(true);
      expect(nomineesSlide.winners.map((winner) => winner.label)).toEqual(['Daniel']);
    }

    // El admin puede reemplazar los dos nominados adicionales.
    const overrides = createEmptyOverrides();
    overrides.autoNominees.chismoso = ['cecilia', 'victor'];
    const customized = buildPresentationSlides(results, overrides);
    const customizedSlide = customized.find(
      (slide) => slide.kind === 'choice' && slide.questionId === 'chismoso' && slide.stage === 'nominees',
    );
    expect(customizedSlide?.kind).toBe('choice');
    if (customizedSlide?.kind === 'choice') {
      expect(customizedSlide.nominees.map((nominee) => nominee.id)).toEqual([
        'cecilia',
        'daniel',
        'victor',
      ]);
      expect(customizedSlide.autoFill?.selectedIds).toEqual(['cecilia', 'victor']);
      expect(customizedSlide.autoFill?.candidates.map((candidate) => candidate.id)).toEqual([
        'cecilia',
        'elena',
        'jorge',
        'sofia',
        'tomas',
        'victor',
      ]);
    }

    // La selección automática es estable entre ejecuciones.
    const again = buildPresentationSlides(results);
    const nomineesAgain = again.find(
      (slide) => slide.kind === 'choice' && slide.questionId === 'chismoso' && slide.stage === 'nominees',
    );
    if (nomineesAgain?.kind === 'choice' && nomineesSlide?.kind === 'choice') {
      expect(nomineesAgain.nominees.map((nominee) => nominee.id)).toEqual(
        nomineesSlide.nominees.map((nominee) => nominee.id),
      );
    }
  });

  it('agrega postulaciones adicionales si una sola concentra todos los votos', () => {
    const results = makeResults();
    const pelea = results.openQuestions[0]!;
    pelea.options = [
      { optionId: 'op-a', text: 'Alfa pleito', finalVotes: 4 },
      { optionId: 'op-b', text: 'Beta pleito', finalVotes: 0 },
      { optionId: 'op-c', text: 'Gamma pleito', finalVotes: 0 },
      { optionId: 'op-d', text: 'Delta pleito', finalVotes: 0 },
    ];

    const slides = buildPresentationSlides(results);
    const nomineesSlide = slides.find(
      (slide) =>
        slide.kind === 'open' && slide.questionId === 'pelea' && slide.stage === 'nominees',
    );
    expect(nomineesSlide?.kind).toBe('open');
    if (nomineesSlide?.kind === 'open') {
      expect(nomineesSlide.nominees).toHaveLength(3);
      expect(nomineesSlide.votedOptions.map((option) => option.optionId)).toEqual(['op-a']);
      expect(
        nomineesSlide.nominees.filter((option) => option.autoSelected),
      ).toHaveLength(2);
      expect(nomineesSlide.nominees.some((option) => option.optionId === 'op-a')).toBe(true);
      expect(nomineesSlide.winners.map((option) => option.optionId)).toEqual(['op-a']);
      expect(new Set(nomineesSlide.nominees.map((option) => option.image)).size).toBe(3);
    }

    const winnerSlide = slides.find(
      (slide) =>
        slide.kind === 'open' && slide.questionId === 'pelea' && slide.stage === 'winner',
    );
    expect(winnerSlide?.kind).toBe('open');
    if (winnerSlide?.kind === 'open') {
      expect(winnerSlide.winners.map((option) => option.optionId)).toEqual(['op-a']);
    }

    // El admin puede reemplazar las dos postulaciones adicionales.
    const overrides = createEmptyOverrides();
    overrides.autoNominees.pelea = ['op-c', 'op-d'];
    const customized = buildPresentationSlides(results, overrides);
    const customizedSlide = customized.find(
      (slide) =>
        slide.kind === 'open' && slide.questionId === 'pelea' && slide.stage === 'nominees',
    );
    expect(customizedSlide?.kind).toBe('open');
    if (customizedSlide?.kind === 'open') {
      expect(customizedSlide.nominees.map((option) => option.text)).toEqual([
        'Alfa pleito',
        'Delta pleito',
        'Gamma pleito',
      ]);
      expect(customizedSlide.autoFill?.selectedIds).toEqual(['op-c', 'op-d']);
      expect(customizedSlide.autoFill?.candidates.map((candidate) => candidate.id)).toEqual([
        'op-b',
        'op-d',
        'op-c',
      ]);
    }

    // La selección automática es estable entre ejecuciones.
    const again = buildPresentationSlides(results);
    const nomineesAgain = again.find(
      (slide) =>
        slide.kind === 'open' && slide.questionId === 'pelea' && slide.stage === 'nominees',
    );
    if (nomineesAgain?.kind === 'open' && nomineesSlide?.kind === 'open') {
      expect(nomineesAgain.nominees.map((option) => option.optionId)).toEqual(
        nomineesSlide.nominees.map((option) => option.optionId),
      );
    }
  });

  it('agrega una sola postulación adicional si no hay más candidatas', () => {
    const results = makeResults();
    const pelea = results.openQuestions[0]!;
    pelea.options = [
      { optionId: 'op-a', text: 'Alfa pleito', finalVotes: 4 },
      { optionId: 'op-b', text: 'Beta pleito', finalVotes: 0 },
    ];

    const slides = buildPresentationSlides(results);
    const nomineesSlide = slides.find(
      (slide) =>
        slide.kind === 'open' && slide.questionId === 'pelea' && slide.stage === 'nominees',
    );
    expect(nomineesSlide?.kind).toBe('open');
    if (nomineesSlide?.kind === 'open') {
      expect(nomineesSlide.nominees).toHaveLength(2);
      expect(nomineesSlide.nominees.filter((option) => option.autoSelected)).toHaveLength(1);
      expect(nomineesSlide.autoFill?.selectedIds).toEqual(['op-b']);
      expect(nomineesSlide.autoFill?.candidates).toHaveLength(1);
    }
  });

  it('en postulaciones conserva solo respuestas votadas, en orden alfabético y con collage', () => {
    const slides = buildPresentationSlides(makeResults());
    const open = slides.find((slide) => slide.kind === 'open');
    expect(open?.kind).toBe('open');
    if (open?.kind === 'open') {
      expect(open.votedOptions.map((option) => option.text)).toEqual([
        'Alfa pleito',
        'Gamma pleito',
        'Zeta pleito',
      ]);
      expect(open.winners.map((option) => option.text)).toEqual(['Alfa pleito', 'Zeta pleito']);
      expect(open.votedOptions.every((option) => option.image.length > 0)).toBe(true);
    }
  });

  it('aplica las URLs manuales de pregunta y de cada postulación', () => {
    const overrides: PresentationImageOverrides = createEmptyOverrides();
    overrides.questions.pelea = 'https://example.com/pelea.jpg';
    overrides.nominees[nomineeImageKey('pelea', 'op-b')] = 'https://example.com/zeta.jpg';

    const slides = buildPresentationSlides(makeResults(), overrides);
    const open = slides.find((slide) => slide.kind === 'open');
    if (open?.kind === 'open') {
      expect(open.image).toBe('https://example.com/pelea.jpg');
      const zeta = open.votedOptions.find((option) => option.optionId === 'op-b');
      expect(zeta?.image).toBe('https://example.com/zeta.jpg');
    }
  });

  it('resuelve URLs manuales con respaldo en la imagen predeterminada', () => {
    const overrides = createEmptyOverrides();
    expect(resolveQuestionImage('chismoso', 'Personalidad', overrides)).toBe(
      '/presentation/chismoso.jpg',
    );
    expect(
      resolveNomineeImage('pelea', 'op-a', '/presentation/pelea.jpg', overrides),
    ).toBe('/presentation/pelea.jpg');
    overrides.nominees[nomineeImageKey('pelea', 'op-a')] = 'https://example.com/a.jpg';
    expect(
      resolveNomineeImage('pelea', 'op-a', '/presentation/pelea.jpg', overrides),
    ).toBe('https://example.com/a.jpg');
  });

  it('agrega la lámina final de mensajes ordenada por nombre y un cierre configurable', () => {
    const slides = buildPresentationSlides(makeResults());
    const messages = slides.find((slide) => slide.kind === 'messages');
    expect(messages?.kind).toBe('messages');
    if (messages?.kind === 'messages') {
      expect(messages.messages.map((message) => message.personName)).toEqual(['Isabel', 'Víctor']);
    }

    const final = slides.at(-1);
    expect(final).toEqual({
      kind: 'final',
      questionId: 'final',
      image: '/presentation/acontecimiento.jpg',
    });

    const overrides = createEmptyOverrides();
    overrides.finalImage = 'https://example.com/cierre.jpg';
    const customized = buildPresentationSlides(makeResults(), overrides);
    expect(customized.at(-1)).toEqual({
      kind: 'final',
      questionId: 'final',
      image: 'https://example.com/cierre.jpg',
    });
  });
});
