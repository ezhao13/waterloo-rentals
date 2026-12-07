import { getConfig } from '../src/config/env.js';
import { createOpenAIEmbedder } from '../src/modules/search/embeddings.js';
import { parseRentalQuery } from '../src/modules/search/parser.js';

const settings = getConfig().openai;
if (!settings) throw new Error('Set OPENAI_API_KEY in the repo .env before running this check.');
const { filters } = await parseRentalQuery(
  settings,
  '2-bed under $1000 near campus',
  new Date().toISOString().slice(0, 10),
);
if (filters.maxRentCents !== 100000 || filters.minBedrooms !== 2)
  throw new Error('Unexpected filters for the sample search.');
await createOpenAIEmbedder(settings, { maxRetries: 0 }).embed(['quiet room near campus']);
console.log('Search interpretation and embedding requests passed.');
