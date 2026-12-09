/**
 * idaria ADR 0446 — the object store states the key space; the channel
 * directory registry may refuse the entry.
 */
import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';

import type { ChannelDirectoryRegistry, ChannelKeyDirectory } from '@idaria/channel-sdk';
import { PluginServiceRefusedError } from '@idaria/plugin-api';

import { attachmentKeyPrefixOf, registerChannelDirectory } from '../src/kernelBoundServices.js';

const directory: ChannelKeyDirectory = {
  channelType: 'teams',
  originPluginId: '@idaria/channel-teams',
  listKeys: async () => [],
};

function registryThat(onRegister: () => void): ChannelDirectoryRegistry {
  return { register: onRegister, unregister: () => {} };
}

describe('attachment key prefix', () => {
  it('the key space the store states wins over the configured prefix', () => {
    assert.equal(attachmentKeyPrefixOf('tenant-a/teams/', 'teams-attachments'), 'tenant-a/teams');
  });

  it('an older kernel states none: the configured prefix holds', () => {
    assert.equal(attachmentKeyPrefixOf(undefined, 'teams-attachments'), 'teams-attachments');
    assert.equal(attachmentKeyPrefixOf('', 'teams-attachments'), 'teams-attachments');
  });
});

describe('channel directory registration', () => {
  it('registers and answers true', () => {
    let registered = 0;
    assert.equal(registerChannelDirectory(registryThat(() => { registered += 1; }), directory), true);
    assert.equal(registered, 1);
  });

  it('a refusal answers false; the activation goes on', () => {
    const refusing = registryThat(() => {
      throw new PluginServiceRefusedError('channelDirectoryRegistry', 'register', '@idaria/channel-teams');
    });
    assert.equal(registerChannelDirectory(refusing, directory), false);
  });

  it('any other error propagates', () => {
    const failing = registryThat(() => {
      throw new Error('boom');
    });
    assert.throws(() => registerChannelDirectory(failing, directory), /boom/);
  });
});
