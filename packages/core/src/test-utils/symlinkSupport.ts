/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';

/**
 * Checks whether the current environment supports creating symbolic links.
 * On non-Windows platforms this returns true immediately; on Windows it
 * attempts to create a symlink inside an isolated temporary directory.
 */
export function canCreateSymlinks(): boolean {
  if (process.platform !== 'win32') {
    return true;
  }

  const tmpDir = fs.mkdtempSync(
    path.join(os.tmpdir(), 'gemini-symlink-check-'),
  );
  try {
    const target = path.join(tmpDir, 'target');
    const link = path.join(tmpDir, 'link');
    fs.writeFileSync(target, '');
    fs.symlinkSync(target, link);
    return true;
  } catch (error: unknown) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? (error as { code?: unknown }).code
        : undefined;
    if (code === 'EPERM' || code === 'EACCES') {
      return false;
    }
    throw error;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
