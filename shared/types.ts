import type { PhotoContentType } from './photos';
import type { QuestionCategory, QuestionType } from './questions';

export type Phase = 'nominations' | 'final' | 'closed';

export interface ScheduleInfo {
  eventYear: number;
  timezone: string;
  timezoneLabel: string;
  /** 23 de diciembre de 2026, 23:59:59.999 (hora de México) */
  nominationsCloseAt: string;
  /** 24 de diciembre de 2026, 00:00:00.000 (hora de México) */
  finalVotingStartAt: string;
  /** 29 de diciembre de 2026, 23:59:59.999 (hora de México) */
  finalVotingEndAt: string;
}

export interface OptionView {
  id: string;
  label: string;
  /** En votación final de preguntas abiertas: opción postulada por este votante. */
  isOwnNomination?: boolean;
}

export interface MyNomination {
  text: string;
  submittedAt: string;
}

export type DirectVoteKind = 'person' | 'choice' | 'final';

export interface MyVote {
  optionId: string;
  optionLabel: string;
  castAt: string;
  kind: DirectVoteKind;
}

export interface VoterQuestionView {
  id: string;
  number: number;
  type: QuestionType;
  category: QuestionCategory;
  title: string;
  description: string;
  placeholder?: string;
  /** Texto que ESTE usuario envió (solo preguntas abiertas). */
  myNomination: MyNomination | null;
  /** Voto que ESTE usuario registró (de cualquier tipo). */
  myVote: MyVote | null;
  canNominate: boolean;
  canVote: boolean;
  voteKind: DirectVoteKind | null;
  /** Opciones disponibles para votar en este momento. */
  options: OptionView[];
}

export interface NotificationView {
  id: string;
  message: string;
  createdAt: string;
  readAt: string | null;
  /** Nombre del administrador que envió el aviso (Admin). */
  createdBy: string;
}

export interface VoterState {
  person: {
    id: string;
    name: string;
    /** Alias opcional configurado por la persona. */
    alias: string | null;
    /** URL firmada temporal de la foto de perfil, o null si no tiene. */
    photoUrl: string | null;
  };
  canAccessAdmin: boolean;
  serverTime: string;
  phase: Phase;
  schedule: ScheduleInfo;
  requiredActions: number;
  completedActions: number;
  questions: VoterQuestionView[];
  notifications: NotificationView[];
}

export interface AdminPersonStatus {
  id: string;
  name: string;
  alias: string | null;
  photoUrl: string | null;
  answeredActions: number;
  requiredActions: number;
  completed: boolean;
  started: boolean;
  pending: boolean;
  lastActivityAt: string | null;
  lastNotifiedAt: string | null;
}

export interface AdminStats {
  total: number;
  completed: number;
  pending: number;
  notStarted: number;
  completionPercent: number;
}

export interface AdminOverview {
  admin: { name: string };
  serverTime: string;
  phase: Phase;
  schedule: ScheduleInfo;
  stats: AdminStats;
  people: AdminPersonStatus[];
}

export interface AdminQuestionResultOption {
  id: string;
  label: string;
  alias: string | null;
  votes: number;
}

export interface AdminQuestionResult {
  id: string;
  number: number;
  type: QuestionType;
  category: QuestionCategory;
  title: string;
  description: string;
  totalVotes: number;
  options: AdminQuestionResultOption[];
}

export interface AdminOpenResultOption {
  optionId: string;
  text: string;
  finalVotes: number;
}

export interface AdminOpenQuestionResult {
  id: string;
  number: number;
  category: QuestionCategory;
  title: string;
  description: string;
  totalSubmissions: number;
  options: AdminOpenResultOption[];
}

export interface AdminMessageResult {
  personId: string;
  personName: string;
  alias: string | null;
  submittedAt: string;
  message: string;
}

export interface AdminResultsResponse {
  serverTime: string;
  phase: Phase;
  questions: AdminQuestionResult[];
  openQuestions: AdminOpenQuestionResult[];
  messages: AdminMessageResult[];
}

export interface AdminLinksResponse {
  /** Ruta relativa del link general, por ejemplo /v. El frontend la convierte en URL absoluta. */
  path: string;
}

export interface PublicPersonView {
  id: string;
  name: string;
  photoUrl: string | null;
}

export interface PeopleResponse {
  people: PublicPersonView[];
}

export interface VoterSessionRequest {
  personId: string;
}

export interface VoterSessionResponse {
  token: string;
  person: {
    id: string;
    name: string;
  };
}

export interface AdminLoginResponse {
  token: string;
  expiresAt: string;
  name: string;
}

export interface SendReminderRequest {
  personIds?: string[];
  message?: string;
}

export interface SendReminderResponse {
  sentCount: number;
  skippedCount: number;
  sentAt: string;
}

export interface MarkNotificationsReadRequest {
  ids?: string[];
}

export interface MarkNotificationsReadResponse {
  markedCount: number;
}

export interface NominationRequest {
  questionId: string;
  text: string;
}

export interface VoteRequest {
  questionId: string;
  optionId: string;
}

export interface AliasRequest {
  alias: string | null;
}

export interface PhotoUploadRequest {
  contentType: PhotoContentType;
}

export interface PhotoUploadResponse {
  uploadUrl: string;
  fields: Record<string, string>;
  key: string;
  expiresInSeconds: number;
}

export interface PhotoConfirmRequest {
  key: string;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
  };
}

export interface OkResponse {
  ok: true;
}
