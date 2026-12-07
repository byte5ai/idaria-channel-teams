/**
 * What this channel reports UPWARD when a call to Teams, the Bot Connector or
 * Microsoft Graph failed: to the kernel as an outcome `message`, a roster's
 * `statusDetail`, a readiness issue or a directory refusal
 * (byte5ai/idaria-channel-teams#104, idaria ADR 0406).
 *
 * Three rules hold for every text here:
 *
 *  - **A stable code.** Lower snake case, one per failure class, never built
 *    from platform text. Where the contract has a `code` field, that field
 *    keeps its contract value; the code of this module rides in the sentence,
 *    so the operator finds the log line from what they see.
 *  - **A fixed sentence** written here, in English. It may carry the HTTP
 *    status. It never carries the platform's error text, a response body, a
 *    URL, a token or a platform id: the kernel hands these strings to models
 *    and into the operator UI.
 *  - **The original goes to the server log** with the same code
 *    ({@link logPlatformError}), from an allow-list of fields.
 *
 * The person-facing texts of a failed turn live in `teamsUserErrorText.ts`.
 */

export const PLATFORM_ERROR_TEXT = Object.freeze({
  /** A post into a conversation (text, poll or question card) failed. */
  send_failed: 'Teams did not accept the message.',
  /** Part of a post went out, the rest failed. */
  send_partial: 'Only a part of the message was posted; Teams did not accept the rest. Do not post the part that went out again.',
  /** A 1:1 message failed for a reason that has no own code. */
  direct_send_failed: 'Teams did not accept the direct message.',
  /** Updating a posted card failed. */
  card_update_failed: 'Teams did not accept the card update.',
  /** The Bot Connector refused a reaction. */
  reaction_failed: 'Teams did not accept the reaction.',
  /** The member list of a conversation could not be read. */
  roster_read_failed: 'Teams did not return the member list of this conversation.',
  /** No proactive turn could be opened to read the member list. */
  roster_turn_failed: 'No turn could be opened in this conversation as this bot, so the member list was not read.',
  /** A Microsoft Graph call failed. */
  graph_request_failed: 'Microsoft Graph did not complete the request.',
  /** Reading the Entra directory through Graph failed. */
  directory_read_failed: 'The Entra directory could not be read through Microsoft Graph.',
  /** Graph refused the directory read. */
  directory_forbidden:
    "Microsoft Graph refused to read the Entra directory. The instance's app registration needs the application permission User.Read.All with admin consent.",
  /** The people search through Graph failed. */
  people_search_failed: 'The people search through Microsoft Graph failed.',
  /** Graph refused the people search. */
  people_search_forbidden:
    "Microsoft Graph refused the people search. The instance's app registration needs the application permission User.Read.All with admin consent.",
} as const);

export type PlatformErrorCode = keyof typeof PLATFORM_ERROR_TEXT;

/** The HTTP status an error carries (`statusCode` of botbuilder, `status` of
 *  Graph and fetch), if it is a real one. */
export function platformErrorStatus(err: unknown): number | undefined {
  const record = (err ?? {}) as { statusCode?: unknown; status?: unknown };
  const status = typeof record.statusCode === 'number' ? record.statusCode : record.status;
  return typeof status === 'number' && status > 0 ? status : undefined;
}

/** `(HTTP 403, code send_failed)`: the part of a sentence that names the
 *  failure without quoting it. */
export function platformErrorReference(code: PlatformErrorCode, status?: number): string {
  return status !== undefined && status > 0 ? `(HTTP ${String(status)}, code ${code})` : `(code ${code})`;
}

/** The fixed sentence of `code`, with the HTTP status and the code. */
export function platformErrorText(code: PlatformErrorCode, status?: number): string {
  return `${PLATFORM_ERROR_TEXT[code]} ${platformErrorReference(code, status)}`;
}

const MAX_LOGGED_MESSAGE = 500;

/** One line of the allow-listed fields of an error, for the server log only. */
export function describeErrorForLog(err: unknown): string {
  const record = (err ?? {}) as Record<string, unknown>;
  const fields: string[] = [];
  if (err instanceof Error && err.name) fields.push(`name=${oneLine(err.name)}`);
  const status = platformErrorStatus(err);
  if (status !== undefined) fields.push(`status=${String(status)}`);
  if (typeof record['code'] === 'string' || typeof record['code'] === 'number') fields.push(`code=${String(record['code'])}`);
  const message = err instanceof Error ? err.message : String(err);
  fields.push(`message=${oneLine(message)}`);
  if (typeof record['platformDetail'] === 'string') fields.push(`platform=${oneLine(record['platformDetail'])}`);
  return fields.join(' ');
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, MAX_LOGGED_MESSAGE);
}

/** Log the original failure under the code the kernel receives. `context`
 *  is plugin-written (what was attempted), never platform text. */
export function logPlatformError(
  code: PlatformErrorCode,
  context: string,
  err: unknown,
  log: (line: string) => void = (line) => console.error(line),
): void {
  log(`[teams] ${code} ${context}: ${describeErrorForLog(err)}`);
}
