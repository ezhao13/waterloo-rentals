import Stripe from 'stripe';
import type { Config } from '../../config/env.js';
import { serviceUnavailable } from '../../graphql/errors.js';

export function checkoutClient(config: Config) {
  if (!config.stripe?.webhookSecret)
    throw serviceUnavailable(
      'Reservations are unavailable until payment processing is configured.',
    );
  const endpoint = config.stripe.apiBase ? new URL(config.stripe.apiBase) : null;
  return new Stripe(config.stripe.secretKey, {
    timeout: 6000,
    maxNetworkRetries: 0,
    ...(endpoint && {
      host: endpoint.hostname,
      port: endpoint.port || undefined,
      protocol: endpoint.protocol === 'http:' ? 'http' : 'https',
    }),
  });
}
