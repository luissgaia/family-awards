# Family Awards 2026

Aplicación web de votaciones familiares: **15 preguntas**, **10 personas**, un **link general** donde cada persona elige su nombre, respuestas bloqueadas (no se editan después de confirmar), fotos de perfil en Amazon S3 y un panel de administración.

> **Repositorio sin secretos:** este proyecto no incluye credenciales de AWS, contraseñas reales, tokens ni archivos de despliegue generados. Las instrucciones de AWS usan marcadores como `<ACCOUNT_ID>` y `<TU_API_URL>`; los valores reales se crean directamente en tu cuenta de AWS.

---

## Objetivo y finalidad

**Family Awards 2026** es una aplicación web de votaciones pensada para organizar una premiación de fin de año entre familia, amigos o un grupo cercano. Su objetivo es centralizar la participación de las **10 personas** en un solo lugar: cada integrante entra con un link general, elige su nombre y contesta una papeleta de **15 preguntas** sin necesidad de crear una cuenta.

La finalidad de la aplicación es acompañar todo el proceso de la premiación:

- **Reconocer a las personas del grupo** con categorías divertidas de personalidad, hábitos, ocurrencias y convivencia.
- **Recopilar anécdotas y momentos del año** mediante preguntas abiertas de postulación que después se votan de forma anónima.
- **Cerrar con un mensaje especial** escrito por cada persona para recordar el año.
- **Dar autonomía al administrador** para consultar el avance de participación, compartir el link general, enviar recordatorios y revisar resultados sin exponer las respuestas privadas de los demás.
- **Presentar los resultados** con una experiencia visual tipo premiación, incluyendo nominados, ganadores, mensajes finales y una lámina de cierre.

### Capturas de los módulos

Todas las capturas fueron generadas con los componentes reales de la aplicación y datos de ejemplo (`npm run dev:seed`) en sus diferentes fases.

#### Entrada y experiencia del votante

| | |
|---|---|
| **Pantalla de carga (splash)**<br>![Pantalla de carga inicial de Family Awards 2026](screenshots/01-pantalla-carga-splash.png) | **Landing y selector de nombre**<br>![Landing con selector de nombre](screenshots/02-landing.png) |
| **Pantalla de carga tipo pase**<br>![Pantalla de carga tipo pase al entrar como votante](screenshots/03-pantalla-carga-pase.png) | **Inicio de la papeleta del votante**<br>![Papeleta de inicio del votante](screenshots/04-papeleta-inicio.png) |
| **Foto de perfil**<br>![Modal para subir la foto de perfil](screenshots/05-foto-de-perfil.png) | **Pregunta de opción múltiple**<br>![Pregunta de voto por persona](screenshots/06-pregunta-opcion-multiple.png) |
| **Confirmación de voto**<br>![Modal de confirmación de voto](screenshots/07-confirmar-voto-multiple.png) | **Mis respuestas bloqueadas**<br>![Respuestas registradas que ya no se pueden editar](screenshots/08-mis-respuestas.png) |
| **Postulación en pregunta abierta**<br>![Formulario de postulación en pregunta abierta](screenshots/09-postulacion-pregunta-abierta.png) | **Confirmación de postulación**<br>![Modal de confirmación de postulación](screenshots/10-confirmar-postulacion.png) |
| **Pregunta sorpresa: carta**<br>![Carta cayendo del cielo para la pregunta sorpresa](screenshots/11-pregunta-sorpresa-carta.png) | **Pregunta sorpresa: mensaje**<br>![Formulario del mensaje para el año](screenshots/12-pregunta-sorpresa-formulario.png) |

#### Fase final del votante

| | |
|---|---|
| **Papeleta en fase final**<br>![Papeleta del votante durante la votación final](screenshots/17-papeleta-fase-final.png) | **Votar por postulación**<br>![Opciones finalistas de una pregunta abierta, incluida la postulación propia](screenshots/18-votar-por-postulacion.png) |
| **Confirmación de voto final**<br>![Modal de confirmación de voto final](screenshots/19-confirmar-voto-final.png) | |

#### Administración

