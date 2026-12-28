# Credenciales AWS locales del proyecto

Este proyecto usa un archivo de credenciales **local y exclusivo** en `.aws/` (ignorado por Git):

- `.aws/credentials` → perfil `family-awards` con las llaves de tu usuario/rol IAM de despliegue.
- `.aws/config` → región `us-east-1` y salida `json` para el perfil `family-awards`.

Los perfiles de `~/.aws` no se usan. Todos los comandos de AWS/ampx deben ejecutarse con el wrapper del proyecto:

```bash
npm run aws -- sts get-caller-identity
npm run aws -- ssm put-parameter ...
npm run ampx -- deploy --identifier family-awards-2026 --yes --outputs-format json --outputs-out-dir .
```

El wrapper `scripts/aws-project.sh`:

- apunta `AWS_SHARED_CREDENTIALS_FILE` y `AWS_CONFIG_FILE` a `.aws/`;
- fija `AWS_PROFILE=family-awards`, `AWS_REGION=us-east-1` y `AWS_DEFAULT_REGION=us-east-1`;
- elimina de la sesión `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_SESSION_TOKEN` y perfiles previos para evitar mezclar credenciales.

## Configuración inicial (una vez)

1. Copia los ejemplos:

   ```bash
   cp .aws/config.example .aws/config
   cp .aws/credentials.example .aws/credentials
   ```

2. Edita `.aws/credentials` y reemplaza los placeholders por las llaves reales de tu usuario/rol IAM.
3. Verifica la identidad:

   ```bash
   npm run aws -- sts get-caller-identity
   ```

   Debe mostrar la cuenta de AWS que esperas usar. Si no es así, revisa `.aws/credentials`.

No compartas el contenido de `.aws/credentials` en el chat, logs ni commits. Este repositorio no incluye credenciales reales ni archivos de configuración generados.
