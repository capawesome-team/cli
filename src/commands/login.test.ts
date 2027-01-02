import { DEFAULT_API_BASE_URL, DEFAULT_CONSOLE_BASE_URL } from '@/config/consts.js';
import configService from '@/services/config.js';
import { DeviceCodeDto } from '@/types/device-code.js';
import credentialStore from '@/utils/credential-store.js';
import { isInteractive } from '@/utils/environment.js';
import userConfig, { IUserConfig } from '@/utils/user-config.js';
import consola from 'consola';
import nock from 'nock';
import open from 'open';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import loginCommand from './login.js';

// Mock dependencies
vi.mock('@/utils/user-config.js');
vi.mock('@/utils/credential-store.js');
vi.mock('@/services/config.js');
vi.mock('open');
vi.mock('consola');
vi.mock('@/utils/environment.js');

const DEVICE_CODE = 'device-code-123';
const SESSION_TOKEN = 'session-token-123';
const VERIFICATION_URL = `${DEFAULT_CONSOLE_BASE_URL}/device?user_code=ABCD2345`;
const DENIED_MESSAGE = 'The sign-in was denied in the browser. Run this command again to start a new one.';
const EXPIRED_MESSAGE = 'The code expired before it was approved. Run this command again.';
const NOT_SIGNED_IN_MESSAGE = `Not signed in yet. Open ${VERIFICATION_URL} and approve the code ABCD-2345. Then run this command again. The code expires in 30 minutes.`;

