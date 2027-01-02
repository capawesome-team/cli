import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { readUser, writeUser } from 'rc9';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { UserError } from './error.js';
import userConfig, { IUserConfig } from './user-config.js';

vi.mock('rc9');

describe('userConfig', () => {
  const mockReadUser = vi.mocked(readUser);
  const mockWriteUser = vi.mocked(writeUser);

  let configDirectory: string;

  beforeEach(() => {
    vi.clearAllMocks();
    // NEVER write to the real config file, since only `rc9` is mocked
    configDirectory = mkdtempSync(join(tmpdir(), 'capawesome-cli-'));
    vi.stubEnv('XDG_CONFIG_HOME', configDirectory);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(configDirectory, { recursive: true });
  });

  const createFsError = (code: string, path: string): Error => Object.assign(new Error(code), { code, path });

  describe('read', () => {
    it('should return the config on success', () => {
      mockReadUser.mockReturnValue({ token: 'abc' });
      expect(userConfig.read()).toEqual({ token: 'abc' });
    });

    it('should leave out the session ID of an older version', () => {
      mockReadUser.mockReturnValue({ sessionId: 'session-123', userId: 'user-123' });
      expect(userConfig.read()).toEqual({ userId: 'user-123' });
    });

    it('should throw UserError on EACCES with the failing path in the message', () => {
      const error = createFsError('EACCES', '/home/user/.capawesome');
      mockReadUser.mockImplementation(() => {
        throw error;
      });
      expect(() => userConfig.read()).toThrow(UserError);
      expect(() => userConfig.read()).toThrow(/\/home\/user\/\.capawesome/);
    });

    it('should throw UserError on EPERM', () => {
      const error = createFsError('EPERM', '/home/user/.capawesome');
      mockReadUser.mockImplementation(() => {
        throw error;
      });
      expect(() => userConfig.read()).toThrow(UserError);
    });

    it('should throw UserError on EISDIR with the resolved path in the message', () => {
      const error = Object.assign(new Error('EISDIR'), { code: 'EISDIR' });
      mockReadUser.mockImplementation(() => {
        throw error;
      });
      const expectedPath = resolve(process.env.XDG_CONFIG_HOME || homedir(), '.capawesome');
      expect(() => userConfig.read()).toThrow(UserError);
      expect(() => userConfig.read()).toThrow(`The config file ${expectedPath} is a directory.`);
    });

    it('should fall back to the resolved home path when the error has no path', () => {
      const error = Object.assign(new Error('EACCES'), { code: 'EACCES' });
      mockReadUser.mockImplementation(() => {
        throw error;
      });
      const expectedPath = resolve(process.env.XDG_CONFIG_HOME || homedir(), '.capawesome');
      expect(() => userConfig.read()).toThrow(expectedPath);
    });

    it('should rethrow non-access errors as-is', () => {
      const error = new Error('something else');
      mockReadUser.mockImplementation(() => {
        throw error;
      });
      let caught: unknown;
      try {
        userConfig.read();
      } catch (e) {
        caught = e;
      }
      expect(caught).toBe(error);
    });
  });

  describe('write', () => {
    it('should call writeUser on success', () => {
      userConfig.write({ token: 'abc' });
      expect(mockWriteUser).toHaveBeenCalledWith({ token: 'abc' }, { name: '.capawesome' });
    });

    it('should write a waiting sign-in that reads back unchanged', async () => {
      const rc9 = await vi.importActual<typeof import('rc9')>('rc9');
      mockReadUser.mockImplementation(rc9.readUser);
      mockWriteUser.mockImplementation(rc9.writeUser);
      const config: IUserConfig = {
        pendingDeviceCode: {
          deviceCode: 'device-code-123',
          expiresAt: '2027-01-01T14:30:00.000Z',
          intervalInSeconds: 5,
          userCode: '23456789',
          verificationUrl: 'https://example.com/device?user_code=23456789',
        },
        telemetryNoticeShown: true,
      };
      userConfig.write(config);
      expect(userConfig.read()).toEqual(config);
    });

    it('should make an existing file readable by its owner only', () => {
      const path = join(configDirectory, '.capawesome');
      writeFileSync(path, '', { mode: 0o644 });
      userConfig.write({ token: 'abc' });
      expect(statSync(path).mode & 0o777).toBe(0o600);
    });

    it('should throw UserError on EACCES with the failing path in the message', () => {
      const error = createFsError('EACCES', '/home/user/.capawesome');
      mockWriteUser.mockImplementation(() => {
        throw error;
      });
      expect(() => userConfig.write({})).toThrow(UserError);
      expect(() => userConfig.write({})).toThrow(/\/home\/user\/\.capawesome/);
    });

    it('should throw UserError on EPERM', () => {
      const error = createFsError('EPERM', '/home/user/.capawesome');
      mockWriteUser.mockImplementation(() => {
        throw error;
      });
      expect(() => userConfig.write({})).toThrow(UserError);
    });

    it('should rethrow non-access errors as-is', () => {
      const error = new Error('something else');
      mockWriteUser.mockImplementation(() => {
        throw error;
      });
      let caught: unknown;
      try {
        userConfig.write({});
      } catch (e) {
        caught = e;
      }
      expect(caught).toBe(error);
    });
  });
});
