import { DEFAULT_API_BASE_URL } from '@/config/consts.js';
import authorizationService from '@/services/authorization-service.js';
import userConfig from '@/utils/user-config.js';
import consola from 'consola';
import nock from 'nock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import updateCommand from './update.js';

// Mock dependencies
vi.mock('@/utils/user-config.js');
vi.mock('@/utils/prompt.js');
vi.mock('@/services/authorization-service.js');
vi.mock('consola');

vi.mock('@/utils/environment.js', () => ({
  isInteractive: () => false,
}));

describe('apps-previews-update', () => {
  const mockUserConfig = vi.mocked(userConfig);
  const mockAuthorizationService = vi.mocked(authorizationService);
  const mockConsola = vi.mocked(consola);

  const testToken = 'test-token';
  const appId = '00000000-0000-0000-0000-000000000001';
  const buildId = '00000000-0000-0000-0000-000000000002';
  const previewId = '00000000-0000-0000-0000-000000000003';

  beforeEach(() => {
    vi.clearAllMocks();

    mockUserConfig.read.mockReturnValue({ token: testToken });
    mockAuthorizationService.hasAuthorizationToken.mockReturnValue(true);
    mockAuthorizationService.getCurrentAuthorizationToken.mockReturnValue(testToken);

    vi.spyOn(process, 'exit').mockImplementation((code?: string | number | null | undefined) => {
      throw new Error(`Process exited with code ${code}`);
    });
  });

  afterEach(() => {
    nock.cleanAll();
    vi.restoreAllMocks();
  });

  it('should send null to clear the expiration date when expires in days is an empty string', async () => {
    const options = { appId, previewId, expiresInDays: '' as const };

    const updateScope = nock(DEFAULT_API_BASE_URL)
      .patch(`/v1/apps/${appId}/previews/${previewId}`, { expiresAt: null })
      .matchHeader('Authorization', `Bearer ${testToken}`)
      .reply(200, {
        id: previewId,
        appBuildId: buildId,
        appId,
        expiresAt: null,
        jobId: null,
        osVersion: null,
        readyAt: null,
        simulatorName: null,
        createdAt: '2024-01-01T00:00:00Z',
        createdBy: 'user-1',
        updatedAt: '2024-01-01T00:00:00Z',
        updatedBy: 'user-1',
      });

    await updateCommand.action(options, undefined);

    expect(updateScope.isDone()).toBe(true);
    expect(mockConsola.success).toHaveBeenCalledWith('Preview updated successfully.');
  });

  it('should refuse expires in days without a value and accept an empty string or a number', () => {
    const schema = updateCommand.options?.schema;

    expect(schema?.safeParse({ expiresInDays: true }).success).toBe(false);
    expect(schema?.safeParse({ expiresInDays: '' }).data?.expiresInDays).toBe('');
    expect(schema?.safeParse({ expiresInDays: '7' }).data?.expiresInDays).toBe(7);
  });
});
