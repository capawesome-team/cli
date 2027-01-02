import configService from '@/services/config.js';
import deviceCodesService from '@/services/device-codes.js';
import sessionsService from '@/services/sessions.js';
import usersService from '@/services/users.js';
import { DeviceCodeDto } from '@/types/device-code.js';
import { SessionDto } from '@/types/session.js';
import { UserDto } from '@/types/user.js';
import credentialStore from '@/utils/credential-store.js';
import { isInteractive } from '@/utils/environment.js';
import userConfig from '@/utils/user-config.js';
import { wait } from '@/utils/wait.js';
import { AxiosError } from 'axios';
import consola from 'consola';
import open from 'open';
import { z } from 'zod';
import { defineCommand, defineOptions } from 'zodline';

/** RFC 8628, section 3.5: what each `slow_down` answer adds to the interval. */
const SLOW_DOWN_INCREMENT_IN_SECONDS = 5;

export default defineCommand({
  description: 'Sign in to the Capawesome Cloud Console.',
  options: defineOptions(
    z.object({
      json: z.boolean().optional().describe('Output in JSON format.'),
      noInput: z
        .boolean()
        .optional()
        .describe(
          'Do not wait for the approval. If the sign-in is not approved yet, print the address and the code and exit.',
        ),
      token: z.string().optional().describe('Token to use for authentication.'),
    }),
  ),
  action: async (options, args) => {
    const { json, noInput, token } = options;
    if (token?.length === 0) {
      consola.error(`Please provide a valid token. ${await getTokenHint()}`);
      process.exit(1);
    }
    if (token && !json) {
      consola.start('Signing in...');
    }
    storeToken(token ?? (await createSession({ json, noInput })).token);
    deletePendingDeviceCode();
    const user = await loadUser();
    // Read again, since the credential store keeps the token in this file when there is no keyring
    userConfig.write({ ...userConfig.read(), userId: user.id });
    if (json) {
      console.log(JSON.stringify({ id: user.id }, null, 2));
    } else {
      consola.success('Successfully signed in.');
    }
  },
});

const createSession = async (options: { json?: boolean; noInput?: boolean }): Promise<SessionDto> => {
  const deviceCode = readPendingDeviceCode() ?? (await createPendingDeviceCode());
  try {
    return await sessionsService.create({ deviceCode: deviceCode.deviceCode });
  } catch (error) {
    if (options.noInput || !isInteractive()) {
      const pendingDeviceCode = await resolvePendingDeviceCode(error, { deviceCode });
      printPendingDeviceCode(pendingDeviceCode, { json: options.json });
      process.exit(1);
    }
    const intervalInSeconds = resolveIntervalInSeconds(error, { intervalInSeconds: deviceCode.intervalInSeconds });
    await openVerificationUrl(deviceCode);
    consola.start('Waiting for your approval...');
    return waitForSession({ ...deviceCode, intervalInSeconds });
  }
};

const readPendingDeviceCode = (): DeviceCodeDto | null => {
  const { pendingDeviceCode } = userConfig.read();
  if (!pendingDeviceCode || isExpired(pendingDeviceCode.expiresAt)) {
    return null;
  }
  return pendingDeviceCode;
};

const createPendingDeviceCode = async (): Promise<DeviceCodeDto> => {
  const deviceCode = await deviceCodesService.create();
  userConfig.write({ ...userConfig.read(), pendingDeviceCode: deviceCode });
  return deviceCode;
};

const deletePendingDeviceCode = (): void => {
  const { pendingDeviceCode, ...config } = userConfig.read();
  userConfig.write(config);
};

/** Returns the device code that a person can still approve after the error of the token call. */
const resolvePendingDeviceCode = async (
  error: unknown,
  options: { deviceCode: DeviceCodeDto },
): Promise<DeviceCodeDto> => {
  switch (getDeviceErrorCode(error)) {
    case 'authorization_pending':
    case 'slow_down':
      return options.deviceCode;
    case 'expired_token':
    case 'invalid_grant':
      return createPendingDeviceCode();
    case 'access_denied':
      return exitWithDenial();
    default:
      throw error;
  }
};

