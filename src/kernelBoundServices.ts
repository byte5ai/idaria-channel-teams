/**
 * idaria ADR 0446 — what the plugin does with the kernel services that bind
 * to it: the object store states the key space, the channel-directory
 * registry may refuse an entry.
 */

import type { ChannelDirectoryRegistry, ChannelKeyDirectory } from '@idaria/channel-sdk';
import { isPluginServiceRefusal } from '@idaria/plugin-api';

/**
 * The attachment key prefix (without a trailing `/`): the key space the
 * kernel's store states, else the configured prefix (an older kernel states
 * none).
 */
export function attachmentKeyPrefixOf(statedKeySpace: string | undefined, configuredPrefix: string): string {
  return statedKeySpace?.replace(/\/+$/, '') || configuredPrefix;
}

/**
 * Register the directory. A refusal (the channel type is another plugin's)
 * answers `false` and costs the dashboard rows, not the activation; any other
 * error propagates.
 */
export function registerChannelDirectory(registry: ChannelDirectoryRegistry, directory: ChannelKeyDirectory): boolean {
  try {
    registry.register(directory);
    return true;
  } catch (err) {
    if (isPluginServiceRefusal(err)) return false;
    throw err;
  }
}
