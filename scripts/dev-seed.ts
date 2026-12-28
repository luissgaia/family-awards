import { nominationOptionId } from '../amplify/functions/api/app';
import {
  nominationSk,
  userPk,
  voteSk,
  type NominationRecord,
  type VoteRecord,
} from '../amplify/functions/api/repository';
import type { MemoryRepository } from '../amplify/functions/api/memory-repository';
import type { MemoryPhotoStorage } from '../amplify/functions/api/photo-storage';
import { PEOPLE, getInitials, getPerson } from '../shared/people';
import { FIXED_VOTE_QUESTIONS, OPEN_QUESTIONS } from '../shared/questions';
import { normalizeFreeText } from '../shared/text';

export interface SeedSummary {
  directVotes: number;
  openNominations: number;
  finalVotes: number;
  messages: number;
  aliases: number;
  photos: number;
}

interface Participation {
  direct: number;
  open: number;
  message: boolean;
  finals: number;
}

const PARTICIPATION: Record<string, Participation> = {
  // Etapa completa y votos finales por postulaciones hechos.
  cecilia: { direct: 11, open: 3, message: true, finals: 3 },
  daniel: { direct: 11, open: 3, message: true, finals: 3 },
  elena: { direct: 11, open: 3, message: true, finals: 3 },
  isabel: { direct: 11, open: 3, message: true, finals: 3 },
  jorge: { direct: 11, open: 3, message: true, finals: 3 },
  laura: { direct: 11, open: 3, message: true, finals: 3 },
  mariana: { direct: 11, open: 3, message: true, finals: 3 },
  victor: { direct: 11, open: 3, message: true, finals: 3 },
  // Pendientes en fase final.
  sofia: { direct: 3, open: 0, message: false, finals: 0 },
  tomas: { direct: 0, open: 0, message: false, finals: 0 },
};

const ALIASES: Record<string, string> = {
  cecilia: 'La jefa',
  daniel: 'El dramático',
  elena: 'La consentida',
  isabel: 'La risueña',
  jorge: 'El bromista',
  laura: 'La anfitriona',
  mariana: 'La organizadora',
  sofia: 'La creativa',
  tomas: 'El pequeño',
  victor: 'El consejero',
};

const OPEN_TEXTS: Record<string, readonly string[]> = {
  pelea: [
    'Fue entre Daniel y Jorge por el control del control remoto',
    'La pelea por quién se queda con el último tamal de la cena',
    'Daniel y Laura discutiendo por la playlist de la posada',
    'Elena y Mariana por la receta del pavo',
    'Isabel y Cecilia por el asiento del carro en el viaje familiar',
    'Cecilia y Mariana por quién lava los trastes después de la cena',
    'Víctor y Tomás por el volumen de la televisión en el partido',
    'Sofía y Laura por la última rebanada de pastel',
  ],
  gatada: [
    'Elena llegó al baile con dos pasteles y un mariachi',
    'Laura se quedó dormida en la posada y despertó con bigote pintado',
    'Tomás confundió la sal con el azúcar en el ponche',
    'Isabel mandó el mensaje de buenas noches al grupo equivocado',
    'Mariana se aprendió la coreografía y nadie más sabía los pasos',
    'Cecilia cantó el himno nacional en plena mañanita',
    'Víctor se puso el suéter al revés en la foto familiar',
    'Daniel puso el árbol de Navidad en enero',
  ],
  acontecimiento: [
    'La posada en casa de Laura terminó en karaoke',
    'El viaje de la familia a la playa bajo la lluvia',
    'La vez que toda la familia se quedó sin luz en Nochebuena',
    'El nacimiento del nuevo integrante de la familia',
    'La final del torneo de juegos de mesa en casa de Víctor',
    'La comida familiar que duró hasta la madrugada',
    'El día que todos cocinaron juntos por primera vez',
    'La excursión que terminó con todos cantando en el camión',
  ],
};

const MESSAGES: Record<string, string> = {
  cecilia: 'Gracias por este año, familia. Los quiero mucho y que el próximo venga con más risas.',
  daniel: 'Gracias por tantas risas y por acompañarnos siempre. ¡Felices fiestas!',
  elena: 'Que el próximo año venga con más historias para contar y más tiempo juntos.',
  isabel: 'Un abrazo enorme y felices fiestas para todos. Gracias por este año.',
  jorge: 'Gracias por este año, por la paciencia y por los buenos momentos compartidos.',
  laura: 'Los quiero mucho, gracias por estar siempre y por hacer todo más bonito.',
  mariana: 'Gracias por cada momento compartido este año. Ojalá el que viene sea aún mejor.',
  victor: 'Gracias por este año tan especial, familia. Los quiero y los admiro mucho.',
};

