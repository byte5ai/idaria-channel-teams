/**
 * What the kernel needs on a `bot_added` event to bring an agent's team
 * along (idaria ADR 0386): WHICH bot was added and, in a team, WHICH team.
 *
 * - `botChannelKey`: the bot the activity was addressed to, `28:<appId>`
 *   lowercased, the same key the kernel routes and sends by.
 * - `scopeId`: the Graph group id of the team (`channelData.team.aadGroupId`)
 *   for a team-scope activity. A Teams app is installed per team, and a
 *   channel's `19:…@thread.tacv2` id does not name its team. Absent in a chat,
 *   where the conversation is the install target.
 *
 * Pure, and both fields are public identifiers. The kernel installs the
 * members' apps itself; this plugin installs nothing for a team.
 */
import type { Activity } from 'botbuilder';
import type { ChannelUserRef } from '@idaria/channel-sdk';

export interface TeamsCoInviteHints {
  readonly botChannelKey?: string;
  readonly scopeId?: string;
}

const BOT_KEY = /^28:\S+$/;

export function teamsCoInviteHints(activity: Pick<Activity, 'recipient' | 'channelData'>): TeamsCoInviteHints {
  const recipientId = activity.recipient?.id?.trim().toLowerCase();
  const channelData: unknown = activity.channelData;
  const team =
    typeof channelData === 'object' && channelData !== null ? (channelData as { team?: unknown }).team : undefined;
  const groupId = typeof team === 'object' && team !== null ? (team as { aadGroupId?: unknown }).aadGroupId : undefined;
  const scopeId = typeof groupId === 'string' && groupId.trim().length > 0 ? groupId.trim() : undefined;
  return {
    ...(recipientId !== undefined && BOT_KEY.test(recipientId) ? { botChannelKey: recipientId } : {}),
    ...(scopeId !== undefined ? { scopeId } : {}),
  };
}

/** The extra fields of a membership event (idaria ADR 0386), by what happened to THIS bot. */
export interface TeamsMembershipHints {
  readonly botChannelKey?: string;
  readonly removedBotChannelKeys?: readonly string[];
  readonly scopeId?: string;
}

/**
 * `added`: this bot joined, the event names it. `removed`: this bot left,
 * the event lists it among the bots that left. `other`: people came or went.
 * The team is stated in all three, so the kernel knows the room.
 */
export function membershipHints(
  activity: Pick<Activity, 'recipient' | 'channelData'>,
  thisBot: 'added' | 'removed' | 'other',
): TeamsMembershipHints {
  const { botChannelKey, scopeId } = teamsCoInviteHints(activity);
  return {
    ...(thisBot === 'added' && botChannelKey ? { botChannelKey } : {}),
    ...(thisBot === 'removed' && botChannelKey ? { removedBotChannelKeys: [botChannelKey] } : {}),
    ...(scopeId !== undefined ? { scopeId } : {}),
  };
}

/**
 * Who changed the membership: `from` of the `conversationUpdate`, as the
 * `addedBy` of the event (`kind: 'teams-aad'`, the AAD object id when Teams
 * sends it).
 *
 * - `bot_added`: the inviter, unless `from` is this bot itself.
 * - `members_added` (idaria ADR 0389 item 5): the person who added the
 *   people, only when `from` is a person, not a bot (`28:…`). A person who
 *   joined by link is their own `from` and is passed on as such; the kernel
 *   decides whether that covers anyone.
 *
 * No `from`, no actor: nothing is guessed.
 */
export function membershipActor(
  activity: Pick<Activity, 'from' | 'recipient'>,
  kind: 'bot_added' | 'members_added',
): ChannelUserRef | undefined {
  const from = activity.from;
  const fromId = from?.id?.trim();
  if (!from || !fromId) return undefined;
  if (fromId === activity.recipient?.id) return undefined;
  if (kind === 'members_added' && fromId.toLowerCase().startsWith('28:')) return undefined;
  return {
    kind: 'teams-aad',
    id: from.aadObjectId ?? from.id,
    ...(from.name ? { displayName: from.name } : {}),
  };
}
