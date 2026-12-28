export interface Person {
  readonly id: string;
  readonly name: string;
}

export const ALIAS_MAX_LENGTH = 24;

/**
 * Las 10 personas que se pueden elegir en las categorías de voto directo.
 * El orden también es el orden en que aparecen las opciones en la papeleta.
 */
export const PEOPLE = [
  { id: 'cecilia', name: 'Cecilia' },
  { id: 'daniel', name: 'Daniel' },
  { id: 'elena', name: 'Elena' },
  { id: 'isabel', name: 'Isabel' },
  { id: 'jorge', name: 'Jorge' },
  { id: 'laura', name: 'Laura' },
  { id: 'mariana', name: 'Mariana' },
  { id: 'sofia', name: 'Sofía' },
  { id: 'tomas', name: 'Tomás' },
  { id: 'victor', name: 'Víctor' },
] as const satisfies readonly Person[];

export type PersonId = (typeof PEOPLE)[number]['id'];

export const PERSON_IDS: readonly PersonId[] = PEOPLE.map((person) => person.id);

/** Personas cuyo acceso (al elegir su nombre) también abre el panel de administración. */
export const ADMIN_PERSON_IDS = ['laura', 'victor'] as const;
export type AdminPersonId = (typeof ADMIN_PERSON_IDS)[number];

export function isAdminPersonId(value: unknown): value is AdminPersonId {
  return typeof value === 'string' && (ADMIN_PERSON_IDS as readonly string[]).includes(value);
}

const PEOPLE_BY_ID = new Map<string, Person>(PEOPLE.map((person) => [person.id, person]));

export function getPerson(id: string): Person | undefined {
  return PEOPLE_BY_ID.get(id);
}

export function isPersonId(value: unknown): value is PersonId {
  return typeof value === 'string' && PEOPLE_BY_ID.has(value);
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}
