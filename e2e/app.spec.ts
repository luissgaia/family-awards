import { expect, test, type Page } from '@playwright/test';
import { deriveVoterToken } from '../amplify/functions/api/security';
import { PEOPLE } from '../shared/people';

const LINK_SECRET = 'e2e-link-secret-0123456789abcdefghijklmnopqrstuvwxyz';
const ADMIN_PASSWORD = 'e2e-family-admin-password-123';
const API_URL = 'http://127.0.0.1:8787';

const NOMINATIONS_NOW = '2026-12-15T12:00:00-06:00';
const FINAL_NOW = '2026-12-26T10:00:00-06:00';
const CLOSED_NOW = '2026-12-30T00:01:00-06:00';

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

const DIRECT_QUESTION_IDS = [
  'chismoso',
  'dramatico',
  'carcel',
  'consentido',
  'tragon',
  'impuntual',
  'toxico',
  'oso',
  'zombi',
  'razon',
  'consejero',
];

const PELEA_TEXT = 'Fue entre Daniel y Jorge por el control del control remoto';
const GATADA_TEXT = 'Elena llegó al baile con dos pasteles y un mariachi';
const ACONTECIMIENTO_TEXT = 'La posada en casa de Laura terminó en karaoke';
const MENSAJE_TEXT = 'Gracias por este año, familia. Los quiero mucho.';

function voterPath(personId: string): string {
  return `/v/${deriveVoterToken(personId, LINK_SECRET)}`;
}

async function waitForApp(page: Page): Promise<void> {
  await page.waitForSelector('#splash', { state: 'detached', timeout: 15_000 });
}

async function setServerClock(page: Page, now: string): Promise<void> {
  const response = await page.request.post(`${API_URL}/__dev/clock`, { data: { now } });
  expect(response.ok()).toBeTruthy();
}

function personName(personId: string): string {
  const person = PEOPLE.find((item) => item.id === personId);
  if (!person) throw new Error(`Persona desconocida: ${personId}`);
  return person.name;
}

async function openVoter(page: Page, personId: string): Promise<void> {
  await page.goto('/v', { waitUntil: 'domcontentloaded' });
  await waitForApp(page);
  await expect(page.getByRole('button', { name: `Entrar como ${personName(personId)}` })).toBeVisible();
  await page.getByRole('button', { name: `Entrar como ${personName(personId)}` }).click();
  await expect(page).toHaveURL(new RegExp(`${voterPath(personId)}$`));
  await expect(page.locator('.voter-hero__lead')).toBeVisible();
}

async function startVoting(page: Page): Promise<void> {
  await page
    .locator('.ballot-card')
    .getByRole('button', { name: /Empezar a votar|Continuar mi papeleta|Votar por los finalistas|Ver mis respuestas|Ver las categorías/ })
    .click();
  await expect(page).toHaveURL(/\/v\/[^/]+\/votar$/);
  await expect(page.locator('.question-card, .ballot-empty').first()).toBeVisible();
}

async function waitForQuestionTransition(page: Page): Promise<void> {
  const overlay = page.locator('.question-transition');
  await overlay.waitFor({ state: 'visible', timeout: 1500 }).catch(() => undefined);
  await overlay.waitFor({ state: 'detached', timeout: 5000 }).catch(() => undefined);
}

async function closeToasts(page: Page): Promise<void> {
  const closers = page.locator('.toast__close');
  const count = await closers.count();
  for (let index = count - 1; index >= 0; index -= 1) {
    try {
      await closers.nth(index).click({ timeout: 800 });
    } catch {
      // El aviso pudo haberse cerrado solo.
    }
  }
}

async function clickFilter(page: Page, label: RegExp): Promise<void> {
  await page.locator('.filter-tab').filter({ hasText: label }).click();
}

async function votePerson(page: Page, questionId: string, personName: string): Promise<void> {
  const card = page.locator(`[data-question-id="${questionId}"]`);
  await card.getByText(personName, { exact: true }).click();
  await card.getByRole('button', { name: 'Confirmar voto', exact: true }).click();
  const dialog = page.locator('dialog[open]');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('¿Confirmar tu voto?');
  await dialog.getByRole('button', { name: 'Sí, confirmar voto' }).click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(page.locator('.toast').last()).toContainText('¡Voto registrado!');
  await waitForQuestionTransition(page);
  await closeToasts(page);
}

