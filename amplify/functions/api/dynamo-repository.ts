import { ConditionalCheckFailedException, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  ScanCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import {
  ALIAS_SK,
  PROFILE_SK,
  notificationsPk,
  profilePk,
  userPk,
  type AnswerRecord,
  type NominationRecord,
  type NotificationRecord,
  type Repository,
} from './repository';

function isConditionalCheckFailure(error: unknown): boolean {
  return (
    error instanceof ConditionalCheckFailedException ||
    (typeof error === 'object' &&
      error !== null &&
      'name' in error &&
      (error as { name?: unknown }).name === 'ConditionalCheckFailedException')
  );
}

/**
 * Tabla DynamoDB de una sola tabla (pk/sk):
 *  - USER#<personId> / NOM#<questionId>  → postulación de pregunta abierta
 *  - USER#<personId> / VOTE#<questionId> → voto (por persona o final)
 *  - NOTIF#<personId> / <createdAt>#<uuid> → notificación del admin
 *  - PROFILE#<personId> / META → foto de perfil (clave del objeto en S3)
 *  - PROFILE#<personId> / ALIAS → alias opcional de la persona
 *
 * Las claves garantizan una sola respuesta por pregunta y persona mediante
 * escrituras condicionales, sin necesidad de leer antes de escribir.
 */
export class DynamoRepository implements Repository {
  private readonly doc: DynamoDBDocumentClient;

  constructor(
    private readonly tableName: string,
    client: DynamoDBClient = new DynamoDBClient({}),
  ) {
    this.doc = DynamoDBDocumentClient.from(client, {
      marshallOptions: { removeUndefinedValues: true },
    });
  }

  async putAnswerIfAbsent(record: AnswerRecord): Promise<boolean> {
    try {
      await this.doc.send(
        new PutCommand({
          TableName: this.tableName,
          Item: record,
          ConditionExpression: 'attribute_not_exists(pk) AND attribute_not_exists(sk)',
        }),
      );
      return true;
    } catch (error) {
      if (isConditionalCheckFailure(error)) return false;
      throw error;
    }
  }

  async listUserAnswers(personId: string): Promise<AnswerRecord[]> {
    const items: AnswerRecord[] = [];
    let exclusiveStartKey: Record<string, unknown> | undefined;
    do {
      const result = await this.doc.send(
        new QueryCommand({
          TableName: this.tableName,
          KeyConditionExpression: 'pk = :pk',
          ExpressionAttributeValues: { ':pk': userPk(personId) },
          ConsistentRead: true,
          ExclusiveStartKey: exclusiveStartKey,
        }),
      );
      items.push(...((result.Items ?? []) as AnswerRecord[]));
      exclusiveStartKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
    } while (exclusiveStartKey);
    return items;
  }

  async listNominations(questionId: string): Promise<NominationRecord[]> {
    const items: NominationRecord[] = [];
    let exclusiveStartKey: Record<string, unknown> | undefined;
    do {
      const result = await this.doc.send(
        new ScanCommand({
          TableName: this.tableName,
          FilterExpression: '#entity = :nomination AND #questionId = :questionId',
          ExpressionAttributeNames: {
            '#entity': 'entity',
            '#questionId': 'questionId',
          },
          ExpressionAttributeValues: {
            ':nomination': 'nomination',
            ':questionId': questionId,
          },
          ConsistentRead: true,
          ExclusiveStartKey: exclusiveStartKey,
        }),
      );
      items.push(...((result.Items ?? []) as NominationRecord[]));
      exclusiveStartKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
    } while (exclusiveStartKey);
    return items;
  }

  async putNotifications(records: NotificationRecord[]): Promise<void> {
    await Promise.all(
      records.map((record) => {
        const { readAt, ...rest } = record;
        const item = readAt === null ? rest : { ...rest, readAt };
        return this.doc.send(new PutCommand({ TableName: this.tableName, Item: item }));
      }),
    );
  }

  async listNotifications(personId: string): Promise<NotificationRecord[]> {
    const items: NotificationRecord[] = [];
    let exclusiveStartKey: Record<string, unknown> | undefined;
    do {
      const result = await this.doc.send(
        new QueryCommand({
          TableName: this.tableName,
          KeyConditionExpression: 'pk = :pk',
          ExpressionAttributeValues: { ':pk': notificationsPk(personId) },
          ScanIndexForward: false,
          ConsistentRead: true,
          ExclusiveStartKey: exclusiveStartKey,
        }),
      );
      items.push(...((result.Items ?? []) as Array<Omit<NotificationRecord, 'readAt'> & { readAt?: string }>).map(
        (item) => ({ ...item, readAt: typeof item.readAt === 'string' ? item.readAt : null }),
      ));
      exclusiveStartKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
    } while (exclusiveStartKey);
    return items;
  }

  async markNotificationsRead(personId: string, ids: string[] | undefined, readAt: string): Promise<number> {
    let targetIds: string[];
    if (ids === undefined) {
      const notifications = await this.listNotifications(personId);
      targetIds = notifications.filter((notification) => notification.readAt === null).map((notification) => notification.sk);
    } else {
      targetIds = [...new Set(ids)];
    }

    const results = await Promise.all(
      targetIds.map(async (id) => {
        try {
          await this.doc.send(
            new UpdateCommand({
              TableName: this.tableName,
              Key: { pk: notificationsPk(personId), sk: id },
              UpdateExpression: 'SET readAt = :readAt',
              ConditionExpression: 'attribute_exists(pk) AND attribute_not_exists(readAt)',
              ExpressionAttributeValues: { ':readAt': readAt },
            }),
          );
          return true;
        } catch (error) {
          if (isConditionalCheckFailure(error)) return false;
          throw error;
        }
      }),
    );
    return results.filter(Boolean).length;
  }

  async getPhotoKey(personId: string): Promise<string | null> {
    const result = await this.doc.send(
      new GetCommand({
        TableName: this.tableName,
        Key: { pk: profilePk(personId), sk: PROFILE_SK },
        ConsistentRead: true,
      }),
    );
    const photoKey = result.Item?.photoKey;
    return typeof photoKey === 'string' && photoKey.length > 0 ? photoKey : null;
  }

  async setPhotoKey(personId: string, photoKey: string | null, updatedAt: string): Promise<void> {
    await this.doc.send(
      new PutCommand({
        TableName: this.tableName,
        Item: {
          pk: profilePk(personId),
          sk: PROFILE_SK,
          entity: 'profile',
          personId,
          photoKey: photoKey ?? undefined,
          updatedAt,
        },
      }),
    );
  }

  async getAlias(personId: string): Promise<string | null> {
    const result = await this.doc.send(
      new GetCommand({
        TableName: this.tableName,
        Key: { pk: profilePk(personId), sk: ALIAS_SK },
        ConsistentRead: true,
      }),
    );
    const alias = result.Item?.alias;
    return typeof alias === 'string' && alias.length > 0 ? alias : null;
  }

  async setAlias(personId: string, alias: string | null, updatedAt: string): Promise<void> {
    if (alias === null) {
      await this.doc.send(
        new DeleteCommand({
          TableName: this.tableName,
          Key: { pk: profilePk(personId), sk: ALIAS_SK },
        }),
      );
      return;
    }
    await this.doc.send(
      new PutCommand({
        TableName: this.tableName,
        Item: {
          pk: profilePk(personId),
          sk: ALIAS_SK,
          entity: 'profile',
          personId,
          alias,
          updatedAt,
        },
      }),
    );
  }
}
