import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';

import { stripAttachmentHint } from '../src/attachmentHint.js';

const HINT = [
  '',
  '---',
  '[attachments-info] 1 Datei(en) in diesem Turn hochgeladen + persistiert:',
  '- Beleg Hotel.pdf (application/pdf, 12 KB) · storage_key=teams-attachments/t/c/1-beleg.pdf · signed_url=https://store.example/x',
  '',
  'Wenn der Nutzer diese Datei als **Brand-Asset** markiert …',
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

  it('removes a hint with several files, with and without a signed link', () => {
    const hint = [
      '',
      '---',
      '[attachments-info] 2 Datei(en) in diesem Turn hochgeladen + persistiert:',
      '- a.pdf (application/pdf, 1 KB) · storage_key=teams-attachments/t/c/1-a.pdf · signed_url=https://s.example/a',
      '- b.jpg (image/jpeg, 2 KB) · storage_key=teams-attachments/t/c/2-b.jpg',
      '',
      'Wenn der Nutzer diese Datei als **Brand-Asset** markiert …',
      '```yaml',
      'storage_key: <storage_key von oben>',
      '```',
    ].join('\n');
    assert.equal(stripAttachmentHint(`zwei Belege${hint}`), 'zwei Belege');
  });
});

