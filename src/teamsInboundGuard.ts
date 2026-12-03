/**
 * Every POST on a Teams messaging route gets an answer, and it gets one
 * early when the caller is not the Bot Framework.
 *
 * Before this guard an activity without `type` was never answered:
 * botbuilder's `validateAndFixActivity` throws on it outside
 * `CloudAdapter.process`'s own try/catch, the returned promise rejected
 * unobserved, and the connection stayed open, for unauthenticated callers too.
 *
 * Order of the checks, cheapest and least trusting first:
 *   1. No `Authorization: Bearer …` header → 401. The Bot Framework always
 *      sends one, and every bot here has an app id, so botbuilder would
 *      refuse such a request anyway (only an app-id-less bot skips auth).
 *      Nothing in the body is read.
 *   2. The body is not an object with a non-empty string `type` → 400.
 *      Nothing of it is processed; the token is not checked either, since
 *      nothing would run with it.
 * Everything else goes to the adapter, which validates the token against the
 * bot's own credentials. The caller of {@link runGuardedTurn} answers any
 * failure the adapter leaves unanswered, and a request that is not
 * authenticated within {@link TEAMS_AUTH_DEADLINE_MS} is answered with 503.
 */

import type { Request, Response } from 'express';

/**
 * How long a request may take until its token is validated and the turn
 * starts. Validation fetches the Bot Framework's signing keys on a cold cache;
 * that is well below this. Turns themselves have no deadline here: they may
 * legitimately outlive the Bot Framework's reply window (see teamsPace.ts).
 */
export const TEAMS_AUTH_DEADLINE_MS = 10_000;

export interface TeamsInboundRejection {
  readonly status: 400 | 401;
  readonly body: { readonly code: string; readonly message: string };
}

const BEARER = /^Bearer\s+\S+/i;

/** Why the request is refused before the adapter sees it, or `undefined`. */
export function teamsInboundRejection(req: Pick<Request, 'headers' | 'body'>): TeamsInboundRejection | undefined {
  const authorization = req.headers.authorization;
  if (typeof authorization !== 'string' || !BEARER.test(authorization)) {
    return {
      status: 401,
      body: { code: 'teams.unauthenticated', message: 'a Bot Framework bearer token is required' },
    };
  }
  const body: unknown = req.body;
  const type =
    body !== null && typeof body === 'object' && !Array.isArray(body)
      ? (body as { type?: unknown }).type
      : undefined;
  if (typeof type !== 'string' || type.trim().length === 0) {
    return {
      status: 400,
      body: { code: 'teams.invalid_activity', message: 'the request body is not an activity with a type' },
    };
  }
  return undefined;
}

export interface GuardedTurnOptions {
  /** Test seam; defaults to {@link TEAMS_AUTH_DEADLINE_MS}. */
  readonly authDeadlineMs?: number;
}

/**
 * Run one inbound request through `processRequest` (the bot's
 * `CloudAdapter.process`), refusing it early per
 * {@link teamsInboundRejection}. `logic` runs only once the adapter has
 * authenticated the request, and not at all when the deadline answered first.
 * Resolves once the request has been answered or handed to the turn.
 */
export async function runGuardedTurn<C>(
  req: Request,
  res: Response,
  processRequest: (req: Request, res: Response, logic: (context: C) => Promise<void>) => Promise<void>,
  logic: (context: C) => Promise<void>,
  opts: GuardedTurnOptions = {},
): Promise<void> {
  const rejection = teamsInboundRejection(req);
  if (rejection) {
    res.status(rejection.status).json(rejection.body);
    return;
  }

  let turnStarted = false;
  let answeredByDeadline = false;
  const deadline = setTimeout(() => {
    if (turnStarted || res.headersSent) return;
    answeredByDeadline = true;
    console.warn(
      `[teams] inbound request not authenticated within ${String(opts.authDeadlineMs ?? TEAMS_AUTH_DEADLINE_MS)} ms: answered 503`,
    );
    res.status(503).json({ code: 'teams.auth_timeout', message: 'the request could not be authenticated in time' });
  }, opts.authDeadlineMs ?? TEAMS_AUTH_DEADLINE_MS);
  deadline.unref();

  const gatedLogic = async (context: C): Promise<void> => {
    turnStarted = true;
    clearTimeout(deadline);
    // The caller already has its 503; a turn now would answer nobody.
    if (answeredByDeadline) return;
    await logic(context);
  };

  try {
    await processRequest(req, res, gatedLogic);
  } catch (error) {
    // Log-safe: the message only, never the body or the token.
    console.error(
      '[teams] inbound request failed before it was answered:',
      error instanceof Error ? error.message : String(error),
    );
    if (!res.headersSent) {
      res.status(500).json({ code: 'teams.internal_error', message: 'the activity could not be processed' });
    }
  } finally {
    clearTimeout(deadline);
  }
}
