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
