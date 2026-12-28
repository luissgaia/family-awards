export type VoteKind = 'person' | 'choice' | 'final';

export interface NominationRecord {
  pk: string;
  sk: string;
  entity: 'nomination';
  questionId: string;
  personId: string;
  text: string;
  optionId: string;
  createdAt: string;
}

export interface VoteRecord {
  pk: string;
  sk: string;
  entity: 'vote';
  questionId: string;
  personId: string;
  voteKind: VoteKind;
  optionId: string;
  optionLabel: string;
  createdAt: string;
}

export interface NotificationRecord {
  pk: string;
  sk: string;
  entity: 'notification';
  personId: string;
  message: string;
  createdAt: string;
  createdBy: string;
  readAt: string | null;
}

export type AnswerRecord = NominationRecord | VoteRecord;

export function userPk(personId: string): string {
  return `USER#${personId}`;
}

export function notificationsPk(personId: string): string {
  return `NOTIF#${personId}`;
}

export function nominationSk(questionId: string): string {
  return `NOM#${questionId}`;
}

export function voteSk(questionId: string): string {
  return `VOTE#${questionId}`;
}

export function profilePk(personId: string): string {
  return `PROFILE#${personId}`;
}

export const PROFILE_SK = 'META';
export const ALIAS_SK = 'ALIAS';

export interface Repository {
  /** Devuelve false si ya existía una respuesta con la misma clave (sin sobrescribir). */
  putAnswerIfAbsent(record: AnswerRecord): Promise<boolean>;
  /** Respuestas de una persona, leídas de forma consistente. */
  listUserAnswers(personId: string): Promise<AnswerRecord[]>;
  /** Todas las postulaciones de una pregunta abierta (solo texto y metadatos, sin uso de admin). */
  listNominations(questionId: string): Promise<NominationRecord[]>;
  putNotifications(records: NotificationRecord[]): Promise<void>;
  /** Notificaciones de una persona, de la más reciente a la más antigua. */
  listNotifications(personId: string): Promise<NotificationRecord[]>;
  /** Marca como leídas las notificaciones indicadas (o todas si ids es undefined). */
  markNotificationsRead(personId: string, ids: string[] | undefined, readAt: string): Promise<number>;
  /** Clave S3 de la foto de perfil vigente, o null si la persona no tiene foto. */
  getPhotoKey(personId: string): Promise<string | null>;
  /** Guarda (o borra, con null) la clave de la foto de perfil. */
  setPhotoKey(personId: string, photoKey: string | null, updatedAt: string): Promise<void>;
  /** Alias opcional de la persona, o null si no tiene. */
  getAlias(personId: string): Promise<string | null>;
  /** Guarda (o borra, con null) el alias de la persona. */
  setAlias(personId: string, alias: string | null, updatedAt: string): Promise<void>;
}
