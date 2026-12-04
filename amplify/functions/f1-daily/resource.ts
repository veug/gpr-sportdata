import { defineFunction, secret } from '@aws-amplify/backend';

/** F1 kalender en kampioenschapsstand (03:20 UTC) */
export const f1Daily = defineFunction({
  name: 'f1-daily',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 120,
  memoryMB: 256,
  schedule: "20 3 * * ? *",
  environment: {
    APISPORTS_KEY: secret('APISPORTS_KEY'),
  },
});
