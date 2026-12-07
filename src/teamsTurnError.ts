/**
 * What Teams shows when an agent's turn failed or did not finish
 * (byte5ai/idaria-channel-teams#1, idaria ADR-0404).
 *
 * A kernel with ADR-0404 tells the channel two things the channel could not
 * know before:
 *
 *  - a **failed** turn rejects `chat()` with a branded `ChatTurnError`
 *    (`code: 'idaria.chat_turn_error'`, `correlationId`, `stage`). It is thrown
 *    only when no tool call of the turn had committed, so the person may be
 *    told that no action of the request was completed (never "nothing
 *    changed": a tool call that itself failed has an unknown outcome);
 *  - a **degraded** turn (a tool call committed, a later step threw) resolves
 *    with `degraded`, `committedTools`, `correlationId` and the kernel's
 *    localized notice as the answer text.
 *
 * Feature detection, so the plugin loads and behaves on an older kernel:
 * the brand is checked on the shape (no `instanceof`, no value import from the
 * SDK, whose older copies lack these exports), and a missing field means the
 * old behaviour. The details element is the registry decoration
 * `turn_error_details`; a kernel whose SDK does not declare it refuses it and
 * the person gets the text alone.
 *
 * What the element may hold (ADR-0404 §3A): the stage as a label, the
 * reference, the time and, for a degraded turn, the committed tool ids. Never
 * the message, stack or cause of the failure, a host, a URL, tool inputs or
 * outputs, or any other id.
 */

import type { ChatTurnErrorStage } from '@idaria/channel-sdk';
import { CardFactory, MessageFactory, type Attachment, type TurnContext } from 'botbuilder';

import { isTeamsDecorationAdmitted, TEAMS_DECORATION_IDS } from './teamsDecorations.js';
import type { TeamsErrorLocale } from './teamsUserErrorText.js';

/** The brand of an ADR-0404 failure, checked on the shape. */
const CHAT_TURN_ERROR_CODE = 'idaria.chat_turn_error';


/** The stages this plugin words; anything else reads as `internal`. */
const KNOWN_STAGES: readonly ChatTurnErrorStage[] = ['model', 'limit', 'internal'];

export interface TurnFailure {
  readonly stage: ChatTurnErrorStage;
  /** The turn's reference; absent only when the kernel had no turn id yet. */
  readonly correlationId?: string;
}

/** A plain reference: what a kernel turn id looks like, nothing else. */
const REFERENCE_SHAPE = /^[A-Za-z0-9._:-]{1,80}$/;

function safeReference(value: unknown): string | undefined {
  return typeof value === 'string' && REFERENCE_SHAPE.test(value) ? value : undefined;
}

/**
 * The failure's stage and reference when `err` is a branded ADR-0404 failure,
 * else `undefined` (an older kernel, or a failure outside the turn). Nothing
 * of the error's message is read.
 */
export function turnFailureOf(err: unknown): TurnFailure | undefined {
  if (typeof err !== 'object' || err === null) return undefined;
  const candidate = err as { code?: unknown; stage?: unknown; correlationId?: unknown };
  if (candidate.code !== CHAT_TURN_ERROR_CODE || typeof candidate.stage !== 'string') return undefined;
  const stage = (KNOWN_STAGES as readonly string[]).includes(candidate.stage)
    ? (candidate.stage as ChatTurnErrorStage)
    : 'internal';
  const correlationId = safeReference(candidate.correlationId);
  return { stage, ...(correlationId ? { correlationId } : {}) };
}

/** What a degraded answer carries, when the kernel sent it. */
export interface DegradedTurn {
  /** For the details element: plain ids only, at most {@link TOOLS_SHOWN}. */
  readonly committedTools: readonly string[];
  /** For the history marker: every tool, sanitised as the kernel does, uncut. */
  readonly markerTools: readonly string[];
  readonly correlationId?: string;
}

/** A tool id as the kernel names native tools; anything else is dropped. */
const TOOL_ID_SHAPE = /^[A-Za-z0-9_.:-]{1,64}$/;
const TOOLS_SHOWN = 10;

/** The degraded fields of an answer, or `undefined` for an ordinary answer. */
export function degradedTurnOf(answer: {
  readonly degraded?: unknown;
  readonly committedTools?: unknown;
  readonly correlationId?: unknown;
  readonly answerSource?: unknown;
}): DegradedTurn | undefined {
  if (answer.degraded !== true) return undefined;
  // An answer Privacy Shield v4 already rendered stays the answer (the kernel
  // keeps it instead of the notice, ADR-0404 §2A): not shown as an error.
  if (answer.answerSource === 'privacy-render') return undefined;
  const raw = Array.isArray(answer.committedTools)
    ? answer.committedTools.filter((t): t is string => typeof t === 'string')
    : [];
  const shown = raw.filter((t) => TOOL_ID_SHAPE.test(t));
  // The marker is the #506 guard: every tool, the kernel's own sanitising.
  const markerTools = raw.map((t) => t.replace(/[^A-Za-z0-9_.:-]/g, '')).filter((t) => t.length > 0);
  const correlationId = safeReference(answer.correlationId);
  return {
    committedTools: shown.slice(0, TOOLS_SHOWN),
    markerTools,
    ...(correlationId ? { correlationId } : {}),
  };
}

const FAILED_LEAD: Readonly<Record<TeamsErrorLocale, string>> = Object.freeze({
  de: 'Deine Anfrage ist fehlgeschlagen. Es wurde keine Aktion dieser Anfrage abgeschlossen.',
  en: 'Your request failed. No action of this request was completed.',
});

