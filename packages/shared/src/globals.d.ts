/**
 * Shared code runs in the browser and in Node, and both provide the WHATWG URL
 * class. Only the members shared code uses are declared here, instead of pulling
 * in the DOM or Node typings, so nothing else from either environment creeps in.
 * (The web and server builds never see this file; they use their own typings.)
 */
declare class URL {
  constructor(url: string, base?: string);
  readonly origin: string;
  readonly pathname: string;
  readonly search: string;
  readonly hash: string;
}