async function sendSurpriseMessage(page: Page, text: string): Promise<void> {
  const card = page.locator('[data-question-id="mensaje"]');
  await expect(card).toBeVisible({ timeout: 8000 });
  await card.locator('textarea').fill(text);
  await card.getByRole('button', { name: 'Enviar mi mensaje' }).click();
  const dialog = page.locator('dialog[open]');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('¿Enviar tu mensaje?');
  await dialog.getByRole('button', { name: 'Sí, enviar mensaje' }).click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(page.locator('.toast').last()).toContainText('¡Mensaje enviado!');
  await closeToasts(page);
}

async function nominate(page: Page, questionId: string, text: string): Promise<void> {
  const card = page.locator(`[data-question-id="${questionId}"]`);
  await card.locator('textarea').fill(text);
  await card.getByRole('button', { name: 'Enviar postulación' }).click();
  const dialog = page.locator('dialog[open]');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('¿Enviar tu postulación?');
  await dialog.getByRole('button', { name: 'Sí, enviar postulación' }).click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(page.locator('.toast').last()).toContainText('¡Postulación enviada!');
  await waitForQuestionTransition(page);
  await closeToasts(page);
}

async function loginAdmin(page: Page, password = ADMIN_PASSWORD): Promise<void> {
  await page.goto('/admin', { waitUntil: 'domcontentloaded' });
  await waitForApp(page);
  await page.getByLabel('Contraseña de administrador').fill(password);
  await page.getByRole('button', { name: /Entrar al panel/ }).click();
}

test.describe.configure({ mode: 'serial' });

test('landing: splash, marca sin pase, validación de link y pase como pantalla de carga', async ({ page }) => {
  await setServerClock(page, NOMINATIONS_NOW);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  // El splash inicial ahora dura ~4.5 s: sigue presente al terminar la carga del documento.
  await expect(page.locator('#splash')).toBeAttached();
  await waitForApp(page);
  await expect(page.getByRole('heading', { name: /Family Awards 2026/i })).toBeVisible();
  // El pase familiar ya no está en la landing principal.
  await expect(page.locator('.ticket')).toHaveCount(0);
  await expect(page.locator('.landing-steps')).toHaveCount(0);
  await expect(page.locator('.landing-sub')).toContainText(
    'vuelve del 24 al 29 de diciembre para la votación final',
  );

  const nameSearch = page.getByLabel('Busca tu nombre');
  await nameSearch.fill('no existe');
  await expect(page.locator('.name-picker__empty')).toContainText('No encontramos a nadie');
  await nameSearch.fill('isa');
  await expect(page.locator('.name-picker__option')).toHaveCount(1);
  await page.getByRole('button', { name: 'Entrar como Isabel' }).click();
  await expect(page).toHaveURL(new RegExp(`${voterPath('isabel')}$`));

  // Al entrar con el link general y elegir nombre, el pase aparece como pantalla de carga.
  const loadingTicket = page.locator('.voter-loading .ticket');
  await expect(loadingTicket).toBeVisible();
  await expect(loadingTicket.locator('.ticket__header')).toContainText('Pase');
  await expect(loadingTicket.locator('.ticket__title')).toContainText('Quince premios.');
  await expect(loadingTicket.locator('.ticket__facts')).toContainText('15');
  await expect(loadingTicket.locator('.ticket__facts')).toContainText('10');
  await expect(loadingTicket.locator('.ticket__foot')).toContainText('23 dic · 24–29 dic');
  await expect(page.locator('.voter-loading__status')).toContainText('Preparando tu papeleta');

  await expect(page.locator('.voter-hero__lead')).toContainText('Hola, Isabel');
  await expect(page.locator('.voter-hero__lead')).toContainText(
    'Todo cierra el 29 de diciembre a las 11:59 p.m.',
  );
  await expect(page.locator('.rule-card')).toHaveCount(1);
  await expect(page.locator('.rule-card')).toContainText('Fechas clave');
  await expect(page.locator('.voter-loading')).toHaveCount(0);

  // «Empezar a votar» lleva a una página nueva con la papeleta.
  await page.locator('.ballot-card').getByRole('button', { name: /Empezar a votar/ }).click();
  await expect(page).toHaveURL(new RegExp(`${voterPath('isabel')}/votar$`));
  await expect(page.locator('.question-card').first()).toBeVisible();
});

