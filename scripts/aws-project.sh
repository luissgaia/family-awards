#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CREDENTIALS_FILE="$ROOT_DIR/.aws/credentials"
CONFIG_FILE="$ROOT_DIR/.aws/config"

if [[ ! -f "$CREDENTIALS_FILE" ]]; then
  echo "Faltan las credenciales AWS del proyecto: $CREDENTIALS_FILE" >&2
  echo "Copia .aws/credentials.example a .aws/credentials y coloca tus llaves." >&2
  exit 1
fi

if [[ ! -f "$CONFIG_FILE" ]]; then
  echo "Falta la configuración AWS del proyecto: $CONFIG_FILE" >&2
  echo "Copia .aws/config.example a .aws/config." >&2
  exit 1
fi

# Aislar completamente de ~/.aws y de credenciales presentes en la sesión.
unset AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN AWS_SECURITY_TOKEN
unset AWS_DEFAULT_PROFILE AWS_ROLE_ARN AWS_WEB_IDENTITY_TOKEN_FILE AWS_CREDENTIAL_EXPIRATION
unset AWS_SSO_SESSION AWS_PROFILE AWS_DEFAULT_REGION AWS_REGION

export AWS_SHARED_CREDENTIALS_FILE="$CREDENTIALS_FILE"
export AWS_CONFIG_FILE="$CONFIG_FILE"
export AWS_PROFILE="family-awards"
export AWS_REGION="us-east-1"
export AWS_DEFAULT_REGION="us-east-1"
export AWS_SDK_LOAD_CONFIG=1

if [[ $# -eq 0 ]]; then
  echo "Uso: scripts/aws-project.sh <comando> [args...]" >&2
  echo "Ejemplo: scripts/aws-project.sh aws sts get-caller-identity" >&2
  exit 1
fi

exec "$@"
