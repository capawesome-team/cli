import { DEFAULT_API_BASE_URL } from '@/config/consts.js';
import authorizationService from '@/services/authorization-service.js';
import userConfig from '@/utils/user-config.js';
import consola from 'consola';
import nock from 'nock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import deleteBuildPresetCommand from './delete.js';

// Mock dependencies
vi.mock('@/utils/user-config.js');
vi.mock('@/utils/prompt.js');
vi.mock('@/services/authorization-service.js');
vi.mock('consola');
vi.mock('@/utils/environment.js', () => ({
  isInteractive: () => false,
}));

describe('apps-buildpresets-delete', () => {
  const mockUserConfig = vi.mocked(userConfig);
  const mockConsola = vi.mocked(consola);
  const mockAuthorizationService = vi.mocked(authorizationService);

  beforeEach(() => {
    vi.clearAllMocks();

    mockUserConfig.read.mockReturnValue({ token: 'test-token' });
    mockAuthorizationService.getCurrentAuthorizationToken.mockReturnValue('test-token');
    mockAuthorizationService.hasAuthorizationToken.mockReturnValue(true);

    vi.spyOn(process, 'exit').mockImplementation((code?: string | number | null | undefined) => {
      throw new Error(`Process exited with code ${code}`);
    });
  });

  afterEach(() => {
    nock.cleanAll();
    vi.restoreAllMocks();
  });

  it('should delete the build preset with the name on the platform', async () => {
    const appId = 'app-123';
    const buildPresetId = 'build-preset-456';
    const options = { appId, name: 'Production', platform: 'ios' as const, yes: true };

    const findScope = nock(DEFAULT_API_BASE_URL)
      .get(`/v1/apps/${appId}/build-presets`)
      .query({ name: 'Production', platform: 'ios' })
      .matchHeader('Authorization', 'Bearer test-token')
      .reply(200, [{ id: buildPresetId, appId, name: 'Production', platform: 'ios' }]);
    const deleteScope = nock(DEFAULT_API_BASE_URL)
      .delete(`/v1/apps/${appId}/build-presets/${buildPresetId}`)
      .matchHeader('Authorization', 'Bearer test-token')
      .reply(204);

    await deleteBuildPresetCommand.action(options, undefined);

    expect(findScope.isDone()).toBe(true);
    expect(deleteScope.isDone()).toBe(true);
    expect(mockConsola.success).toHaveBeenCalledWith('Build preset deleted successfully.');
  });
});