const PERSON_PICK_PATTERN = [0, 0, 1, 0, 2, 0, 1, 0, 0, 1] as const;

/**
 * Casos de resultados en las preguntas de voto por persona de la primera etapa.
 * El índice corresponde al orden de PEOPLE.
 */
const PERSON_OVERRIDE_PATTERNS: Record<string, readonly string[]> = {
  chismoso: [
    'daniel',
    'daniel',
    'elena',
    'daniel',
    'jorge',
    'elena',
    'daniel',
    'elena',
    '',
    'jorge',
  ],
  dramatico: [
    'jorge',
    'elena',
    'jorge',
    'elena',
    'jorge',
    'jorge',
    'elena',
    'jorge',
    '',
    'elena',
  ],
  carcel: [
    'victor',
    'daniel',
    'mariana',
    'cecilia',
    'daniel',
    'victor',
    'mariana',
    'cecilia',
    '',
    'daniel',
  ],
};

function isoAt(baseMs: number, minutes: number): string {
  return new Date(baseMs + minutes * 60_000).toISOString();
}

const PHOTO_PEOPLE = new Set([
  'cecilia',
  'daniel',
  'elena',
  'isabel',
  'jorge',
  'laura',
]);

const AVATAR_PALETTES = [
  ['#c83046', '#8f1d2c'],
  ['#16705b', '#0b4033'],
  ['#d6a74b', '#a87628'],
  ['#3d6fd1', '#274892'],
  ['#6b49b3', '#4b2f8c'],
  ['#c17a3d', '#8b5525'],
] as const;

