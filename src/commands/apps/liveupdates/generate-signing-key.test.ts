import { isInteractive } from '@/utils/environment.js';
import { prompt } from '@/utils/prompt.js';
import consola from 'consola';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import generateSigningKeyCommand from './generate-signing-key.js';

vi.mock('@/utils/environment.js');
vi.mock('@/utils/prompt.js');
vi.mock('consola');

describe('apps-liveupdates-generatesigningkey', () => {
  const mockIsInteractive = vi.mocked(isInteractive);
  const mockPrompt = vi.mocked(prompt);
  const mockConsola = vi.mocked(consola);

  const existingPrivateKey = 'existing private key';

  let keyDirectory: string;
  let publicKeyPath: string;
  let privateKeyPath: string;

  beforeEach(async () => {
    vi.clearAllMocks();

    mockIsInteractive.mockReturnValue(false);

    vi.spyOn(process, 'exit').mockImplementation((code?: string | number | null | undefined) => {
      throw new Error(`Process exited with code ${code}`);
    });

    keyDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'capawesome-cli-signing-key-'));
    publicKeyPath = path.join(keyDirectory, 'public.pem');
    privateKeyPath = path.join(keyDirectory, 'private.pem');
    await fs.writeFile(privateKeyPath, existingPrivateKey);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await fs.rm(keyDirectory, { force: true, recursive: true });
  });

  it('should write no key file when a key file exists in a non-interactive run', async () => {
    await expect(
      generateSigningKeyCommand.action({ keySize: 2048, publicKeyPath, privateKeyPath }, undefined),
    ).rejects.toThrow('Process exited with code 1');

    expect(mockConsola.error).toHaveBeenCalledWith(
      `Key file already exists: ${privateKeyPath}. Use --overwrite flag to skip confirmation or run in interactive mode.`,
    );
    expect(await fs.readFile(privateKeyPath, 'utf-8')).toBe(existingPrivateKey);
    await expect(fs.access(publicKeyPath)).rejects.toThrow();
  });

  it('should keep the existing key file when the overwrite is declined', async () => {
    mockIsInteractive.mockReturnValue(true);
    mockPrompt.mockResolvedValueOnce(false);

    await expect(
      generateSigningKeyCommand.action({ keySize: 2048, publicKeyPath, privateKeyPath }, undefined),
    ).rejects.toThrow('Process exited with code 0');

    expect(mockPrompt).toHaveBeenCalledWith(`Key file already exists: ${privateKeyPath}. Overwrite?`, {
      type: 'confirm',
      initial: false,
    });
    expect(await fs.readFile(privateKeyPath, 'utf-8')).toBe(existingPrivateKey);
  });

  it('should replace an existing key file with --overwrite', async () => {
    await generateSigningKeyCommand.action(
      { keySize: 2048, publicKeyPath, privateKeyPath, overwrite: true },
      undefined,
    );

    expect(mockPrompt).not.toHaveBeenCalled();
    expect(await fs.readFile(privateKeyPath, 'utf-8')).toContain('-----BEGIN PRIVATE KEY-----');
  });
});
