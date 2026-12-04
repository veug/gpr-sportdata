import { defineFunction, secret } from '@aws-amplify/backend';

/** Voetbal volledig: competities, programma, stand, topscorers (03:00 en 10:00 UTC) */
export const footballDaily = defineFunction({
  name: 'football-daily',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 300,
  memoryMB: 512,
  schedule: ["0 3 * * ? *", "0 10 * * ? *"],
  environment: {
    APISPORTS_KEY: secret('APISPORTS_KEY'),
  },
});
