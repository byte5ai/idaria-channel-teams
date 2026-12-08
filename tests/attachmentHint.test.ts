import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';

import { stripAttachmentHint } from '../src/attachmentHint.js';

const HINT = [
  '',
  '---',
  '[attachments-info] 1 Datei(en) in diesem Turn hochgeladen + persistiert:',
  '- Beleg Hotel.pdf (application/pdf, 12 KB) · storage_key=teams-attachments/t/c/1-beleg.pdf · signed_url=https://store.example/x',
  '',
  'Wenn der User diese Datei als **Brand-Asset** markiert …',
].join('\n');

describe('idaria ADR 0433 · the attachment hint stays out of side channels', () => {
  it('removes the hint this channel appends', () => {
    assert.equal(stripAttachmentHint(`hier der Beleg${HINT}`), 'hier der Beleg');
  });

  it('keeps text without a hint, and a block that names no storage key', () => {
    assert.equal(stripAttachmentHint('hallo'), 'hallo');
    const typed = 'hallo\n---\n[attachments-info] nur Text ohne Schlüssel';
    assert.equal(stripAttachmentHint(typed), typed);
  });
});
