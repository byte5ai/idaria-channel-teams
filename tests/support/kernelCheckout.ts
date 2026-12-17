// Where a local kernel checkout sits next to this repository: the sibling
// `../idaria` (the repository's name) or `../odoo-bot` (its old name), with
// the kernel in `kernel/` (byte5ai/idaria#2978 moved it from `middleware/`).
// Returns the path of `parts` inside the first checkout that has it, else
// undefined (CI has no kernel checkout).
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export function kernelSourceFile(pkgRoot: string, ...parts: string[]): string | undefined {
  for (const sibling of ['idaria', 'odoo-bot']) {
    const file = join(pkgRoot, '..', sibling, 'kernel', ...parts);
    if (existsSync(file)) return file;
  }
  return undefined;
}