describe('login', () => {
  const mockUserConfig = vi.mocked(userConfig);
  const mockCredentialStore = vi.mocked(credentialStore);
  const mockConfigService = vi.mocked(configService);
  const mockOpen = vi.mocked(open);
  const mockConsola = vi.mocked(consola);
  const mockIsInteractive = vi.mocked(isInteractive);

  let storedConfig: IUserConfig;

  beforeEach(() => {
    vi.clearAllMocks();

    storedConfig = {};
    mockUserConfig.write.mockImplementation((config) => {
      storedConfig = config;
    });
    mockUserConfig.read.mockImplementation(() => storedConfig);
    mockIsInteractive.mockReturnValue(true);
    mockCredentialStore.setToken.mockImplementation(() => {});
    mockCredentialStore.deleteToken.mockImplementation(() => {});
    mockCredentialStore.getToken.mockReturnValue(null);

    // Mock config service to return consistent URLs
    mockConfigService.getValueForKey.mockImplementation((key: string) => {
      if (key === 'CONSOLE_BASE_URL') return Promise.resolve(DEFAULT_CONSOLE_BASE_URL);
      if (key === 'API_BASE_URL') return Promise.resolve(DEFAULT_API_BASE_URL);
      return Promise.resolve('');
    });

    vi.spyOn(process, 'exit').mockImplementation((code?: string | number | null | undefined) => {
      throw new Error(`Process exited with code ${code}`);
    });
  });

  afterEach(() => {
    nock.cleanAll();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('should use the provided token for authentication', async () => {
    const testToken = 'valid-token-123';
    const options = { token: testToken };

    // Mock credentialStore.getToken to return our test token after it's written
    mockCredentialStore.getToken.mockReturnValue(testToken);

    // Set up nock to intercept the /v1/users/me request
    const scope = nock(DEFAULT_API_BASE_URL)
      .get('/v1/users/me')
      .matchHeader('Authorization', `Bearer ${testToken}`)
      .reply(200, { id: 'user-123', email: 'test@example.com' });

    await loginCommand.action(options, undefined);

    expect(mockCredentialStore.setToken).toHaveBeenCalledWith(testToken);
    expect(scope.isDone()).toBe(true);
    expect(mockConsola.success).toHaveBeenCalledWith('Successfully signed in.');
  });

  it('should preserve other config flags and replace the previous user ID', async () => {
    const testToken = 'valid-token-123';
    const options = { token: testToken };

    mockCredentialStore.getToken.mockReturnValue(testToken);
    storedConfig = { token: 'previous-token', userId: 'previous-user', telemetryNoticeShown: true };

    const scope = nock(DEFAULT_API_BASE_URL)
      .get('/v1/users/me')
      .matchHeader('Authorization', `Bearer ${testToken}`)
      .reply(200, { id: 'user-123', email: 'test@example.com' });

    await loginCommand.action(options, undefined);

    // The previous user ID is dropped before the new account is confirmed.
    expect(mockUserConfig.write).toHaveBeenNthCalledWith(1, { telemetryNoticeShown: true });
    // The new user ID is stored while other flags are preserved.
    expect(mockUserConfig.write).toHaveBeenLastCalledWith({ telemetryNoticeShown: true, userId: 'user-123' });
    expect(scope.isDone()).toBe(true);
  });

  it('should throw an error because the provided token is empty', async () => {
    const options = { token: '' };

    // This test should exit early without making API calls since empty token is caught in login logic
    await expect(loginCommand.action(options, undefined)).rejects.toThrow('Process exited with code 1');

    expect(mockConsola.error).toHaveBeenCalledWith(
      `Please provide a valid token. You can create a token at ${DEFAULT_CONSOLE_BASE_URL}/settings/tokens.`,
    );
  });

  it('should throw an error because the provided token is invalid', async () => {
    const invalidToken = 'invalid-token';
    const options = { token: invalidToken };

    // Mock credentialStore.getToken to return our invalid token after it's written
    mockCredentialStore.getToken.mockReturnValue(invalidToken);

    // Set up nock to intercept the /v1/users/me request and return 401
    const scope = nock(DEFAULT_API_BASE_URL)
      .get('/v1/users/me')
      .matchHeader('Authorization', `Bearer ${invalidToken}`)
      .reply(401, { message: 'Unauthorized' });

    await expect(loginCommand.action(options, undefined)).rejects.toThrow('Process exited with code 1');

    expect(mockCredentialStore.setToken).toHaveBeenCalledWith(invalidToken);
    expect(mockCredentialStore.deleteToken).toHaveBeenCalled(); // Clears token on error
    expect(scope.isDone()).toBe(true);
    expect(mockConsola.error).toHaveBeenCalledWith(
      `Invalid token. Please provide a valid token. You can create a token at ${DEFAULT_CONSOLE_BASE_URL}/settings/tokens.`,
    );
  });

  describe('device sign-in', () => {
    const pendingDeviceCode: DeviceCodeDto = {
      deviceCode: DEVICE_CODE,
      expiresAt: '2027-01-01T14:30:00.000Z',
      intervalInSeconds: 5,
      userCode: 'ABCD2345',
      verificationUrl: VERIFICATION_URL,
    };
    const pendingConfig: IUserConfig = {
      pendingDeviceCode,
    };

    beforeEach(() => {
      // Only fake what the command waits for, so the requests are still served by nock
      vi.useFakeTimers({ now: new Date('2027-01-01T14:00:00.000Z'), toFake: ['Date', 'setTimeout'] });
    });

    const mockDeviceCodeRequest = () =>
      nock(DEFAULT_API_BASE_URL, { badheaders: ['authorization'] })
        .post('/v1/auth/device/code', { client_id: 'capawesome-cli' })
        .reply(200, {
          device_code: DEVICE_CODE,
          user_code: 'ABCD2345',
          verification_uri: `${DEFAULT_CONSOLE_BASE_URL}/device`,
          verification_uri_complete: VERIFICATION_URL,
          expires_in: 1800,
          interval: 5,
        });

    const mockDeviceTokenRequest = (response: { body: nock.Body; status: number }) =>
      nock(DEFAULT_API_BASE_URL, { badheaders: ['authorization'] })
        .post('/v1/auth/device/token', {
          client_id: 'capawesome-cli',
          device_code: DEVICE_CODE,
          grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
        })
        .reply(response.status, response.body);

    const mockDeviceTokenError = (error: string) => mockDeviceTokenRequest({ body: { error }, status: 400 });

    const mockApproval = () => {
      mockCredentialStore.getToken.mockReturnValue(SESSION_TOKEN);
      nock(DEFAULT_API_BASE_URL)
        .get('/v1/users/me')
        .matchHeader('Authorization', `Bearer ${SESSION_TOKEN}`)
        .reply(200, { id: 'user-123', email: 'test@example.com' });
      return mockDeviceTokenRequest({
        body: { access_token: SESSION_TOKEN, token_type: 'Bearer', expires_in: 3600, scope: '' },
        status: 200,
      });
    };

    // `vi.waitFor` is no option here, since it moves the fake clock with every check
    const waitForNextInterval = async () => {
      while (vi.getTimerCount() === 0) {
        await new Promise((resolve) => setImmediate(resolve));
      }
    };

    describe('with a terminal', () => {
      it('should open the browser and sign in once the code is approved', async () => {
        mockDeviceCodeRequest();
        mockDeviceTokenError('authorization_pending');

        const result = loginCommand.action({}, undefined);
        await waitForNextInterval();

        expect(mockConsola.info).toHaveBeenCalledWith('Your code: ABCD-2345');
        expect(mockConsola.start).toHaveBeenCalledWith(`Opening ${VERIFICATION_URL} in your browser...`);
        expect(mockConsola.start).toHaveBeenCalledWith('Waiting for your approval...');
        expect(mockOpen).toHaveBeenCalledWith(VERIFICATION_URL);
        expect(storedConfig).toEqual(pendingConfig);

        mockApproval();
        await vi.advanceTimersByTimeAsync(5000);
        await result;

        expect(mockCredentialStore.setToken).toHaveBeenCalledWith(SESSION_TOKEN);
        expect(storedConfig).toEqual({ userId: 'user-123' });
        expect(mockConsola.success).toHaveBeenCalledWith('Successfully signed in.');
      });

      it('should ask for the address to be opened by hand when the browser cannot be opened', async () => {
        storedConfig = pendingConfig;
        mockOpen.mockRejectedValueOnce(new Error('No browser'));
        mockDeviceTokenError('authorization_pending');

        const result = loginCommand.action({}, undefined);
        await waitForNextInterval();
        mockApproval();
        await vi.advanceTimersByTimeAsync(5000);
        await result;

        expect(mockConsola.warn).toHaveBeenCalledWith(
          'Could not open browser automatically. Please open the URL above manually.',
        );
      });

      it('should wait 5 seconds longer after every slow down', async () => {
        storedConfig = pendingConfig;
        mockDeviceTokenError('slow_down');

        const result = loginCommand.action({}, undefined);
        await waitForNextInterval();
        const secondRequest = mockDeviceTokenError('slow_down');
        await vi.advanceTimersByTimeAsync(9999);
        expect(secondRequest.isDone()).toBe(false);
        await vi.advanceTimersByTimeAsync(1);
        await waitForNextInterval();
        expect(secondRequest.isDone()).toBe(true);

        const thirdRequest = mockApproval();
        await vi.advanceTimersByTimeAsync(14999);
        expect(thirdRequest.isDone()).toBe(false);
        await vi.advanceTimersByTimeAsync(1);
        await result;
      });

      it.each([
        { error: 'access_denied', message: DENIED_MESSAGE },
        { error: 'expired_token', message: EXPIRED_MESSAGE },
      ])('should exit and delete the waiting sign-in on $error', async ({ error, message }) => {
        storedConfig = pendingConfig;
        mockDeviceTokenError('authorization_pending');

        const result = loginCommand.action({}, undefined);
        const expectation = expect(result).rejects.toThrow('Process exited with code 1');
        await waitForNextInterval();
        mockDeviceTokenError(error);
        await vi.advanceTimersByTimeAsync(5000);
        await expectation;

        expect(mockConsola.error).toHaveBeenCalledWith(message);
        expect(storedConfig).toEqual({});
      });

      it('should print the waiting sign-in and exit when no input is allowed', async () => {
        mockDeviceCodeRequest();
        mockDeviceTokenError('authorization_pending');

        await expect(loginCommand.action({ noInput: true }, undefined)).rejects.toThrow('Process exited with code 1');

        expect(storedConfig).toEqual(pendingConfig);
        expect(mockConsola.error).toHaveBeenCalledWith(NOT_SIGNED_IN_MESSAGE);
        expect(mockOpen).not.toHaveBeenCalled();
      });
    });

    describe('without a terminal', () => {
      beforeEach(() => {
        mockIsInteractive.mockReturnValue(false);
      });

      it('should store the waiting sign-in, print it and exit', async () => {
        mockDeviceCodeRequest();
        mockDeviceTokenError('authorization_pending');

        await expect(loginCommand.action({}, undefined)).rejects.toThrow('Process exited with code 1');

        expect(storedConfig).toEqual(pendingConfig);
        expect(mockConsola.error).toHaveBeenCalledWith(NOT_SIGNED_IN_MESSAGE);
        expect(mockOpen).not.toHaveBeenCalled();
      });

      it('should print the waiting sign-in as JSON', async () => {
        const consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
        mockDeviceCodeRequest();
        mockDeviceTokenError('authorization_pending');

        await expect(loginCommand.action({ json: true }, undefined)).rejects.toThrow('Process exited with code 1');

        expect(consoleLogSpy).toHaveBeenCalledExactlyOnceWith(
          JSON.stringify(
            { expiresAt: '2027-01-01T14:30:00.000Z', userCode: 'ABCD-2345', webUrl: VERIFICATION_URL },
            null,
            2,
          ),
        );
      });

      it('should print the stored code again while it waits for the approval', async () => {
        storedConfig = pendingConfig;
        mockDeviceTokenError('authorization_pending');

        await expect(loginCommand.action({}, undefined)).rejects.toThrow('Process exited with code 1');

        expect(storedConfig).toEqual(pendingConfig);
        expect(mockConsola.error).toHaveBeenCalledWith(NOT_SIGNED_IN_MESSAGE);
      });

      it('should sign in with the stored sign-in once it is approved', async () => {
        const consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
        storedConfig = pendingConfig;
        mockApproval();

        await loginCommand.action({ json: true }, undefined);

        expect(mockCredentialStore.setToken).toHaveBeenCalledWith(SESSION_TOKEN);
        expect(storedConfig).toEqual({ userId: 'user-123' });
        expect(consoleLogSpy).toHaveBeenCalledExactlyOnceWith(JSON.stringify({ id: 'user-123' }, null, 2));
      });

      it.each([
        { name: 'the provided token', options: { token: SESSION_TOKEN } },
        { name: 'the token of an approved sign-in', options: {} },
      ])('should keep $name that the credential store wrote to the config file', async ({ options }) => {
        mockCredentialStore.setToken.mockImplementation((token) => {
          storedConfig = { ...storedConfig, token };
        });
        storedConfig = pendingConfig;
        mockApproval();

        await loginCommand.action(options, undefined);

        expect(storedConfig).toEqual({ token: SESSION_TOKEN, userId: 'user-123' });
      });

      it('should send no token of an earlier sign-in with the device requests', async () => {
        mockCredentialStore.getToken.mockReturnValue('previous-token');
        const deviceCodeRequest = mockDeviceCodeRequest();
        const deviceTokenRequest = mockDeviceTokenError('authorization_pending');

        await expect(loginCommand.action({}, undefined)).rejects.toThrow('Process exited with code 1');

        expect(deviceCodeRequest.isDone()).toBe(true);
        expect(deviceTokenRequest.isDone()).toBe(true);
      });

      it('should exit and delete the waiting sign-in when it is denied', async () => {
        storedConfig = pendingConfig;
        mockDeviceTokenError('access_denied');

        await expect(loginCommand.action({}, undefined)).rejects.toThrow('Process exited with code 1');

        expect(mockConsola.error).toHaveBeenCalledWith(DENIED_MESSAGE);
        expect(storedConfig).toEqual({});
      });

      it('should print a new code when the API no longer takes the stored one', async () => {
        storedConfig = { pendingDeviceCode: { ...pendingDeviceCode, userCode: 'WXYZ6789' } };
        mockDeviceTokenError('expired_token');
        mockDeviceCodeRequest();

        await expect(loginCommand.action({}, undefined)).rejects.toThrow('Process exited with code 1');

        expect(storedConfig).toEqual(pendingConfig);
        expect(mockConsola.error).toHaveBeenCalledWith(NOT_SIGNED_IN_MESSAGE);
      });

      it('should ask for a new code when the stored one is past its time', async () => {
        storedConfig = {
          pendingDeviceCode: {
            ...pendingDeviceCode,
            deviceCode: 'expired-device-code',
            expiresAt: '2027-01-01T13:59:59.000Z',
          },
        };
        mockDeviceCodeRequest();
        mockDeviceTokenError('authorization_pending');

        await expect(loginCommand.action({}, undefined)).rejects.toThrow('Process exited with code 1');

        expect(storedConfig).toEqual(pendingConfig);
      });
    });
  });
});
