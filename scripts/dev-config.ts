import dotenv from 'dotenv';

dotenv.config({ path: '.env.local', quiet: true });
dotenv.config({ quiet: true });

export const DEV_DEFAULTS = {
  adminPassword: 'family-dev-admin',
  linkSecret: 'dev-link-secret-family-awards-2026-local-only',
  sessionSecret: 'dev-session-secret-family-awards-2026-local-only',
  apiPort: 8787,
  webUrl: 'http://localhost:5173',
} as const;

export interface DevConfig {
  adminPassword: string;
  linkSecret: string;
  sessionSecret: string;
  apiPort: number;
  webUrl: string;
  allowDevClock: boolean;
  initialNow: string | undefined;
}

export function getDevConfig(): DevConfig {
  const rawPort = process.env.PORT;
  const parsedPort = rawPort ? Number(rawPort) : DEV_DEFAULTS.apiPort;
  return {
    adminPassword: process.env.ADMIN_PASSWORD || DEV_DEFAULTS.adminPassword,
    linkSecret: process.env.LINK_SECRET || DEV_DEFAULTS.linkSecret,
    sessionSecret: process.env.SESSION_SECRET || DEV_DEFAULTS.sessionSecret,
    apiPort: Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort < 65536 ? parsedPort : DEV_DEFAULTS.apiPort,
    webUrl: process.env.WEB_URL || DEV_DEFAULTS.webUrl,
    allowDevClock: process.env.ALLOW_DEV_CLOCK === '1',
    initialNow: process.env.VOTE_NOW || undefined,
  };
}