const printPendingDeviceCode = (deviceCode: DeviceCodeDto, options: { json?: boolean }): void => {
  const { expiresAt, verificationUrl } = deviceCode;
  const userCode = formatUserCode(deviceCode.userCode);
  if (options.json) {
    console.log(JSON.stringify({ expiresAt, userCode, webUrl: verificationUrl }, null, 2));
  } else {
    const remainingMinutes = Math.ceil((new Date(expiresAt).getTime() - Date.now()) / (60 * 1000));
    const remainingTime = remainingMinutes === 1 ? '1 minute' : `${remainingMinutes} minutes`;
    consola.error(
      `Not signed in yet. Open ${verificationUrl} and approve the code ${userCode}. Then run this command again. The code expires in ${remainingTime}.`,
    );
  }
};

const openVerificationUrl = async (deviceCode: DeviceCodeDto): Promise<void> => {
  consola.info(`Your code: ${formatUserCode(deviceCode.userCode)}`);
  consola.start(`Opening ${deviceCode.verificationUrl} in your browser...`);
  try {
    await open(deviceCode.verificationUrl);
  } catch (error) {
    consola.warn('Could not open browser automatically. Please open the URL above manually.');
  }
};

const waitForSession = async (deviceCode: DeviceCodeDto): Promise<SessionDto> => {
  let intervalInSeconds = deviceCode.intervalInSeconds;
  while (!isExpired(deviceCode.expiresAt)) {
    await wait(intervalInSeconds * 1000);
    try {
      return await sessionsService.create({ deviceCode: deviceCode.deviceCode });
    } catch (error) {
      intervalInSeconds = resolveIntervalInSeconds(error, { intervalInSeconds });
    }
  }
  return exitWithExpiry();
};

/** Returns the time to wait before the next token call. Exits if the sign-in has ended. */
const resolveIntervalInSeconds = (error: unknown, options: { intervalInSeconds: number }): number => {
  switch (getDeviceErrorCode(error)) {
    case 'authorization_pending':
      return options.intervalInSeconds;
    case 'slow_down':
      return options.intervalInSeconds + SLOW_DOWN_INCREMENT_IN_SECONDS;
    case 'access_denied':
      return exitWithDenial();
    case 'expired_token':
    case 'invalid_grant':
      return exitWithExpiry();
    default:
      throw error;
  }
};

const exitWithDenial = (): never => {
  deletePendingDeviceCode();
  consola.error('The sign-in was denied in the browser. Run this command again to start a new one.');
  process.exit(1);
};

const exitWithExpiry = (): never => {
  deletePendingDeviceCode();
  consola.error('The code expired before it was approved. Run this command again.');
  process.exit(1);
};

const storeToken = (token: string): void => {
  // Drop the previous user ID but keep other flags,
  // so a crash during sign-in isn't attributed to the previous account
  const { token: _previousToken, userId: _previousUserId, ...persistentConfig } = userConfig.read();
  userConfig.write(persistentConfig);
  credentialStore.setToken(token);
};

/** Loads the user of the stored token. Deletes the token if that fails. */
const loadUser = async (): Promise<UserDto> => {
  try {
    return await usersService.me();
  } catch (error) {
    credentialStore.deleteToken();
    if (error instanceof AxiosError && error.response?.status === 401) {
      consola.error(`Invalid token. Please provide a valid token. ${await getTokenHint()}`);
      process.exit(1);
    }
    throw error;
  }
};

const getTokenHint = async (): Promise<string> => {
  const consoleBaseUrl = await configService.getValueForKey('CONSOLE_BASE_URL');
  return `You can create a token at ${consoleBaseUrl}/settings/tokens.`;
};

const getDeviceErrorCode = (error: unknown): string | undefined => {
  return error instanceof AxiosError ? error.response?.data?.error : undefined;
};

const isExpired = (expiresAt: string): boolean => new Date(expiresAt) <= new Date();

const formatUserCode = (userCode: string): string => `${userCode.slice(0, 4)}-${userCode.slice(4)}`;