| | |
|---|---|
| **Login de administrador**<br>![Pantalla de acceso al panel de administración](screenshots/13-admin-login.png) | **Panel de avance**<br>![Panel de administración con el avance de participación](screenshots/14-admin-panel-avance.png) |
| **Link general**<br>![Panel con el link general para compartir](screenshots/15-admin-link-general.png) | **Enviar recordatorio**<br>![Modal para enviar recordatorios a pendientes](screenshots/16-admin-recordatorio.png) |
| **Resultados: preguntas de opción**<br>![Resultados de las preguntas de voto por persona](screenshots/20-admin-resultados-opcion.png) | **Resultados: preguntas abiertas**<br>![Resultados de las postulaciones y votos finales](screenshots/21-admin-resultados-abiertas.png) |
| **Resultados: mensajes finales**<br>![Resultados de los mensajes finales](screenshots/22-admin-resultados-mensajes.png) | **Configuración de la presentación**<br>![Configuración de imágenes de preguntas, nominados y cierre](screenshots/23-admin-presentacion-config.png) |

#### Presentación de resultados

| | |
|---|---|
| **Portada**<br>![Portada de la presentación de Family Awards 2026](screenshots/24-presentacion-portada.png) | **Nominados de una categoría**<br>![Lámina de nominados de una categoría](screenshots/25-presentacion-nominados.png) |
| **Ganador de una categoría**<br>![Lámina del ganador de una categoría](screenshots/26-presentacion-ganador.png) | **Nominados de postulaciones**<br>![Lámina de postulaciones finalistas](screenshots/27-presentacion-postulaciones-nominados.png) |
| **Ganador de postulaciones**<br>![Lámina de la postulación ganadora](screenshots/28-presentacion-postulaciones-ganador.png) | **Mensajes finales**<br>![Lámina de las cartas con los mensajes finales](screenshots/29-presentacion-mensajes.png) |
| **Lámina final**<br>![Lámina de cierre de la presentación](screenshots/30-presentacion-final.png) | |

---

## Lo que hace

- **Link general con selector de nombre:** todas las personas entran por `/v` (o eligen su nombre en la landing). La lista se puede buscar por nombre y al elegir a alguien se obtiene su sesión de votante. No hay registro ni contraseña para votar; el token de votante se deriva con HMAC-SHA256 y `LINK_SECRET` (no se guarda en la base de datos).
- **10 personas (datos de ejemplo):** Cecilia, Daniel, Elena, Isabel, Jorge, Laura, Mariana, Sofía, Tomás y Víctor. Se pueden cambiar en `shared/people.ts`.
- **15 preguntas:**
  - **11 de voto directo por persona**, con las 10 personas en orden alfabético como opciones.
  - **3 abiertas de dos fases:** *La pelea mayor del año*, *La gatada del año* y *El acontecimiento del año*. Hasta el **23 de diciembre** se envía una postulación de texto libre por pregunta; del **24 al 29 de diciembre** las postulaciones recibidas se convierten en opciones anónimas para votar una sola vez.
  - **1 sorpresa al final:** *Pregunta sorpresa: un mensaje para el año*, un mensaje libre de una sola vez (máx. 500 caracteres) disponible hasta el cierre. Al llegar a ella cae una carta del cielo que se transforma en la pantalla de captura.
  - No incluye la pregunta de videojuegos / «Juego del año».
- **Una sola respuesta por pregunta:** las escrituras condicionales en DynamoDB y la clave `USER#<persona> / VOTE#<pregunta>` impiden votos duplicados aunque se abran dos pestañas. Las postulaciones usan `NOM#<pregunta>`.
- **Privacidad:**
  - Cada votante solo recibe sus propias respuestas, textos y notificaciones. Durante la fase final ve las postulaciones como opciones, sin autor.
  - Los administradores reciben **quién ha contestado, su avance, última actividad, último recordatorio y foto de perfil**; el panel de avance nunca devuelve votos ni textos. Los resultados completos solo están disponibles en la sección de resultados/presentación para administradores autenticados.
- **Recordatorios:** el admin puede enviar avisos dentro de la app solo a quienes tienen respuestas pendientes y abrir WhatsApp con el mensaje y el link general ya escritos.
- **Fotos de perfil en S3:** cada persona sube o cambia su foto desde el botón de su avatar (JPG, PNG o WEBP, máximo 5 MB). La subida es directa del navegador a un bucket **S3 privado** mediante un `POST` prefirmado. Al reemplazarla o quitarla se borra el objeto anterior. La app las muestra con URLs firmadas temporales (1 hora).
- **Administradores:**
  - Entran con la contraseña maestra en `/admin` **o** eligiendo su nombre en el link general y usando el botón «Panel de admin».
  - Las personas con rol admin son **Laura** y **Víctor** (`ADMIN_PERSON_IDS` en `shared/people.ts`).
  - Los recordatorios y mensajes de WhatsApp se firman con el nombre de quien esté administrando. La sesión de admin dura 12 horas.
