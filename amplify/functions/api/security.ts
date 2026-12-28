import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { ADMIN_NAME } from '../../../shared/brand';
import {
  PEOPLE,
  getPerson,
  isAdminPersonId,
  type AdminPersonId,
  type Person,
} from '../../../shared/people';

export interface Secrets {
  adminPassword: string;
  linkSecret: string;
  sessionSecret: string;
}

export type AdminActorId = AdminPersonId | 'admin';

export interface AdminIdentity {
  id: AdminActorId;
  name: string;
}

const VOTER_TOKEN_DOMAIN = 'family-awards-2026:personal-link:v1:';
const SESSION_DOMAIN = 'family-awards-admin-session:v2';
const SESSION_VERSION = 'ma2';
export const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;

export const MIN_SECRET_LENGTHS = {
  adminPassword: 8,
  linkSecret: 32,
  sessionSecret: 32,
} as const;

/** Verifica que los secretos tengan longitud suficiente. Nunca revela su valor. */
export function secretsLookConfigured(secrets: Secrets): boolean {
  return (
    secrets.adminPassword.length >= MIN_SECRET_LENGTHS.adminPassword &&
    secrets.linkSecret.length >= MIN_SECRET_LENGTHS.linkSecret &&
    secrets.sessionSecret.length >= MIN_SECRET_LENGTHS.sessionSecret
  );
}

function sha256(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

function safeEqualStrings(a: string, b: string): boolean {
  // Comparar hashes evita filtrar la longitud y evita errores de timingSafeEqual.
  return timingSafeEqual(sha256(a), sha256(b));
}

export function verifyAdminPassword(candidate: string, expected: string): boolean {
  if (typeof candidate !== 'string' || candidate.length === 0) return false;
  return safeEqualStrings(candidate, expected);
}

/** Token opaco y determinista derivado de un secreto del servidor. */
export function deriveVoterToken(personId: string, linkSecret: string): string {
  return createHmac('sha256', linkSecret).update(`${VOTER_TOKEN_DOMAIN}${personId}`).digest('base64url');
}

/**
 * Busca la persona dueña de un token comparando en tiempo constante contra
 * los tokens derivados de las personas configuradas. No consulta la base de datos ni revela la causa.
 */
export function resolveVoterToken(token: string | undefined, linkSecret: string): Person | null {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const provided = Buffer.from(token, 'utf8');
  let match: Person | null = null;
  for (const person of PEOPLE) {
    const expected = Buffer.from(deriveVoterToken(person.id, linkSecret), 'utf8');
    if (expected.length === provided.length && timingSafeEqual(expected, provided) && match === null) {
      match = person;
    }
  }
  return match;
}

function signSessionPayload(payload: string, sessionSecret: string): string {
  return createHmac('sha256', sessionSecret).update(`${SESSION_DOMAIN}:${payload}`).digest('base64url');
}

/**
 * Sesión de administrador firmada. Incluye el identificador de quién administra
 * (contraseña maestra de admin, o Admins mediante su link personal).
 * Formato: ma2.<adminId>.<expiraMs>.<nonce>.<firma>
 */
export function createAdminSession(
  now: Date,
  sessionSecret: string,
  adminId: AdminActorId,
  ttlMs = ADMIN_SESSION_TTL_MS,
): { token: string; expiresAt: string } {
  const expiresAtMs = now.getTime() + ttlMs;
  const nonce = randomBytes(16).toString('base64url');
  const payload = `${SESSION_VERSION}.${adminId}.${expiresAtMs}.${nonce}`;
  const signature = signSessionPayload(payload, sessionSecret);
  return {
    token: `${payload}.${signature}`,
    expiresAt: new Date(expiresAtMs).toISOString(),
  };
}

export function verifyAdminSession(
  token: string | undefined,
  now: Date,
  sessionSecret: string,
): AdminIdentity | null {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 5) return null;
  const [version, adminId, expiresAtRaw, nonce, signature] = parts;
  if (version !== SESSION_VERSION || !adminId || !expiresAtRaw || !nonce || !signature) return null;
  if (adminId !== 'admin' && !isAdminPersonId(adminId)) return null;
  if (!/^\d{1,16}$/.test(expiresAtRaw) || !/^[A-Za-z0-9_-]{22}$/.test(nonce)) return null;
  if (!/^[A-Za-z0-9_-]{43}$/.test(signature)) return null;
  const expiresAtMs = Number(expiresAtRaw);
  if (!Number.isSafeInteger(expiresAtMs) || expiresAtMs <= now.getTime()) return null;
  const expected = signSessionPayload(
    `${version}.${adminId}.${expiresAtRaw}.${nonce}`,
    sessionSecret,
  );
  const expectedBuffer = Buffer.from(expected, 'utf8');
  const providedBuffer = Buffer.from(signature, 'utf8');
  if (expectedBuffer.length !== providedBuffer.length) return null;
  if (!timingSafeEqual(expectedBuffer, providedBuffer)) return null;
  if (adminId === 'admin') return { id: 'admin', name: ADMIN_NAME };
  if (!isAdminPersonId(adminId)) return null;
  const person = getPerson(adminId);
  if (!person) return null;
  return { id: adminId, name: person.name };
}
