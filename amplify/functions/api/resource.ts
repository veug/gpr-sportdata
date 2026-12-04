import { defineFunction, secret } from '@aws-amplify/backend';

/** API voor het CMS: leest alleen uit de data-bucket, doet nooit zelf calls naar API-Sports. */
export const api = defineFunction({
  name: 'api',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 10,
  memoryMB: 256,
  environment: {
    CMS_API_KEY: secret('CMS_API_KEY'),
    // Optioneel, komma-gescheiden. Zet ALLOWED_IPS als omgevingsvariabele in de Amplify-console (Hosting > Environment variables) en deploy opnieuw.
    ALLOWED_IPS: process.env.ALLOWED_IPS ?? '',
  },
});
