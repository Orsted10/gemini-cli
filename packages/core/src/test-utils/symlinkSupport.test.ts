/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { canCreateSymlinks } from './symlinkSupport.js';

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>();
  return {
    ...actual,
    mkdtempSync: vi.fn(),
    writeFileSync: vi.fn(),
    symlinkSync: vi.fn(),
    rmSync: vi.fn(),
  };
});

describe('canCreateSymlinks', () => {
  const originalPlatformDescriptor = Object.getOwnPropertyDescriptor(
    process,
    'platform',
  );
  const mockTmpDir = path.join(os.tmpdir(), 'gemini-symlink-check-abc123');

  function setPlatform(platform: NodeJS.Platform): void {
    Object.defineProperty(process, 'platform', {
      value: platform,
      configurable: true,
    });
  }

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(fs.mkdtempSync).mockReturnValue(mockTmpDir);
    vi.mocked(fs.writeFileSync).mockImplementation(() => {});
    vi.mocked(fs.symlinkSync).mockImplementation(() => {});
    vi.mocked(fs.rmSync).mockImplementation(() => {});
  });

  afterEach(() => {
    if (originalPlatformDescriptor) {
      Object.defineProperty(process, 'platform', originalPlatformDescriptor);
    }
  });

  it.each(['linux', 'darwin', 'freebsd'] as const)(
    'returns true on %s without touching the filesystem',
    (platform) => {
      setPlatform(platform);

      expect(canCreateSymlinks()).toBe(true);
      expect(fs.mkdtempSync).not.toHaveBeenCalled();
      expect(fs.writeFileSync).not.toHaveBeenCalled();
      expect(fs.symlinkSync).not.toHaveBeenCalled();
      expect(fs.rmSync).not.toHaveBeenCalled();
    },
  );

  it('returns true on Windows when symlink creation succeeds and cleans up temp dir', () => {
    setPlatform('win32');

    expect(canCreateSymlinks()).toBe(true);
    expect(fs.mkdtempSync).toHaveBeenCalledWith(
      path.join(os.tmpdir(), 'gemini-symlink-check-'),
    );
    expect(fs.writeFileSync).toHaveBeenCalledTimes(1);
    const [writtenTarget] = vi.mocked(fs.writeFileSync).mock.calls[0];
    expect(path.dirname(String(writtenTarget))).toBe(mockTmpDir);

    expect(fs.symlinkSync).toHaveBeenCalledTimes(1);
    const [symlinkTarget, symlinkPath] = vi.mocked(fs.symlinkSync).mock
      .calls[0];
    expect(symlinkTarget).toBe(writtenTarget);
    expect(path.dirname(String(symlinkPath))).toBe(mockTmpDir);

    expect(fs.rmSync).toHaveBeenCalledWith(mockTmpDir, {
      recursive: true,
      force: true,
    });
  });

  it.each(['EPERM', 'EACCES'] as const)(
    'returns false on Windows when symlinkSync throws %s and cleans up temp dir',
    (code) => {
      setPlatform('win32');
      const error = Object.assign(new Error(`symlink failed: ${code}`), {
        code,
      });
      vi.mocked(fs.symlinkSync).mockImplementation(() => {
        throw error;
      });

      expect(canCreateSymlinks()).toBe(false);
      expect(fs.rmSync).toHaveBeenCalledWith(mockTmpDir, {
        recursive: true,
        force: true,
      });
    },
  );

  it('re-throws unexpected errors (e.g. ENOSPC) on Windows and still cleans up temp dir', () => {
    setPlatform('win32');
    const error = Object.assign(new Error('No space left on device'), {
      code: 'ENOSPC',
    });
    vi.mocked(fs.symlinkSync).mockImplementation(() => {
      throw error;
    });

    expect(() => canCreateSymlinks()).toThrow(error);
    expect(fs.rmSync).toHaveBeenCalledWith(mockTmpDir, {
      recursive: true,
      force: true,
    });
  });

  it('re-throws errors without a code property on Windows and still cleans up temp dir', () => {
    setPlatform('win32');
    const error = new Error('Unexpected failure');
    vi.mocked(fs.symlinkSync).mockImplementation(() => {
      throw error;
    });

    expect(() => canCreateSymlinks()).toThrow(error);
    expect(fs.rmSync).toHaveBeenCalledWith(mockTmpDir, {
      recursive: true,
      force: true,
    });
  });
});
