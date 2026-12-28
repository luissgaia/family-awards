import type {
  AnswerRecord,
  NominationRecord,
  NotificationRecord,
  Repository,
} from './repository';

/**
 * Implementación en memoria para pruebas y para el servidor local de desarrollo.
 * No se usa en producción: Lambda utiliza DynamoRepository.
 */
export class MemoryRepository implements Repository {
  private readonly answers = new Map<string, AnswerRecord>();
  private readonly notifications = new Map<string, NotificationRecord>();
  private readonly photoKeys = new Map<string, string>();
  private readonly aliases = new Map<string, string>();

  async putAnswerIfAbsent(record: AnswerRecord): Promise<boolean> {
    const key = `${record.pk}\u0000${record.sk}`;
    if (this.answers.has(key)) return false;
    this.answers.set(key, structuredClone(record));
    return true;
  }

  async listUserAnswers(personId: string): Promise<AnswerRecord[]> {
    const pk = `USER#${personId}`;
    return [...this.answers.values()]
      .filter((record) => record.pk === pk)
      .map((record) => structuredClone(record));
  }

  async listNominations(questionId: string): Promise<NominationRecord[]> {
    return [...this.answers.values()]
      .filter(
        (record): record is NominationRecord =>
          record.entity === 'nomination' && record.questionId === questionId,
      )
      .map((record) => structuredClone(record));
  }

  async putNotifications(records: NotificationRecord[]): Promise<void> {
    for (const record of records) {
      this.notifications.set(`${record.pk}\u0000${record.sk}`, structuredClone(record));
    }
  }

  async listNotifications(personId: string): Promise<NotificationRecord[]> {
    const pk = `NOTIF#${personId}`;
    return [...this.notifications.values()]
      .filter((record) => record.pk === pk)
      .map((record) => structuredClone(record))
      .sort((a, b) => b.sk.localeCompare(a.sk));
  }

  async markNotificationsRead(personId: string, ids: string[] | undefined, readAt: string): Promise<number> {
    const pk = `NOTIF#${personId}`;
    const wanted = ids === undefined ? null : new Set(ids);
    let count = 0;
    for (const [key, record] of this.notifications.entries()) {
      if (record.pk !== pk) continue;
      if (wanted && !wanted.has(record.sk)) continue;
      if (record.readAt !== null) continue;
      record.readAt = readAt;
      this.notifications.set(key, record);
      count += 1;
    }
    return count;
  }

  async getPhotoKey(personId: string): Promise<string | null> {
    return this.photoKeys.get(personId) ?? null;
  }

  async setPhotoKey(personId: string, photoKey: string | null, _updatedAt: string): Promise<void> {
    if (photoKey === null) this.photoKeys.delete(personId);
    else this.photoKeys.set(personId, photoKey);
  }

  async getAlias(personId: string): Promise<string | null> {
    return this.aliases.get(personId) ?? null;
  }

  async setAlias(personId: string, alias: string | null, _updatedAt: string): Promise<void> {
    if (alias === null) this.aliases.delete(personId);
    else this.aliases.set(personId, alias);
  }

  /** Solo para pruebas: inspección directa del estado. */
  snapshot(): { answers: AnswerRecord[]; notifications: NotificationRecord[] } {
    return {
      answers: [...this.answers.values()].map((record) => structuredClone(record)),
      notifications: [...this.notifications.values()].map((record) => structuredClone(record)),
    };
  }
}
