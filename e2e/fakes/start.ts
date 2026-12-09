import { providerServer } from './providers.js';
providerServer({
  webhookUrl:
    process.env.LOCAL_WEBHOOK_URL ??
    'http://localhost:' + (process.env.PORT ?? '4000') + '/api/stripe/webhook',
  appOrigin: process.env.APP_URL ?? 'http://localhost:5173',
}).listen(Number(process.env.LOCAL_PROVIDER_PORT ?? 4401), '127.0.0.1', () =>
  console.log('Local providers ready'),
);
