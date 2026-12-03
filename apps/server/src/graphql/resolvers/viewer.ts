import type { GraphQLContext } from '../context.js';
import { unauthenticated } from '../errors.js';

/** The @auth directive has already run; this narrows the type (and re-checks). */
export function requireViewer(context: GraphQLContext) {
  if (!context.viewer) throw unauthenticated();
  return context.viewer;
}