- **Fechas (hora de México, `America/Mexico_City`, UTC-6):**
  - Postulaciones y votos directos: hasta el **23 de diciembre de 2026, 11:59 p.m.** (los votos directos siguen abiertos hasta el cierre final).
  - Votación final de preguntas abiertas: del **24 de diciembre, 12:00 a.m.** al **29 de diciembre, 11:59 p.m.**
  - Cierre total: **29 de diciembre de 2026, 11:59:59 p.m.**
  - Las fechas se configuran en `shared/schedule.ts`.
- **Diseño:** tema navideño con toques caricaturescos/de juego, tipografías Fraunces + Plus Jakarta Sans, nieve y esferas decorativas en CSS/SVG, responsive, accesible por teclado y con `prefers-reduced-motion`. Incluye splash inicial, pantalla de carga tipo «Pase», transiciones entre preguntas y presentación de resultados.

---

## Preguntas actuales (`shared/questions.ts`)

| # | Pregunta | Categoría | Tipo | Opciones |
|---|----------|-----------|------|----------|
| 1 | El/la más chismoso(a) | Personalidad | Voto directo | 10 personas |
| 2 | El/la más dramático(a) | Personalidad | Voto directo | 10 personas |
| 3 | El/la más probable de terminar en la cárcel por accidente | Ocurrencias | Voto directo | 10 personas |
| 4 | El/la más consentido(a) | Personalidad | Voto directo | 10 personas |
| 5 | El/la más tragón(a) | Hábitos | Voto directo | 10 personas |
| 6 | El/la más impuntual | Hábitos | Voto directo | 10 personas |
| 7 | El/la más tóxico(a) | Personalidad | Voto directo | 10 personas |
| 8 | El/la que más oso hace | Ocurrencias | Voto directo | 10 personas |
| 9 | El/la que abandonaría primero a los demás durante un apocalipsis zombi | Ocurrencias | Voto directo | 10 personas |
| 10 | El/la que siempre quiere tener la razón | Convivencia | Voto directo | 10 personas |
| 11 | El/la más buen(a) consejero(a) | Convivencia | Voto directo | 10 personas |
| 12 | La pelea mayor del año | Especiales | Abierta (postulación → voto final) | Texto libre (máx. 280) |
| 13 | La gatada del año | Especiales | Abierta (postulación → voto final) | Texto libre (máx. 280) |
| 14 | El acontecimiento del año | Especiales | Abierta (postulación → voto final) | Texto libre (máx. 280) |
| 15 | Pregunta sorpresa: un mensaje para el año | Sorpresa | Mensaje libre | Texto libre (máx. 500) |

**Personas (10):** Cecilia, Daniel, Elena, Isabel, Jorge, Laura, Mariana, Sofía, Tomás y Víctor.  
**Administradores por nombre:** Laura y Víctor.

Para cambiar una pregunta, el orden, una opción o el tipo, edita `shared/questions.ts`. Para cambiar personas o administradores, edita `shared/people.ts`. El código conserva soporte genérico para preguntas de tipo `choice` con opciones fijas, pero la app actual no usa ninguna.

---

## Arquitectura

```text
Navegador (React 19 + Vite + TypeScript)
   │  Frontend estático en AWS Amplify Hosting (spa_fallback en amplify.jsonc)
   │  La URL de la API se inyecta en el build como VITE_API_URL
   ├── API Gateway HTTP API → Lambda Node 22 (una sola Lambda para todo)
   │        ├── DynamoDB (tabla única, pago por solicitud)
   │        └── S3 privado (fotos de perfil: prefirmado POST / GET / DELETE)
   └── POST directo a S3 con URL prefirmada (subida de foto)
```

