/**
 * The parts of an answer card that are not the speaking agent's own words
 * (spec 2042 INV-3, INV-4): a `system` notice, and the harness's line that a
 * consulted colleague could not answer.
 *
 * Teams shows the speaker of the whole message natively (the agent's own bot:
 * name and icon), so the card has no name line; only where one bot serves
 * several agents does the card carry the SDK's name line (INV-4).
 *
 *  - A consulted colleague answers in a message of its own, through its own bot
 *    (idaria ADR 0379; the kernel posts it). Its words are never part of this
 *    message. What can arrive here is that it could not answer: that line is
 *    shown as it is, never dropped.
 *  - A `system` notice is a message of the management layer, not of any agent.
 *    It is rendered under its own heading ("System") so it is never read as the
 *    words of the bot it is posted through.
 */

import type { Contribution } from './kernel-types.js';

/** Heading of a management-layer notice. */
export const SYSTEM_NOTICE_LABEL = 'System';

/** Id prefix of a failure line; the contribution's own id follows. */
export const CONTRIBUTION_FAILURE_ID_PREFIX = 'contribution-';

function failedContributions(contributions: readonly Contribution[] | undefined): readonly Contribution[] {
  return (contributions ?? []).filter((contribution) => contribution.status === 'failed');
}

/** One quiet line per colleague that could not answer, in the kernel's order. */
export function contributionFailureBlocks(contributions: readonly Contribution[] | undefined): unknown[] {
  return failedContributions(contributions).map((contribution) => ({
    type: 'TextBlock',
    id: `${CONTRIBUTION_FAILURE_ID_PREFIX}${contribution.id}`,
    text: contribution.text,
    isSubtle: true,
    size: 'Small',
    spacing: 'Medium',
    wrap: true,
  }));
}

/** The same lines for the plain-text path; empty when every colleague answered. */
export function contributionFailuresAsText(contributions: readonly Contribution[] | undefined): string {
  return failedContributions(contributions)
    .map((contribution) => contribution.text)
    .join('\n\n');
}

/** The card body of a `system` notice: its own heading, then the notice text. */
export function systemNoticeBody(text: string): unknown[] {
  return [
    {
      type: 'Container',
      id: 'system-notice',
      style: 'warning',
      items: [
        {
          type: 'TextBlock',
          text: SYSTEM_NOTICE_LABEL,
          weight: 'Bolder',
          size: 'Small',
          isSubtle: true,
          wrap: true,
        },
        { type: 'TextBlock', text, wrap: true, spacing: 'Small' },
      ],
    },
  ];
}

/** The plain-text form of a `system` notice, for the long-answer path. */
export function systemNoticeAsText(text: string): string {
  return `${SYSTEM_NOTICE_LABEL}: ${text}`;
}