test('el link general permite entrar como Admin desde el nombre y abre el panel', async ({ page }) => {
  await setServerClock(page, NOMINATIONS_NOW);

  // Laura: al elegir su nombre en el link general le aparece el acceso y entra directo, sin contraseña.
  await openVoter(page, 'laura');
  const lauraAdminLink = page.getByRole('link', { name: /Panel de admin/ });
  await expect(lauraAdminLink).toBeVisible();
  await lauraAdminLink.click();
  await expect(page.getByRole('heading', { name: 'Hola, Laura' })).toBeVisible();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.locator('.phase-pill').first()).toContainText('Postulaciones abiertas');
  await expect(page.locator('.admin-intro__meta')).toContainText('Postulaciones abiertas');

  // El recordatorio predeterminado se firma con el nombre del administrador activo.
  await page.locator('.admin-toolbar__actions').getByRole('button', { name: /Enviar recordatorio/ }).click();
  const reminderDialog = page.locator('dialog[open]');
  await expect(reminderDialog).toBeVisible();
  await expect(reminderDialog.locator('#reminder-message')).toHaveValue(/Laura te recuerda/);
  await reminderDialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);

  // Víctor también entra directo desde el link general eligiendo su nombre.
  await page.getByRole('link', { name: /Salir/ }).click();
  await openVoter(page, 'victor');
  await page.getByRole('link', { name: /Panel de admin/ }).click();
  await expect(page.getByRole('heading', { name: 'Hola, Víctor' })).toBeVisible();
  await expect(page).toHaveURL(/\/admin$/);
});

