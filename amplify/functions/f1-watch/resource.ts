import { defineFunction, secret } from '@aws-amplify/backend';

/** F1 sessies: elke 10 minuten, alleen API-calls tijdens en kort na een sessie */
export const f1Watch = defineFunction({
  name: 'f1-watch',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 120,
  memoryMB: 256,
  schedule: "every 10m",
  environment: {
    APISPORTS_KEY: secret('APISPORTS_KEY'),
  },
});
