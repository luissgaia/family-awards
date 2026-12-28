import { APP_NAME } from '../shared/brand';
import { getPhase } from '../shared/schedule';
import { getDevConfig } from './dev-config';

const config = getDevConfig();
const now = config.initialNow ? new Date(config.initialNow) : new Date();
const baseUrl = config.webUrl.replace(/\/+$/, '');

console.log(`\n${APP_NAME} · link general (entorno local)`);
console.log(`Fase: ${getPhase(now)} · ${now.toISOString()}`);
console.log(`Panel de admin: ${baseUrl}/admin  (contraseña por defecto: ${config.adminPassword})`);
console.log(`Link general (elige tu nombre): ${baseUrl}/v\n`);