- **Frontend:** React 19 + Vite + TypeScript + React Router. Configuración de hosting en `amplify.jsonc` (y build alternativo en `amplify.yml`).
- **Backend:** AWS Amplify Gen 2 standalone (`amplify/backend.ts` + `amplify/functions/api/resource.ts`). La tabla DynamoDB, el bucket S3, la Lambda y el HTTP API viven en el mismo nested stack para evitar dependencias circulares.
- **Secretos del backend:** SSM Parameter Store (`SecureString`). La Lambda los obtiene en tiempo de despliegue mediante el recurso de Amplify; nunca están en el repositorio.
- **Tabla DynamoDB `FamilyAwardsTable`** (pk/sk, PITR activado):
  - `USER#<personId>` / `NOM#<questionId>` → postulación (texto, opción determinista, fecha).
  - `USER#<personId>` / `VOTE#<questionId>` → voto directo (`person`/`choice`) o final (`final`), con etiqueta y fecha.
  - `NOTIF#<personId>` / `<createdAt>#<uuid>` → notificación (`createdBy`, `readAt`).
  - `PROFILE#<personId>` / `META` → clave S3 de la foto de perfil vigente.
- **Bucket S3 `FamilyProfilePhotosBucket`:** acceso público bloqueado, cifrado SSE-S3, SSL obligatorio, CORS solo para `POST` (subida prefirmada), retención por defecto. La Lambda tiene permisos de `PutObject/GetObject/DeleteObject` limitados a `profile-photos/*`.
- **API (Lambda `family-awards-api`, Node 22, 256 MB, 15 s):**

| Método y ruta | Acceso | Descripción |
|---|---|---|
| `GET /health` | público | Salud del servicio. |
| `GET /people` | público | Listado de personas con foto de perfil firmada. |
| `POST /voter/session` | público | Recibe un `personId` elegido en el link general y devuelve su token de votante. |
| `GET /me` | `X-Voter-Token` | Papeleta, respuestas propias, foto propia, avisos, fase y fechas. |
| `POST /me/alias` | votante | Guarda o borra el alias de perfil. |
| `POST /me/photo/upload-url` | votante | URL y campos para subir la foto directamente a S3. |
| `POST /me/photo/confirm` | votante | Confirma la clave subida (valida dueño, tipo y tamaño) y borra la foto anterior. |
| `POST /me/photo/remove` | votante | Quita la foto actual. |
| `POST /nominations` | votante | Envía una postulación o el mensaje sorpresa (una sola vez). |
| `POST /votes` | votante | Voto directo por persona u opción fija, o voto final (solo fase final). |
| `POST /notifications/read` | votante | Marca avisos propios como leídos. |
| `POST /admin/login` | público | Contraseña maestra (sesión admin) **o** `X-Voter-Token` de una persona admin. |
| `GET /admin/overview` | sesión admin | Participación: estado, avance, última actividad, último recordatorio y foto. |
| `GET /admin/results` | sesión admin | Resultados completos para el panel de resultados y la presentación. |
| `GET /admin/links` | sesión admin | Ruta del link general (`/v`). |
| `POST /admin/notifications` | sesión admin | Envía aviso en la app solo a pendientes, firmado por el admin activo. |

- **Seguridad:** tokens de votante HMAC de 256 bits comparados en tiempo constante; sesiones de admin firmadas con HMAC (`ma2.<adminId>.<exp>.<nonce>.<firma>`, 12 h); contraseña comparada en tiempo constante con retraso de 350 ms en fallos; CORS sin cookies; `Cache-Control: no-store`; límites de tamaño y validación estricta de cuerpos; nunca se registran tokens, contraseñas, respuestas ni opciones votadas en logs.

---

## Desarrollo local

Requisitos: **Node.js ≥ 20.20** (probado con Node 24) y npm.

```bash
npm install
npm run dev
```

- Web: <http://localhost:5173>
- API local: <http://127.0.0.1:8787> (Vite redirige `/api/*`)
- Admin: <http://localhost:5173/admin> — contraseña local de ejemplo: `family-dev-admin`
- Link general: `npm run dev:links` o <http://localhost:5173/v>.
- En desarrollo la API y las fotos viven en memoria (se reinician con el servidor); no se necesita AWS.
- Datos simulados para el admin: `npm run dev:seed` carga votos, postulaciones, votos finales, mensajes, alias y fotos de ejemplo, y arranca en la fase de postulaciones (15 dic) para recorrer todas las preguntas.
- Simulación de votación final: `npm run dev:sim` arranca en fase final (24–29 dic) con respuestas abiertas, votos disponibles y fotos de perfil sembradas.
- Presentación local: `npm run dev:presentation` arranca con votos simulados y votaciones cerradas (30 dic). En el panel de admin abre «Presentación» para revisar y reemplazar por URL las imágenes de las preguntas y postulaciones, y usa «Ver presentación» para recorrerla.

