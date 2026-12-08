/**
 * idaria ADR 0433 — the `[attachments-info]` hint this channel appends to a
 * message with stored uploads (`TeamsBot.buildAttachmentHint`) names each
 * file, its storage key and a signed link. Text that goes to something other
 * than the agent's turn (the topic detector's embedding and classifier, a
 * workflow event) must not carry it: an agent can keep uploads from its
 * model, and the kernel removes the hint only at the turn's entry.
 *
 * Same rule as `stripAttachmentsInfoBlock(text, 'builder-shape')` of
 * `@idaria/channel-sdk` ≥ 0.3.32; switch to it once this plugin builds
 * against that SDK.
 */

const HINT_START = '\n---\n[attachments-info] ';
const KEY_MARK = '· storage_key=';

/** `text` without a trailing hint that names at least one storage key. */
export function stripAttachmentHint(text: string): string {
  const at = text.lastIndexOf(HINT_START);
  if (at < 0) return text;
  const namesAKey = text
    .slice(at)
    .split('\n')
    .some((line) => line.startsWith('- ') && line.includes(KEY_MARK));
  return namesAKey ? text.slice(0, at).replace(/\s+$/, '') : text;
}