const STAGE_SENTENCE: Readonly<Record<TeamsErrorLocale, Readonly<Record<ChatTurnErrorStage, string>>>> =
  Object.freeze({
    de: Object.freeze({
      model: 'Das Sprachmodell war nicht erreichbar oder hat die Anfrage abgelehnt.',
      limit: 'Die Anfrage hat eine Grenze erreicht (Dauer oder Anzahl der Schritte).',
      internal: 'Im System ist ein Fehler aufgetreten.',
    }),
    en: Object.freeze({
      model: 'The language model was unavailable or refused the request.',
      limit: 'The request hit a limit (time or number of steps).',
      internal: 'An error occurred in the system.',
    }),
  });

const STAGE_LABEL: Readonly<Record<TeamsErrorLocale, Readonly<Record<ChatTurnErrorStage, string>>>> =
  Object.freeze({
    de: Object.freeze({ model: 'Sprachmodell', limit: 'Grenze erreicht', internal: 'System' }),
    en: Object.freeze({ model: 'Language model', limit: 'Limit reached', internal: 'System' }),
  });

const LABELS: Readonly<
  Record<TeamsErrorLocale, { stage: string; reference: string; time: string; tools: string; title: string }>
> = Object.freeze({
  de: { stage: 'Stufe', reference: 'Referenz', time: 'Zeit', tools: 'Bereits ausgeführt', title: 'Details' },
  en: { stage: 'Stage', reference: 'Reference', time: 'Time', tools: 'Already ran', title: 'Details' },
});

/** The notice of a failed turn: fixed sentences, the reference, nothing else. */
export function turnFailedText(failure: TurnFailure, locale: TeamsErrorLocale): string {
  const reference = failure.correlationId ? ` ${LABELS[locale].reference}: ${failure.correlationId}` : '';
  return `${FAILED_LEAD[locale]} ${STAGE_SENTENCE[locale][failure.stage]}${reference}`;
}

/** Id of the hidden container the "Details" button toggles. */
const DETAILS_CONTAINER_ID = 'turn_error_details';

export interface DetailsInput {
  readonly locale: TeamsErrorLocale;
  readonly at: Date;
  readonly stage?: ChatTurnErrorStage;
  readonly correlationId?: string;
  readonly committedTools?: readonly string[];
}

function fact(label: string, value: string, monospace = false): Record<string, unknown> {
  return {
    type: 'ColumnSet',
    spacing: 'None',
    columns: [
      { type: 'Column', width: 'auto', items: [{ type: 'TextBlock', text: `${label}:`, size: 'Small', isSubtle: true }] },
      {
        type: 'Column',
        width: 'stretch',
        items: [
          {
            type: 'TextBlock',
            text: value,
            size: 'Small',
            wrap: true,
            ...(monospace ? { fontType: 'Monospace' } : {}),
          },
        ],
      },
    ],
  };
}

function timeText(at: Date): string {
  return `${at.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

/**
 * The Adaptive Card of a failed or degraded turn: the notice, and under it the
 * collapsed details (stage, reference as its own copyable line, time, tools
 * that already ran). `undefined` when the registry does not admit
 * `turn_error_details` for Teams: the caller then sends the text alone.
 */
export function buildTurnErrorCard(
  notice: string,
  details: DetailsInput,
  /** The registry gate; replaced in tests to stand for an older kernel. */
  admitted: (id: string) => boolean = isTeamsDecorationAdmitted,
): Attachment | undefined {
  if (!admitted(TEAMS_DECORATION_IDS.turnErrorDetails)) return undefined;
  const labels = LABELS[details.locale];
  const facts = [
    ...(details.stage ? [fact(labels.stage, STAGE_LABEL[details.locale][details.stage])] : []),
    ...(details.correlationId ? [fact(labels.reference, details.correlationId, true)] : []),
    fact(labels.time, timeText(details.at)),
    ...(details.committedTools && details.committedTools.length > 0
      ? [fact(labels.tools, details.committedTools.join(', '), true)]
      : []),
  ];
  return CardFactory.adaptiveCard({
    type: 'AdaptiveCard',
    $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
    version: '1.5',
    body: [
      { type: 'TextBlock', text: notice, wrap: true },
      {
        type: 'Container',
        id: DETAILS_CONTAINER_ID,
        isVisible: false,
        spacing: 'Medium',
        separator: true,
        items: facts,
      },
    ],
    actions: [
      { type: 'Action.ToggleVisibility', title: labels.title, targetElements: [DETAILS_CONTAINER_ID] },
    ],
  });
}

/**
 * The language-free marker the kernel persists for a degraded turn
 * (`<turn-incomplete …>`): what this channel's own history keeps, so the next
 * turn's model reads the tools as already run and does not call them again
 * (idaria #506), and never reads the notice as an answer.
 */
export function turnIncompleteMarker(degraded: DegradedTurn): string {
  const tools = degraded.markerTools.join(',');
  return `<turn-incomplete tools="${tools}"${degraded.correlationId ? ` ref="${degraded.correlationId}"` : ''}></turn-incomplete>`;
}

/**
 * Posts a turn-error notice: the card with the collapsed details where the
 * registry admits `turn_error_details`, the text alone otherwise.
 */
export async function sendTurnErrorNotice(
  target: Pick<TurnContext, 'sendActivity'>,
  notice: string,
  details: DetailsInput,
  admitted?: (id: string) => boolean,
): Promise<void> {
  const card = buildTurnErrorCard(notice, details, admitted);
  if (!card) {
    await target.sendActivity(notice);
    return;
  }
  await target.sendActivity(MessageFactory.attachment(card));
}