> La contraseña local `family-dev-admin` y los secretos de `.env.example` son **solo para desarrollo local**. En producción se usan secretos distintos generados por ti y guardados en SSM Parameter Store.

Opcional: crea `.env.local` a partir de `.env.example` para cambiar contraseña/secretos locales, el puerto o simular la fecha:

```bash
# Simular la fase final (24–29 dic) o el cierre (desde 30 dic)
ALLOW_DEV_CLOCK=1 VOTE_NOW=2026-12-26T10:00:00-06:00 npm run dev

# Con ALLOW_DEV_CLOCK=1 también puedes cambiar el reloj en caliente:
curl -X POST http://127.0.0.1:8787/__dev/clock \
  -H 'content-type: application/json' \
  -d '{"now":"2026-12-26T10:00:00-06:00"}'
```

`VOTE_NOW` y `/__dev/clock` solo existen en el servidor local (`scripts/dev-server.ts`); la Lambda de producción usa el reloj real.

### Pruebas y build

```bash
npm run typecheck   # TypeScript estricto (frontend, backend, scripts, pruebas)
npm test            # Pruebas de API/reglas/fotos/resultados en Vitest
npm run test:e2e    # Pruebas E2E en Chromium (levanta API local + Vite)
npm run build       # tsc + build de producción a dist/
```

Las pruebas E2E cubren: splash/landing, selector de nombre con búsqueda, link general `/v`, pase como pantalla de carga, acceso admin por nombre, foto de perfil, votos y postulaciones, mensaje sorpresa, bloqueo sin edición, privacidad entre votantes, panel sin respuestas ajenas, recordatorio solo a pendientes, lectura de avisos, link general en admin, fase final con finalistas, expiración de sesión y cierre.

---

## Despliegue en AWS desde cero (sin secretos en el repositorio)

El despliegue es híbrido: **backend Gen 2 standalone** con `npx ampx deploy` y **frontend** en **AWS Amplify Hosting** (Gen 3 / consola de Amplify) conectado a GitHub. El frontend recibe la URL de la API mediante la variable de entorno `VITE_API_URL` en tiempo de build.

### Recursos que se crean en AWS

| Recurso | Nombre / notas |
|---|---|
| CDK bootstrap | Stack `CDKToolkit` en `us-east-1`, bucket y roles `cdk-hnb659fds-*` |
| SSM Parameter Store | 3 parámetros `SecureString` en `/amplify/familyawards2026/backend-standalone-f0890728e9/` |
| CloudFormation (backend) | Stack `amplify-familyawards2026-backend-standalone-f0890728e9` |
| DynamoDB | Tabla `FamilyAwardsTable` (pk/sk, pago por solicitud, PITR) |
| S3 | Bucket privado `FamilyProfilePhotosBucket` (fotos en `profile-photos/*`) |
| Lambda | `family-awards-api` (Node 22, 256 MB, 15 s) + rol IAM |
| API Gateway | HTTP API `family-awards-api` + etapa `$default` |
| CloudWatch Logs | Grupo de logs de la Lambda |
| Amplify Hosting | App del frontend conectada a tu repositorio de GitHub |

> Los nombres de stack y rutas SSM corresponden al identificador por defecto `family-awards-2026`. Si cambias el identificador en `npx ampx deploy --identifier ...`, el stack y la ruta SSM cambian proporcionalmente; puedes consultar el nombre real del stack en la salida del comando.

### 1. Requisitos y permisos IAM

Necesitas:

- Cuenta de AWS con facturación activa.
- Node.js ≥ 20.20, npm, Git y AWS CLI v2 (`aws`).
- Un **usuario IAM dedicado al despliegue** (no uses la cuenta root). Para una cuenta personal o de pruebas puede usar permisos amplios de despliegue; para producción restringe a los servicios listados.

