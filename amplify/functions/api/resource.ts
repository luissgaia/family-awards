import { defineFunction, secret } from '@aws-amplify/backend';

export const apiFunction = defineFunction({
  name: 'family-awards-api',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 15,
  memoryMB: 256,
  environment: {
    ADMIN_PASSWORD: secret('ADMIN_PASSWORD'),
    LINK_SECRET: secret('LINK_SECRET'),
    SESSION_SECRET: secret('SESSION_SECRET'),
  },
});
