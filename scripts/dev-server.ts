import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import { APP_NAME } from '../shared/brand';
import { PHOTO_LIMITS, isAllowedPhotoType } from '../shared/photos';
import { getPhase } from '../shared/schedule';
import { createApp, type ApiRequest } from '../amplify/functions/api/app';
import { MemoryRepository } from '../amplify/functions/api/memory-repository';
import { MemoryPhotoStorage } from '../amplify/functions/api/photo-storage';
import { getDevConfig } from './dev-config';
import { seedDevData } from './dev-seed';

const config = getDevConfig();
const repo = new MemoryRepository();
const photoStorage = new MemoryPhotoStorage('/api/__dev/photo-upload');
if (process.env.DEV_SEED === '1') {
  const summary = await seedDevData(repo, photoStorage);
  console.log(
    `Datos simulados cargados: ${summary.directVotes} votos directos, ${summary.openNominations} postulaciones, ${summary.finalVotes} votos finales, ${summary.messages} mensajes, ${summary.aliases} alias, ${summary.photos} fotos.`,
  );
}
let fixedNow: Date | null = config.initialNow ? new Date(config.initialNow) : null;

if (fixedNow && Number.isNaN(fixedNow.getTime())) {
  console.error('VOTE_NOW no es una fecha válida.');
  process.exit(1);
}

const app = createApp({
  repo,
  photoStorage,
  secrets: {
    adminPassword: config.adminPassword,
    linkSecret: config.linkSecret,
    sessionSecret: config.sessionSecret,
  },
  clock: () => (fixedNow ? new Date(fixedNow.getTime()) : new Date()),
  sleep: () => Promise.resolve(),
});

const MAX_BODY_BYTES = 64 * 1024;

function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'access-control-allow-origin': '*',
  });
  res.end(body);
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function normalizeNodeHeaders(req: IncomingMessage): Record<string, string | undefined> {
  const headers: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(req.headers)) {
    headers[key] = Array.isArray(value) ? value.join(', ') : value;
  }
  return headers;
}

async function handleDevClock(req: IncomingMessage, res: ServerResponse, body: string): Promise<void> {
  if (!config.allowDevClock) {
    sendJson(res, 404, { error: { code: 'NOT_FOUND', message: 'No encontrado.' } });
    return;
  }
  if (req.method === 'GET') {
    const now = fixedNow ?? new Date();
    sendJson(res, 200, { now: now.toISOString(), phase: getPhase(now), fixed: fixedNow !== null });
    return;
  }
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: { code: 'METHOD_NOT_ALLOWED', message: 'Método no permitido.' } });
    return;
  }
  try {
    const parsed = body ? (JSON.parse(body) as { now?: unknown }) : {};
    if (parsed.now === null || parsed.now === undefined) {
      fixedNow = null;
      const now = new Date();
      sendJson(res, 200, { now: now.toISOString(), phase: getPhase(now), fixed: false });
      return;
    }
    if (typeof parsed.now !== 'string') throw new Error('invalid');
    const next = new Date(parsed.now);
    if (Number.isNaN(next.getTime())) throw new Error('invalid');
    fixedNow = next;
    sendJson(res, 200, { now: next.toISOString(), phase: getPhase(next), fixed: true });
  } catch {
    sendJson(res, 400, { error: { code: 'INVALID_DATE', message: 'Usa { "now": "2026-12-26T12:00:00-06:00" } o { "now": null }.' } });
  }
}

async function handleDevPhotoUpload(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const contentLength = Number(req.headers['content-length'] ?? 0);
  if (Number.isFinite(contentLength) && contentLength > PHOTO_LIMITS.maxBytes + 1024 * 1024) {
    sendJson(res, 413, { error: { code: 'PAYLOAD_TOO_LARGE', message: 'La foto es demasiado grande.' } });
    req.resume();
    return;
  }
  try {
    const headers = new Headers();
    for (const [key, value] of Object.entries(normalizeNodeHeaders(req))) {
      if (value !== undefined) headers.set(key, value);
    }
    const webRequest = new Request('http://localhost/__dev/photo-upload', {
      method: 'POST',
      headers,
      body: Readable.toWeb(req) as unknown as BodyInit,
      duplex: 'half',
    } as RequestInit & { duplex: 'half' });
    const form = await webRequest.formData();
    const key = form.get('key');
    const file = form.get('file');
    if (
      typeof key !== 'string' ||
      !/^profile-photos\/[a-z0-9-]+\/[A-Za-z0-9_-]{1,80}\.(jpg|png|webp)$/.test(key)
    ) {
      sendJson(res, 400, { error: { code: 'INVALID_KEY', message: 'La clave de la foto no es válida.' } });
      return;
    }
    if (!(file instanceof File)) {
      sendJson(res, 400, { error: { code: 'MISSING_FILE', message: 'Falta el archivo de la foto.' } });
      return;
    }
    if (!isAllowedPhotoType(file.type) || file.size <= 0 || file.size > PHOTO_LIMITS.maxBytes) {
      sendJson(res, 400, { error: { code: 'INVALID_PHOTO', message: 'La foto no es válida.' } });
      return;
    }
    photoStorage.put(key, file.type, new Uint8Array(await file.arrayBuffer()));
    res.writeHead(200, { 'access-control-allow-origin': '*', 'cache-control': 'no-store' });
    res.end();
  } catch {
    sendJson(res, 400, { error: { code: 'UPLOAD_FAILED', message: 'No se pudo procesar la foto.' } });
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', 'http://localhost');

    if (url.pathname === '/__dev/photo-upload' && req.method === 'POST') {
      await handleDevPhotoUpload(req, res);
      return;
    }

    const rawBody = req.method === 'GET' || req.method === 'HEAD' ? '' : await readBody(req);

    if (url.pathname === '/__dev/clock') {
      await handleDevClock(req, res, rawBody);
      return;
    }

    const apiRequest: ApiRequest = {
      method: req.method ?? 'GET',
      path: url.pathname,
      headers: normalizeNodeHeaders(req),
      body: rawBody === '' ? undefined : rawBody,
    };
    const response = await app.handle(apiRequest);
    res.writeHead(response.statusCode, response.headers);
    res.end(response.body);
  } catch (error) {
    if (error instanceof Error && error.message === 'PAYLOAD_TOO_LARGE') {
      sendJson(res, 413, { error: { code: 'PAYLOAD_TOO_LARGE', message: 'La solicitud es demasiado grande.' } });
      return;
    }
    console.error('Error en el servidor local:', error instanceof Error ? error.message : error);
    sendJson(res, 500, {
      error: { code: 'INTERNAL_ERROR', message: 'Algo salió mal en el servidor local.' },
    });
  }
});

server.listen(config.apiPort, '127.0.0.1', () => {
  const now = fixedNow ?? new Date();
  console.log(`\n${APP_NAME} · API local en http://127.0.0.1:${config.apiPort}`);
  console.log(`Fase actual simulada: ${getPhase(now)} (${now.toISOString()})`);
  if (config.allowDevClock) {
    console.log('Reloj de desarrollo habilitado: POST /__dev/clock con { "now": "<ISO>" | null }');
  }
  console.log(`Panel de admin local: ${config.webUrl}/admin`);
  console.log('Link general: /v (cada persona elige su nombre). También puedes verlo con: npm run dev:links\n');
});

function shutdown(): void {
  server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