Servicios que debe poder administrar el usuario IAM: CloudFormation, CDK bootstrap (S3 + IAM + SSM), IAM (crear roles/políticas para Lambda y CDK), Lambda, API Gateway, DynamoDB, S3, SSM Parameter Store, CloudWatch Logs y Amplify Hosting. Ejemplo orientativo de política amplia para un usuario de despliegue personal (revísala y ajústala antes de usarla en producción):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "cloudformation:*",
        "iam:*",
        "lambda:*",
        "apigateway:*",
        "dynamodb:*",
        "s3:*",
        "ssm:*",
        "logs:*",
        "amplify:*",
        "codeconnections:*"
      ],
      "Resource": "*"
    }
  ]
}
```

No guardes las llaves de ese usuario en el repositorio. Crea el acceso en IAM y colócalo solo en tu máquina.

### 2. Configurar credenciales locales aisladas

El proyecto usa su propio archivo de credenciales en `.aws/` (ignorado por Git) para no mezclar perfiles de `~/.aws`:

```bash
mkdir -p .aws
cp .aws/config.example .aws/config
cp .aws/credentials.example .aws/credentials
# Edita .aws/credentials y coloca tus llaves reales (nunca lo subas a Git)
```

Verifica la identidad con el wrapper del proyecto:

```bash
npm ci
npm run aws -- sts get-caller-identity
```

El wrapper `scripts/aws-project.sh` fija `AWS_PROFILE=family-awards`, `AWS_REGION=us-east-1` y usa solo `.aws/`. Todos los comandos AWS/ampx deben ejecutarse con `npm run aws -- ...` y `npm run ampx -- ...`.

### 3. Bootstrap de CDK (una sola vez por cuenta/región)

Sustituye `<ACCOUNT_ID>` por el ID de tu cuenta (lo muestra el comando anterior):

```bash
npx cdk bootstrap aws://<ACCOUNT_ID>/us-east-1
```

### 4. Crear los secretos en SSM Parameter Store

Crea los tres parámetros `SecureString` **antes** de desplegar el backend, porque la Lambda los referencia durante el despliegue. Usa rutas basadas en el identificador `family-awards-2026`:

```text
/amplify/familyawards2026/backend-standalone-f0890728e9/ADMIN_PASSWORD
/amplify/familyawards2026/backend-standalone-f0890728e9/LINK_SECRET
/amplify/familyawards2026/backend-standalone-f0890728e9/SESSION_SECRET
```

- `ADMIN_PASSWORD`: contraseña maestra de administración (mínimo 8 caracteres). Elígela distinta a la de desarrollo y no la guardes en el repo.
- `LINK_SECRET`: mínimo 32 caracteres. **No lo cambies después de compartir el link**, porque los tokens de votante se derivan de él.
- `SESSION_SECRET`: mínimo 32 caracteres. Cambiarlo solo cierra las sesiones de admin.

Ejemplo sin escribir secretos en el historial ni en archivos:

```bash
# Contraseña maestra: se pide de forma interactiva y no queda en el shell
read -rsp 'ADMIN_PASSWORD: ' VALOR; echo
npm run aws -- ssm put-parameter --region us-east-1 --overwrite --type SecureString \
  --name /amplify/familyawards2026/backend-standalone-f0890728e9/ADMIN_PASSWORD --value "$VALOR"
unset VALOR

# Secretos aleatorios de 64 caracteres hex
npm run aws -- ssm put-parameter --region us-east-1 --overwrite --type SecureString \
  --name /amplify/familyawards2026/backend-standalone-f0890728e9/LINK_SECRET \
  --value "$(openssl rand -hex 32)"
npm run aws -- ssm put-parameter --region us-east-1 --overwrite --type SecureString \
  --name /amplify/familyawards2026/backend-standalone-f0890728e9/SESSION_SECRET \
  --value "$(openssl rand -hex 32)"
```

Opcional: puedes crear los mismos parámetros en la consola de AWS (Systems Manager → Parameter Store) con los mismos nombres. Amplify obtiene los valores durante el despliegue; si cambias un secreto en SSM, vuelve a ejecutar el deploy del backend para propagarlo a la Lambda.

### 5. Desplegar el backend (Amplify Gen 2 standalone)

```bash
npm run ampx -- deploy --identifier family-awards-2026 --yes \
  --outputs-format json --outputs-out-dir .
```

Al terminar se actualiza `amplify_outputs.json` (ignorado por Git). La URL de la API queda en `custom.apiUrl`:

```bash
node -p "require('./amplify_outputs.json').custom.apiUrl"
# o desde las salidas del stack:
npm run aws -- cloudformation describe-stacks --region us-east-1 \
  --stack-name amplify-familyawards2026-backend-standalone-f0890728e9 \
  --query 'Stacks[0].Outputs[?OutputKey==`customOutputs`].OutputValue' --output text
