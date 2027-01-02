import { DeviceCodeDto } from '@/types/device-code.js';
import { getCodeFromUnknownError, getPathFromUnknownError, UserError } from '@/utils/error.js';
import { appendFileSync, chmodSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { readUser, writeUser } from 'rc9';

export interface IUserConfig {
  pendingDeviceCode?: DeviceCodeDto;
  telemetryNoticeShown?: boolean;
  token?: string;
  userId?: string;
}

export interface UserConfig {
  read(): IUserConfig;
  write(config: IUserConfig): void;
}

class UserConfigImpl implements UserConfig {
  private file = '.capawesome';

  read(): IUserConfig {
    try {
      // Older versions stored a `sessionId`. It is left out here, so the next write drops it.
      const { sessionId, ...config } = readUser<IUserConfig & { sessionId?: string }>({ name: this.file });
      return config;
    } catch (error) {
      this.rethrow(error);
    }
  }

  write(config: IUserConfig): void {
    try {
      this.restrictFileToOwner();
      writeUser<IUserConfig>(config, { name: this.file });
    } catch (error) {
      this.rethrow(error);
    }
  }

  /** Creates the file if it is missing, so that its content is never readable by others. */
  private restrictFileToOwner(): void {
    const path = this.getResolvedPath();
    appendFileSync(path, '', { mode: 0o600 });
    chmodSync(path, 0o600);
  }

  private rethrow(error: unknown): never {
    const code = getCodeFromUnknownError(error);
    if (code === 'EACCES' || code === 'EPERM') {
      const path = getPathFromUnknownError(error) ?? this.getResolvedPath();
      throw new UserError(
        `Permission denied accessing ${path}. The file may be owned by another user (e.g. from a previous run with sudo). ` +
          `Try running \`sudo chown $USER ${path}\` or \`rm ${path}\`, then retry.`,
      );
    }
    if (code === 'EISDIR') {
      const path = this.getResolvedPath();
      throw new UserError(
        `The config file ${path} is a directory. Rename or remove the directory, then run the \`login\` command again.`,
      );
    }
    throw error;
  }

  private getResolvedPath(): string {
    return resolve(process.env.XDG_CONFIG_HOME || homedir(), this.file);
  }
}

const userConfig: UserConfig = new UserConfigImpl();

export default userConfig;
