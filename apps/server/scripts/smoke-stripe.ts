import { getConfig } from '../src/config/env.js';
import { checkoutClient } from '../src/modules/bookings/stripe.js';
const stripe = checkoutClient(getConfig());
await stripe.checkout.sessions.list({ limit: 1 });
console.log('The test key can read Checkout Sessions. No session or charge was created.');
