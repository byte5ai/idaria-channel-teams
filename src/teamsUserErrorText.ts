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
 *    work had already changed something (the kernel's `chat()` reports neither
 *    the committed tools nor a correlation id to the channel), and repeating a
 *    change can duplicate it. So every text says the state is unconfirmed and
 *    asks the person to check it before repeating.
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

const ROUTINE_UNCONFIRMED: Readonly<Record<TeamsErrorLocale, string>> = Object.freeze({
  de: 'Ob die Änderung trotzdem wirksam ist, ist nicht bestätigt. Bitte prüfe die Routine, bevor du es noch einmal versuchst.',
  en: 'Whether the change took effect anyway is unconfirmed. Please check the routine before you try again.',
});

/** A routine card button (pause, resume, trigger, delete) failed. */
export function routineActionFailedText(action: RoutineCardAction, locale: TeamsErrorLocale): string {
  return `${ROUTINE_ACTION_FAILED_TEXT[locale][action]} ${ROUTINE_UNCONFIRMED[locale]}`;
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

/**
 * The failure as one line for the server log, with the stack where there is
 * one. This is where the detail goes that the person no longer sees.
 */
export function errorForLog(err: unknown): string {
  if (err instanceof Error) return err.stack ?? `${err.name}: ${err.message}`;
  return String(err);
}