```

Prueba la API:

```bash
curl -s "<TU_API_URL>/health"
# {"ok":true,"service":"family-awards-api",...}
```

### 6. Crear el frontend en AWS Amplify Hosting

1. Sube este repositorio a GitHub (asegúrate de que `.aws/credentials`, `.aws/config`, `.env*` y `amplify_outputs.json` no se hayan commiteado; `.gitignore` ya los excluye).
2. En la consola de AWS Amplify, crea una app de hosting conectada a tu repositorio y rama `main`.
3. Usa la configuración del repositorio: `amplify.jsonc` define `npm ci`, `npm run build`, `dist` y `spa_fallback: "/index.html"`. Si usas Amplify Hosting clásico, `amplify.yml` contiene un build alternativo; configura la reescritura SPA `/<*>` → `/index.html` (200) si la consola no la toma de `amplify.jsonc`.
4. En Variables de entorno de la app (entornos `production` y `preview`), agrega:
   - `VITE_API_URL` = `<TU_API_URL>` (la URL del paso 5, sin `/` final)
   - `NODE_VERSION` = `22`
5. Guarda y dispara el primer build (o haz push a `main`). Cada push a `main` reconstruye y publica el frontend.

Nota: `amplify.jsonc` tiene `"name": "family-awards"` como nombre de configuración del proyecto; en la consola puedes nombrar la app como quieras.

### 7. Verificación rápida

Sustituye `<TU_DOMINIO_AMPLIFY>` y `<TU_API_URL>` por los valores reales:

```bash
curl -I https://<TU_DOMINIO_AMPLIFY>/admin    # debe responder 200 text/html (SPA fallback)
curl -s <TU_API_URL>/health
```

Abre `https://<TU_DOMINIO_AMPLIFY>/admin`, entra con la contraseña maestra que definiste en SSM y comparte el link general `https://<TU_DOMINIO_AMPLIFY>/v`.

---

## Notas y mantenimiento

- **Cambiar pregunta/opciones/fechas:** `shared/questions.ts`, `shared/people.ts`, `shared/schedule.ts` y `shared/photos.ts`.
- **Cambiar marca o textos:** `shared/brand.ts`, `index.html`, `src/components/Logo.tsx` y los textos de las páginas.
- **Cambiar la contraseña maestra:** actualiza el parámetro SSM `ADMIN_PASSWORD` y vuelve a desplegar el backend para propagar el cambio.
- **Eliminar el stack del backend:** `npm run aws -- cloudformation delete-stack --region us-east-1 --stack-name amplify-familyawards2026-backend-standalone-f0890728e9`. Revisa si quedaron recursos con retención (DynamoDB/S3) y bórralos manualmente si ya no los necesitas. Elimina también los parámetros SSM si no los reutilizarás.
- **Logs:** la Lambda registra método, ruta, estado y duración por solicitud; no registra tokens, contraseñas, textos ni opciones votadas.
- **Costos esperados:** para 10 personas y tráfico bajo, los costos de DynamoDB, Lambda, API Gateway, S3 y Amplify Hosting son de centavos a pocos dólares al mes.

---

## Estructura del proyecto

```text
amplify/
  backend.ts                 DynamoDB + S3 + HTTP API + Lambda + salida apiUrl
  functions/api/
    resource.ts              defineFunction + secretos
    handler.ts               adaptador API Gateway → app
    app.ts                   lógica de negocio y rutas (sin AWS SDK)
    security.ts              tokens de votante y sesiones de admin
    repository.ts            interfaz + claves
    memory-repository.ts     implementación en memoria (dev/pruebas)
    dynamo-repository.ts     implementación DynamoDB
    photo-storage.ts         interfaz + almacenamiento en memoria (dev/pruebas)
    s3-photo-storage.ts      implementación S3 (POST prefirmado, GET firmado)
shared/                      marca, personas, preguntas, fechas, fotos, tipos y textos
src/                         React (landing, papeleta, panel admin, componentes, estilos)
scripts/                     servidor local, links locales, configuración de dev, wrapper AWS
tests/                       pruebas de API y reglas (Vitest)
e2e/                         flujo completo en navegador (Playwright)
public/                      recursos estáticos (fuentes, imágenes de presentación, SVG)
index.html                   splash crítico + meta
amplify.jsonc                configuración de Amplify Hosting (SPA fallback + build)
amplify.yml                  build alternativo de Amplify Hosting clásico
.aws/                        ejemplos y README de credenciales locales (sin secretos reales)
.env.example                 valores de ejemplo SOLO para desarrollo local
```