test('flujo completo: votaciones, foto en S3, admin, recordatorios y cambio de fase', async ({ page, context }) => {
  test.setTimeout(260_000);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await setServerClock(page, NOMINATIONS_NOW);

  /* ---------------------------- Fase de postulaciones --------------------------- */
  await openVoter(page, 'cecilia');
  await expect(page.locator('.voter-hero__lead')).toContainText('Hola, Cecilia');
  await expect(page.locator('.phase-pill').first()).toContainText('Postulaciones abiertas');
  await expect(page.getByRole('link', { name: /Panel de admin/ })).toHaveCount(0);
  await startVoting(page);
  // «Por votar» muestra una pregunta a la vez, sin encabezados de categoría ni labels de estado.
  await expect(page.locator('.question-card')).toHaveCount(1);
  await expect(page.locator('.category-header')).toHaveCount(0);
  await expect(page.locator('.question-card').first().locator('.person-option')).toHaveCount(10);
  await expect(page.locator('.filter-tab').filter({ hasText: /Por votar/ })).toContainText('15');
  await expect(page.locator('.question-card .status-badge')).toHaveCount(0);
  await expect(page.locator('.question-card__flow')).toHaveCount(1);
  await expect(page.locator('.filter-tab').filter({ hasText: /Todas/ })).toHaveCount(0);
  await expect(page.locator('.filter-tab').filter({ hasText: /Actualizar/ })).toHaveCount(1);
  const reveals = await page
    .locator('.question-card')
    .evaluateAll((cards) => cards.map((card) => card.getAttribute('data-reveal')));
  expect(reveals.every((value) => typeof value === 'string' && value.length > 0)).toBeTruthy();

  // Foto de perfil: subida directa al almacenamiento y confirmación.
  await page.getByRole('button', { name: /Cambiar foto de perfil de Cecilia/ }).click();
  const photoDialog = page.locator('dialog[open]');
  await expect(photoDialog).toBeVisible();
  await expect(photoDialog).toContainText('Aún no tienes foto');
  await photoDialog.locator('input[type=file]').setInputFiles({
    name: 'cecilia.png',
    mimeType: 'image/png',
    buffer: PNG_1X1,
  });
  await expect(photoDialog).toContainText('Nueva foto seleccionada');
  await expect(photoDialog.getByAltText('Vista previa de la foto seleccionada')).toBeVisible();
  await photoDialog.getByRole('button', { name: 'Subir foto' }).click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(page.locator('.toast').last()).toContainText('¡Foto de perfil actualizada!');
  await closeToasts(page);
  const headerPhoto = page.locator('.user-chip img.avatar--photo');
  await expect(headerPhoto).toBeVisible();
  const photoSrc = await headerPhoto.getAttribute('src');
  expect(photoSrc).toMatch(/^data:image\/jpeg;base64,/);

  // Un voto por persona con confirmación bloqueada.
  await votePerson(page, 'chismoso', 'Elena');
  await expect(page.locator('.filter-tab').filter({ hasText: /Por votar/ })).toContainText('14');

  await clickFilter(page, /Mis respuestas/);
  const votedCard = page.locator('[data-question-id="chismoso"]');
  await expect(votedCard).toHaveAttribute('data-state', 'done');
  await expect(votedCard).toContainText('Elena');
  await expect(votedCard).toContainText('No se puede editar');
  await expect(votedCard.locator('input[type=radio]')).toHaveCount(0);
  await expect(votedCard.getByRole('button')).toHaveCount(0);

  // Persistencia tras recargar y foto guardada.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForApp(page);
  await expect(page.locator('.user-chip img.avatar--photo')).toBeVisible();
  await clickFilter(page, /Mis respuestas/);
  await expect(page.locator('[data-question-id="chismoso"]')).toContainText('Elena');
  await clickFilter(page, /Por votar/);

  // Resto de votos por persona, luego las tres postulaciones abiertas y el mensaje sorpresa.
  for (const questionId of DIRECT_QUESTION_IDS.slice(1)) {
    await votePerson(page, questionId, 'Daniel');
  }
  await nominate(page, 'pelea', PELEA_TEXT);
  await nominate(page, 'gatada', GATADA_TEXT);
  await nominate(page, 'acontecimiento', ACONTECIMIENTO_TEXT);
  await sendSurpriseMessage(page, MENSAJE_TEXT);

  await expect(page.locator('.filter-tab').filter({ hasText: /Por votar/ })).toContainText('0');
  await expect(page.locator('.ballot-empty--celebrate')).toContainText('¡Papeleta completa por ahora!');

  /* ------------------------------ Privacidad entre votantes ------------------------------ */
  const danielPage = await context.newPage();
  await openVoter(danielPage, 'daniel');
  await startVoting(danielPage);
  await expect(danielPage.locator('body')).not.toContainText(GATADA_TEXT);
  await expect(danielPage.locator('body')).not.toContainText(ACONTECIMIENTO_TEXT);
  await expect(danielPage.locator('body')).not.toContainText(PELEA_TEXT);
  await expect(danielPage.locator('[data-question-id="chismoso"] input[type=radio]')).toHaveCount(10);

  /* ------------------------------------- Admin ------------------------------------- */
  await loginAdmin(page, 'contraseña-incorrecta');
  await expect(page.getByRole('alert')).toContainText('La contraseña no es correcta.');
  await page.getByLabel('Contraseña de administrador').fill(ADMIN_PASSWORD);
  await page.getByRole('button', { name: /Entrar al panel/ }).click();
  await expect(page.getByRole('heading', { name: 'Hola, Admin' })).toBeVisible();

  await expect(page.locator('.stat-card--green .stat-card__value')).toContainText(/1\s*\/\s*10/);
  await expect(page.locator('.stat-card--gold .stat-card__value')).toHaveText('9');
  const ceciliaRow = page.locator('tr[data-person-id="cecilia"]');
  await expect(ceciliaRow).toContainText('Al corriente');
  await expect(ceciliaRow).toContainText('15/15');
  await expect(ceciliaRow.locator('img.avatar--photo')).toBeVisible();
  await ceciliaRow.getByRole('button', { name: 'Ver foto de perfil de Cecilia en grande' }).click();
  const photoModal = page.locator('dialog.admin-photo-modal[open]');
  await expect(photoModal).toBeVisible();
  await expect(photoModal.locator('.admin-photo-modal__img')).toBeVisible();
  await photoModal.getByRole('button', { name: 'Cerrar' }).click();
  await expect(page.locator('dialog.admin-photo-modal[open]')).toHaveCount(0);
  const danielRow = page.locator('tr[data-person-id="daniel"]');
  await expect(danielRow).toContainText('Sin empezar');
  await expect(danielRow).toContainText('0/15');
  await expect(page.locator('.people-table')).not.toContainText(GATADA_TEXT);
  await expect(page.locator('.people-table')).not.toContainText(ACONTECIMIENTO_TEXT);

  // Recordatorio masivo solo para pendientes (9; Cecilia ya terminó).
  await page.locator('.admin-toolbar__actions').getByRole('button', { name: /Enviar recordatorio/ }).click();
  const reminderDialog = page.locator('dialog[open]');
  await expect(reminderDialog).toBeVisible();
  await expect(reminderDialog.locator('.recipient-chip')).toHaveCount(9);
  await expect(reminderDialog.locator('.recipient-chip').filter({ hasText: 'Cecilia' })).toHaveCount(0);
  const customReminder = '🎄 ¡Hola, familia! Ya casi es Navidad, no olviden votar.';
  await reminderDialog.locator('#reminder-message').fill(customReminder);
  await reminderDialog.getByRole('button', { name: /Enviar a 9 pendientes/ }).click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(page.locator('.toast').last()).toContainText('Recordatorio enviado a 9 personas.');
  await closeToasts(page);
  await expect(danielRow.locator('[data-label="Último recordatorio"]')).not.toHaveText('—');

  // Daniel ve el aviso en su papeleta y lo marca como leído.
  await danielPage.reload({ waitUntil: 'domcontentloaded' });
  await waitForApp(danielPage);
  await expect(danielPage.locator('.reminder-banner')).toContainText(customReminder);
  await expect(danielPage.locator('.reminder-banner')).toContainText('Aviso de Admin');
  await expect(danielPage.locator('.notif__badge')).toHaveText('1');
  await danielPage.locator('.reminder-banner').getByRole('button', { name: 'Entendido' }).click();
  await expect(danielPage.locator('.reminder-banner')).toHaveCount(0);
  await expect(danielPage.locator('.notif__badge')).toHaveCount(0);
  await danielPage.reload({ waitUntil: 'domcontentloaded' });
  await waitForApp(danielPage);
  await expect(danielPage.locator('.reminder-banner')).toHaveCount(0);
  await danielPage.close();

  // Link general: un solo link para toda la familia, sin tokens por persona.
  await page.getByRole('button', { name: /Link general/ }).click();
  await expect(page.locator('.link-general-card')).toHaveCount(1);
  await expect(page.locator('.link-general-card')).toContainText('/v');
  await expect(page.locator('.link-general-card')).not.toContainText('/v/');
  await page.locator('.link-general-card').getByRole('button', { name: /Copiar link/ }).click();
  await expect(page.locator('.toast').last()).toContainText('Link general copiado.');
  const clipboardText = await page.evaluate(() => navigator.clipboard.readText());
  expect(clipboardText).toMatch(/\/v$/);
  await closeToasts(page);

  /* ----------------------------------- Fase final ----------------------------------- */
  await setServerClock(page, FINAL_NOW);
  const elenaPage = await context.newPage();
  await openVoter(elenaPage, 'elena');
  await expect(elenaPage.locator('.phase-pill').first()).toContainText('Votación final abierta');

  // Las postulaciones se votan en su propia pantalla, separadas de la papeleta principal.
  const postulationsButton = elenaPage.locator('.ballot-card__postulations-btn');
  await expect(elenaPage.locator('.ballot-card__row--postulations')).toContainText('Postulaciones');
  await expect(postulationsButton).toContainText('Votar');
  await postulationsButton.click();
  await expect(elenaPage).toHaveURL(new RegExp(`${voterPath('elena')}/postulaciones$`));
  await expect(elenaPage.getByRole('heading', { name: 'Votar por postulaciones' })).toBeVisible();
  await expect(elenaPage.locator('.vote-flow .question-card')).toHaveCount(1);
  await expect(elenaPage.locator('.vote-flow__remaining')).toContainText('3 por votar');
  await expect(elenaPage.locator('.postulations-list .finalist-option__own')).toHaveCount(0);

  // La papeleta principal ya no muestra preguntas abiertas: solo queda el mensaje sorpresa.
  await elenaPage.goto(`${voterPath('elena')}/votar`, { waitUntil: 'domcontentloaded' });
  await waitForApp(elenaPage);
  await expect(elenaPage.locator('.question-card textarea')).toHaveCount(1);
  await expect(elenaPage.locator('.question-card')).toHaveCount(1);

  // Cecilia ve la marca «Tu postulación» dentro de sus propias opciones a votar.
  const ceciliaPage = await context.newPage();
  await ceciliaPage.goto(`${voterPath('cecilia')}/postulaciones`, { waitUntil: 'domcontentloaded' });
  await waitForApp(ceciliaPage);
  await expect(ceciliaPage.locator('.finalist-option__own')).toHaveCount(1);
  await expect(ceciliaPage.locator('.finalist-option__own').first()).toHaveText('Tu postulación');
  await clickFilter(ceciliaPage, /Mis respuestas/);
  await expect(ceciliaPage.locator('.postulations-list .question-card')).toHaveCount(3);
  await expect(ceciliaPage.locator('.postulations-list .nomination-quote')).toHaveCount(3);
  await expect(ceciliaPage.locator('.postulations-list .answer-locked--quote')).toHaveCount(0);
  await ceciliaPage.close();

  // La sesión de admin expiró (pasaron días simulados): pide login de nuevo.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForApp(page);
  await expect(page.locator('.login-card')).toBeVisible();
  await page.getByLabel('Contraseña de administrador').fill(ADMIN_PASSWORD);
  await page.getByRole('button', { name: /Entrar al panel/ }).click();
  await expect(page.getByRole('heading', { name: 'Hola, Admin' })).toBeVisible();
  await expect(page.locator('.phase-pill').first()).toContainText('Votación final abierta');
  await expect(page.locator('tr[data-person-id="cecilia"]')).toContainText('Pendiente');
  await expect(page.locator('tr[data-person-id="cecilia"]')).toContainText('1/4');
  await expect(page.locator('tr[data-person-id="elena"]')).toContainText('0/4');

  /* ----------------------------------- Cierre ----------------------------------- */
  await setServerClock(page, CLOSED_NOW);
  await elenaPage.reload({ waitUntil: 'domcontentloaded' });
  await waitForApp(elenaPage);
  await expect(elenaPage.locator('.section-lead')).toContainText('Las votaciones terminaron');
  await expect(elenaPage.locator('.ballot-empty--celebrate')).toContainText('Las votaciones cerraron');

  // Admin: sesión expirada y panel en cierre sin recordatorios activos.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await waitForApp(page);
  await expect(page.locator('.login-card')).toBeVisible();
  await page.getByLabel('Contraseña de administrador').fill(ADMIN_PASSWORD);
  await page.getByRole('button', { name: /Entrar al panel/ }).click();
  await expect(page.getByRole('heading', { name: 'Hola, Admin' })).toBeVisible();
  await expect(page.locator('.phase-pill').first()).toContainText('Votaciones cerradas');
  await expect(
    page.locator('.admin-toolbar__actions').getByRole('button', { name: /Enviar recordatorio/ }),
  ).toBeDisabled();
  await expect(page.locator('a[aria-label^="Recordar por WhatsApp"]')).toHaveCount(0);
  await page.getByRole('button', { name: /Link general/ }).click();
  await expect(page.locator('.link-general-card')).toHaveCount(1);
  await expect(page.locator('.link-general-card').getByText('WhatsApp')).toHaveCount(0);
  await elenaPage.close();
});

test('link inválido y ruta inexistente muestran pantallas claras', async ({ page }) => {
  await page.goto(`/v/${'x'.repeat(43)}`, { waitUntil: 'domcontentloaded' });
  await waitForApp(page);
  await expect(page.getByRole('heading', { name: 'Este acceso no es válido' })).toBeVisible();
  await page.getByRole('link', { name: /Volver al inicio/ }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.goto('/ruta-que-no-existe', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Esta página se perdió en la nieve' })).toBeVisible();
});
