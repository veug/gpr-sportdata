import { defineFunction, secret } from '@aws-amplify/backend';

/** Voetbal live: elke minuut, maar alleen API-calls als er een wedstrijd bezig is */
export const footballLive = defineFunction({
  name: 'football-live',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 50,
  memoryMB: 512,
  schedule: "every 1m",
  environment: {
    APISPORTS_KEY: secret('APISPORTS_KEY'),
  },
});
