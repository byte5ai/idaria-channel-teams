/**
 * What a person reads when something this channel ran for them failed
 * (byte5ai/idaria-channel-teams#1).
 *
 * Two rules hold for every text here:
 *
 *  - **No internal error text.** The failure's own message (a provider error,
 *    a stack, an id, a URL) goes to the server log, never into the chat. The
 *    person gets a fixed sentence from this module, nothing interpolated from
 *    the error.
 *  - **No blanket "try again".** The channel cannot tell whether the failed
 *    work had already changed something (an older kernel's `chat()` reports
 *    neither the committed tools nor a correlation id to the channel), and repeating a
 *    change can duplicate it. So every text says the state is unconfirmed and
 *    asks the person to check it before repeating. A kernel with idaria
 *    ADR-0404 says more (a branded failure means nothing was completed, a
 *    degraded answer names what ran): those notices live in
 *    `teamsTurnError.ts`; the texts here stay the fallback for every failure
 *    without the brand.
 *
 * German and English, in the language the person wrote in where there is a
 * text, else the language of their Teams client; German otherwise, as the
 * channel's other notices.
 */

import { teamsMessageLocale } from './teamsMessageLocale.js';

export type TeamsErrorLocale = 'de' | 'en';

/** A turn (an agent answering a message or a card click) failed. */
export const TURN_FAILED_TEXT: Readonly<Record<TeamsErrorLocale, string>> = Object.freeze({
  de: 'Deine Anfrage konnte nicht abgeschlossen werden. Ob dabei schon etwas ausgeführt oder geändert wurde, ist nicht bestätigt. Bitte prüfe den Stand, bevor du die Anfrage wiederholst.',
  en: 'Your request could not be completed. Whether anything was already carried out or changed is unconfirmed. Please check the current state before you repeat the request.',
});

/** The routine actions a routine card offers. */
export type RoutineCardAction = 'pause' | 'resume' | 'trigger_now' | 'delete';

const ROUTINE_ACTION_FAILED_TEXT: Readonly<Record<TeamsErrorLocale, Readonly<Record<RoutineCardAction, string>>>> =
  Object.freeze({
    de: Object.freeze({
      pause: 'Die Routine konnte nicht pausiert werden.',
      resume: 'Die Routine konnte nicht aktiviert werden.',
      trigger_now: 'Die Routine konnte nicht ausgelöst werden.',
      delete: 'Die Routine konnte nicht gelöscht werden.',
    }),
    en: Object.freeze({
      pause: 'The routine could not be paused.',
      resume: 'The routine could not be resumed.',
      trigger_now: 'The routine could not be triggered.',
      delete: 'The routine could not be deleted.',
    }),
  });

const ROUTINE_UNCONFIRMED: Readonly<Record<TeamsErrorLocale, Readonly<Record<'change' | 'run', string>>>> =
  Object.freeze({
    de: Object.freeze({
      change: 'Ob die Änderung trotzdem wirksam ist, ist nicht bestätigt. Bitte prüfe die Routine, bevor du es noch einmal versuchst.',
      run: 'Ob sie trotzdem gestartet wurde, ist nicht bestätigt. Bitte prüfe, ob die Routine schon gelaufen ist, bevor du sie noch einmal auslöst.',
    }),
    en: Object.freeze({
      change: 'Whether the change took effect anyway is unconfirmed. Please check the routine before you try again.',
      run: 'Whether it started anyway is unconfirmed. Please check whether the routine has already run before you trigger it again.',
    }),
  });

/** A routine card button (pause, resume, trigger, delete) failed. */
export function routineActionFailedText(action: RoutineCardAction, locale: TeamsErrorLocale): string {
  const unconfirmed = ROUTINE_UNCONFIRMED[locale][action === 'trigger_now' ? 'run' : 'change'];
  return `${ROUTINE_ACTION_FAILED_TEXT[locale][action]} ${unconfirmed}`;
}

/** An approve/reject click on an approval card failed. */
export const APPROVAL_FAILED_TEXT: Readonly<Record<TeamsErrorLocale, string>> = Object.freeze({
  de: 'Deine Entscheidung zur Freigabe konnte nicht verarbeitet werden. Ob sie trotzdem gezählt wurde, ist nicht bestätigt. Bitte prüfe den Stand der Freigabe, bevor du sie erneut abgibst.',
  en: 'Your approval decision could not be processed. Whether it was counted anyway is unconfirmed. Please check the approval before you submit it again.',
});

/** `de` or `en` from a Teams client locale (`de-DE`, `en-US`). */
export function clientLocale(locale: string | undefined): TeamsErrorLocale | undefined {
  const language = locale?.trim().slice(0, 2).toLowerCase();
  return language === 'de' || language === 'en' ? language : undefined;
}

/**
 * The language of an error text: the language of what the person wrote, else
 * their client's, else German.
 */
export function errorTextLocale(
  text: string | undefined,
  activityLocale: string | undefined,
): TeamsErrorLocale {
  return teamsMessageLocale(text) ?? clientLocale(activityLocale) ?? 'de';
}

/**
 * {@link TURN_FAILED_TEXT} for a raw inbound activity (the adapter's last-resort
 * error handler, where no cleaned message text exists).
 */
export function teamsTurnErrorText(activity: { readonly text?: unknown; readonly locale?: unknown }): string {
  const text = typeof activity.text === 'string' ? activity.text : undefined;
  const locale = typeof activity.locale === 'string' ? activity.locale : undefined;
  return TURN_FAILED_TEXT[errorTextLocale(text, locale)];
}

/** How many nested `cause`s of a failure are logged. */
const LOG_CAUSE_DEPTH = 4;

/**
 * Diagnostic fields of a failure that are logged when they hold a primitive
 * (a status, a code, a request id). An allow-list on purpose: HTTP client
 * errors also carry `config`, `request` and `headers`, which can hold a
 * bearer token, so the whole object is never printed.
 */
const LOG_FIELDS = ['name', 'code', 'status', 'statusCode', 'requestId', 'request_id', 'type'] as const;

function primitiveFields(value: object): string {
  const record = value as Record<string, unknown>;
  const parts = LOG_FIELDS.flatMap((key) => {
    const field = record[key];
    return typeof field === 'string' || typeof field === 'number' || typeof field === 'boolean'
      ? [`${key}=${String(field)}`]
      : [];
  });
  return parts.length > 0 ? ` [${parts.join(' ')}]` : '';
}

/**
 * The failure for the server log: the stack (or message), the allow-listed
 * diagnostic fields and the `cause` chain. This is where the detail goes that
 * the person no longer sees.
 */
export function errorForLog(err: unknown, depth = 0): string {
  if (err instanceof Error) {
    const own = `${err.stack ?? `${err.name}: ${err.message}`}${primitiveFields(err)}`;
    const cause = (err as { cause?: unknown }).cause;
    return cause !== undefined && depth < LOG_CAUSE_DEPTH
      ? `${own}\n  caused by: ${errorForLog(cause, depth + 1)}`
      : own;
  }
  if (typeof err === 'object' && err !== null) {
    const message = (err as { message?: unknown }).message;
    return `non-Error thrown${typeof message === 'string' ? `: ${message}` : ''}${primitiveFields(err)}`;
  }
  return String(err);
}
