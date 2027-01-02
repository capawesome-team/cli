import { DEFAULT_API_BASE_URL } from '@/config/consts.js';
import authorizationService from '@/services/authorization-service.js';
import credentialStore from '@/utils/credential-store.js';
import userConfig from '@/utils/user-config.js';
import consola from 'consola';
import nock from 'nock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import logoutCommand from './logout.js';

// Mock dependencies
vi.mock('@/services/authorization-service.js');
vi.mock('@/utils/credential-store.js');
vi.mock('@/utils/user-config.js');
vi.mock('consola');

describe('logout', () => {
  const mockAuthorizationService = vi.mocked(authorizationService);
  const mockCredentialStore = vi.mocked(credentialStore);
  const mockUserConfig = vi.mocked(userConfig);
  const mockConsola = vi.mocked(consola);

  beforeEach(() => {
    vi.clearAllMocks();

    mockCredentialStore.deleteToken.mockImplementation(() => {});
    mockUserConfig.write.mockImplementation(() => {});
    mockUserConfig.read.mockReturnValue({});
  });

  afterEach(() => {
    nock.cleanAll();
    vi.restoreAllMocks();
  });

  it('should revoke the session by its token and clear the credentials', async () => {
    const sessionToken = 'session-token-123';
    mockAuthorizationService.getCurrentAuthorizationToken.mockReturnValue(sessionToken);

    const scope = nock(DEFAULT_API_BASE_URL)
      .post('/v1/auth/revoke-session', { token: sessionToken })
      .matchHeader('Authorization', `Bearer ${sessionToken}`)
      .reply(200, { status: true });

    await logoutCommand.action({}, undefined);

    expect(scope.isDone()).toBe(true);
    expect(mockCredentialStore.deleteToken).toHaveBeenCalled();
    expect(mockConsola.success).toHaveBeenCalledWith('Successfully signed out.');
  });

  it('should only clear credentials with API token', async () => {
    const apiToken = 'ca_abc123';
    mockAuthorizationService.getCurrentAuthorizationToken.mockReturnValue(apiToken);

    await logoutCommand.action({}, undefined);

    expect(mockCredentialStore.deleteToken).toHaveBeenCalled();
    expect(mockConsola.success).toHaveBeenCalledWith('Successfully signed out.');
  });

  it('should clear the user ID but preserve other flags', async () => {
    mockAuthorizationService.getCurrentAuthorizationToken.mockReturnValue('ca_abc123');
    mockUserConfig.read.mockReturnValue({ token: 'ca_abc123', userId: 'user-1', telemetryNoticeShown: true });

    await logoutCommand.action({}, undefined);

    expect(mockUserConfig.write).toHaveBeenCalledWith({ telemetryNoticeShown: true });
  });

  it('should clear the waiting sign-in', async () => {
    mockAuthorizationService.getCurrentAuthorizationToken.mockReturnValue(null);
    mockUserConfig.read.mockReturnValue({
      pendingDeviceCode: {
        deviceCode: 'device-code-123',
        expiresAt: '2027-01-01T14:30:00.000Z',
        intervalInSeconds: 5,
        userCode: 'ABCD2345',
        verificationUrl: 'https://example.com/device?user_code=ABCD2345',
      },
      telemetryNoticeShown: true,
    });

    await logoutCommand.action({}, undefined);

    expect(mockUserConfig.write).toHaveBeenCalledWith({ telemetryNoticeShown: true });
  });

  it('should handle no token gracefully', async () => {
    mockAuthorizationService.getCurrentAuthorizationToken.mockReturnValue(null);

    await logoutCommand.action({}, undefined);

    expect(mockCredentialStore.deleteToken).toHaveBeenCalled();
    expect(mockConsola.success).toHaveBeenCalledWith('Successfully signed out.');
  });
});