function buildSeedAvatar(name: string, index: number): Uint8Array {
  const initials = getInitials(name);
  const [from, to] = AVATAR_PALETTES[index % AVATAR_PALETTES.length]!;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${from}"/>
      <stop offset="1" stop-color="${to}"/>
    </linearGradient>
  </defs>
  <rect width="128" height="128" rx="64" fill="url(#bg)"/>
  <circle cx="22" cy="24" r="4" fill="#ffffff" opacity="0.28"/>
  <circle cx="104" cy="32" r="3" fill="#ffffff" opacity="0.24"/>
  <circle cx="96" cy="98" r="4" fill="#ffffff" opacity="0.2"/>
  <circle cx="64" cy="64" r="43" fill="none" stroke="#ffffff" stroke-opacity="0.28" stroke-width="3"/>
  <text x="64" y="80" text-anchor="middle" font-family="Georgia, serif" font-size="50" font-weight="700" fill="#fffaf0">${initials}</text>
  <circle cx="64" cy="64" r="60" fill="none" stroke="#ffffff" stroke-opacity="0.55" stroke-width="4"/>
</svg>`;
  return new TextEncoder().encode(svg);
}

export async function seedDevData(
  repo: MemoryRepository,
  photoStorage?: MemoryPhotoStorage,
): Promise<SeedSummary> {
  const baseMs = Date.parse('2026-12-15T10:00:00-06:00');
  const finalBaseMs = Date.parse('2026-12-26T10:00:00-06:00');
  const summary: SeedSummary = {
    directVotes: 0,
    openNominations: 0,
    finalVotes: 0,
    messages: 0,
    aliases: 0,
    photos: 0,
  };

  for (const [personId, alias] of Object.entries(ALIASES)) {
    await repo.setAlias(personId, alias, isoAt(baseMs, -30));
    summary.aliases += 1;
  }

  if (photoStorage) {
    for (const [personIndex, person] of PEOPLE.entries()) {
      if (!PHOTO_PEOPLE.has(person.id)) continue;
      const key = `profile-photos/${person.id}/seed-avatar.svg`;
      photoStorage.put(key, 'image/svg+xml', buildSeedAvatar(person.name, personIndex));
      await repo.setPhotoKey(person.id, key, isoAt(baseMs, -20));
      summary.photos += 1;
    }
  }

  const nominationsByQuestion = new Map<string, string[]>();
  const nextTextIndexByQuestion = new Map<string, number>();

  for (const [personIndex, person] of PEOPLE.entries()) {
    const config = PARTICIPATION[person.id] ?? { direct: 0, open: 0, message: false, finals: 0 };

    // Votos directos por persona.
    for (let questionIndex = 0; questionIndex < config.direct; questionIndex += 1) {
      const question = FIXED_VOTE_QUESTIONS[questionIndex];
      if (!question) continue;
      const overridePersonId = PERSON_OVERRIDE_PATTERNS[question.id]?.[personIndex];
      const overrideTarget = overridePersonId ? getPerson(overridePersonId) : undefined;
      let optionId: string;
      let optionLabel: string;
      if (overrideTarget) {
        optionId = overrideTarget.id;
        optionLabel = overrideTarget.name;
      } else {
        const preferred = (questionIndex * 3 + 2) % PEOPLE.length;
        const secondary = (questionIndex * 3 + 7) % PEOPLE.length;
        const tertiary = (questionIndex * 5 + 11) % PEOPLE.length;
        const pattern = PERSON_PICK_PATTERN[personIndex % PERSON_PICK_PATTERN.length] ?? 0;
        const targetIndex = pattern === 0 ? preferred : pattern === 1 ? secondary : tertiary;
        const target = PEOPLE[targetIndex]!;
        optionId = target.id;
        optionLabel = target.name;
      }
      const record: VoteRecord = {
        pk: userPk(person.id),
        sk: voteSk(question.id),
        entity: 'vote',
        questionId: question.id,
        personId: person.id,
        voteKind: 'person',
        optionId,
        optionLabel,
        createdAt: isoAt(baseMs, personIndex * 20 + questionIndex),
      };
      if (await repo.putAnswerIfAbsent(record)) summary.directVotes += 1;
    }

    // Postulaciones a preguntas abiertas.
    for (let questionIndex = 0; questionIndex < config.open; questionIndex += 1) {
      const question = OPEN_QUESTIONS[questionIndex];
      if (!question) continue;
      const texts = OPEN_TEXTS[question.id] ?? [];
      if (texts.length === 0) continue;
      const nextIndex = nextTextIndexByQuestion.get(question.id) ?? 0;
      const text = texts[nextIndex % texts.length]!;
      nextTextIndexByQuestion.set(question.id, nextIndex + 1);
      const record: NominationRecord = {
        pk: userPk(person.id),
        sk: nominationSk(question.id),
        entity: 'nomination',
        questionId: question.id,
        personId: person.id,
        text,
        optionId: nominationOptionId(question.id, text),
        createdAt: isoAt(baseMs, 1_000 + personIndex * 25 + questionIndex),
      };
      if (await repo.putAnswerIfAbsent(record)) {
        summary.openNominations += 1;
        const list = nominationsByQuestion.get(question.id) ?? [];
        if (!list.includes(record.text)) list.push(record.text);
        nominationsByQuestion.set(question.id, list);
      }
    }

    // Mensaje de la pregunta final.
    if (config.message) {
      const text = MESSAGES[person.id];
      if (text) {
        const record: NominationRecord = {
          pk: userPk(person.id),
          sk: nominationSk('mensaje'),
          entity: 'nomination',
          questionId: 'mensaje',
          personId: person.id,
          text,
          optionId: '',
          createdAt: isoAt(baseMs, 2_000 + personIndex * 10),
        };
        if (await repo.putAnswerIfAbsent(record)) summary.messages += 1;
      }
    }
  }

  // Votos finales de preguntas abiertas (simulan la fase final).
  for (const [personIndex, person] of PEOPLE.entries()) {
    const config = PARTICIPATION[person.id] ?? { direct: 0, open: 0, message: false, finals: 0 };
    for (let voteIndex = 0; voteIndex < config.finals; voteIndex += 1) {
      const questionIndex = (personIndex + voteIndex) % OPEN_QUESTIONS.length;
      const question = OPEN_QUESTIONS[questionIndex];
      if (!question) continue;
      const options = nominationsByQuestion.get(question.id) ?? [];
      if (options.length === 0) continue;
      const pattern = [0, 0, 1, 0, 2, 0, 1][(personIndex + questionIndex) % 7] ?? 0;
      const chosenText = options[pattern % options.length]!;
      const optionId = nominationOptionId(question.id, chosenText);
      const record: VoteRecord = {
        pk: userPk(person.id),
        sk: voteSk(question.id),
        entity: 'vote',
        questionId: question.id,
        personId: person.id,
        voteKind: 'final',
        optionId,
        optionLabel: normalizeFreeText(chosenText),
        createdAt: isoAt(finalBaseMs, personIndex * 15 + questionIndex),
      };
      if (await repo.putAnswerIfAbsent(record)) summary.finalVotes += 1;
    }
  }

  return summary;
}
