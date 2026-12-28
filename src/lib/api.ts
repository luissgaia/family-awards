import type { PhotoContentType } from '../../shared/photos';
import type {
  AdminLinksResponse,
  AdminResultsResponse,
  AliasRequest,
  AdminLoginResponse,
  AdminOverview,
  ApiErrorBody,
  MarkNotificationsReadResponse,
  NominationRequest,
  OkResponse,
  PeopleResponse,
  PhotoUploadResponse,
  SendReminderRequest,
  SendReminderResponse,
  VoterSessionResponse,
  VoterState,
  VoteRequest,
} from '../../shared/types';
import { getApiBaseUrl } from './config';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
  voterToken?: string;
  adminToken?: string;
}

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  if (typeof value !== 'object' || value === null) return false;
  const error = (value as { error?: unknown }).error;
  if (typeof error !== 'object' || error === null) return false;
  const candidate = error as { code?: unknown; message?: unknown };
  return typeof candidate.code === 'string' && typeof candidate.message === 'string';
}

function fallbackMessage(status: number): string {
  if (status === 401) return 'No tienes acceso. Vuelve a intentarlo.';
  if (status === 403) return 'Esta acción no está disponible en este momento.';
  if (status === 404) return 'No encontramos lo que buscabas.';
  if (status === 429) return 'Demasiados intentos. Espera un momento y vuelve a probar.';
  if (status >= 500) return 'El servicio no está disponible en este momento. Inténtalo de nuevo en unos minutos.';
  return 'No pudimos completar la solicitud. Inténtalo de nuevo.';
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) {
    throw new ApiError(
      0,
      'API_NOT_CONFIGURED',
      'La aplicación aún no está conectada al servidor. Avisa al administrador.',
    );
  }

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.voterToken) headers['X-Voter-Token'] = options.voterToken;
  if (options.adminToken) headers.Authorization = `Bearer ${options.adminToken}`;

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'No pudimos conectarnos con el servidor. Revisa tu conexión e inténtalo de nuevo.',
    );
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    if (isApiErrorBody(payload)) {
      throw new ApiError(response.status, payload.error.code, payload.error.message);
    }
    throw new ApiError(response.status, 'HTTP_ERROR', fallbackMessage(response.status));
  }

  return payload as T;
}

export const api = {
  getPeople: () => request<PeopleResponse>('/people'),

  selectPerson: (personId: string) =>
    request<VoterSessionResponse>('/voter/session', { method: 'POST', body: { personId } }),

  getMe: (voterToken: string) => request<VoterState>('/me', { voterToken }),

  updateAlias: (voterToken: string, body: AliasRequest) =>
    request<OkResponse>('/me/alias', { method: 'POST', voterToken, body }),

  submitNomination: (voterToken: string, body: NominationRequest) =>
    request<OkResponse>('/nominations', { method: 'POST', voterToken, body }),

  submitVote: (voterToken: string, body: VoteRequest) =>
    request<OkResponse>('/votes', { method: 'POST', voterToken, body }),

  markNotificationsRead: (voterToken: string, ids?: string[]) =>
    request<MarkNotificationsReadResponse>('/notifications/read', {
      method: 'POST',
      voterToken,
      body: ids === undefined ? {} : { ids },
    }),

  requestPhotoUpload: (voterToken: string, contentType: PhotoContentType) =>
    request<PhotoUploadResponse>('/me/photo/upload-url', {
      method: 'POST',
      voterToken,
      body: { contentType },
    }),

  confirmPhoto: (voterToken: string, key: string) =>
    request<OkResponse>('/me/photo/confirm', { method: 'POST', voterToken, body: { key } }),

  removePhoto: (voterToken: string) =>
    request<OkResponse>('/me/photo/remove', { method: 'POST', voterToken, body: {} }),

  adminLogin: (password: string) =>
    request<AdminLoginResponse>('/admin/login', { method: 'POST', body: { password } }),

  adminLoginWithLink: (voterToken: string) =>
    request<AdminLoginResponse>('/admin/login', { method: 'POST', voterToken, body: {} }),

  adminOverview: (adminToken: string) =>
    request<AdminOverview>('/admin/overview', { adminToken }),

  adminLinks: (adminToken: string) =>
    request<AdminLinksResponse>('/admin/links', { adminToken }),

  adminResults: (adminToken: string) =>
    request<AdminResultsResponse>('/admin/results', { adminToken }),

  sendReminder: (adminToken: string, body: SendReminderRequest) =>
    request<SendReminderResponse>('/admin/notifications', { method: 'POST', adminToken, body }),
};
