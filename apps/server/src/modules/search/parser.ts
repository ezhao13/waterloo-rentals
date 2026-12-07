import {
  MODEL_FILTER_TOOL,
  MODEL_FILTER_TOOL_NAME,
  modelArgsToFilters,
  sanitizeModelArgs,
} from '@wr/shared';
import OpenAI from 'openai';

import type { Config } from '../../config/env.js';

/** Only tool arguments leave this adapter. The model has no access to listings or SQL. */
export async function parseRentalQuery(
  settings: NonNullable<Config['openai']>,
  query: string,
  today: string,
) {
  const client = new OpenAI({
    apiKey: settings.apiKey,
    baseURL: settings.baseUrl ?? undefined,
    timeout: 4000,
    maxRetries: 0,
  });
  const response = await client.responses.create({
    model: settings.model,
    instructions: [
      'Interpret a Waterloo rental search using only the supplied filter function.',
      'Use null for unspecified fields. Unqualified campus means UWATERLOO. Near means 1.5 km.',
      'N-bed means exactly N bedrooms. Under $X means at most X Canadian dollars.',
      'A sublet means a four-month lease. Keep qualitative preferences in semanticQuery.',
      'Today is ' + today + '. Resolve month names to the next such month.',
    ].join(' '),
    input: query,
    tools: [{ type: 'function', strict: true, ...MODEL_FILTER_TOOL }],
    tool_choice: { type: 'function', name: MODEL_FILTER_TOOL_NAME },
    parallel_tool_calls: false,
    reasoning: { effort: settings.reasoningEffort },
    store: false,
  });
  const call = response.output.find((item) => item.type === 'function_call');
  if (response.status !== 'completed' || call?.name !== MODEL_FILTER_TOOL_NAME) {
    throw new Error('Search interpretation did not complete');
  }
  const raw: unknown = JSON.parse(call.arguments);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new Error('Invalid search interpretation');
  const { args, dropped } = sanitizeModelArgs(raw);
  return { filters: modelArgsToFilters(args), dropped };
}
