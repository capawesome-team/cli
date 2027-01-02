import { DEFAULT_API_BASE_URL } from '@/config/consts.js';
import authorizationService from '@/services/authorization-service.js';
import userConfig from '@/utils/user-config.js';
import consola from 'consola';
import nock from 'nock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import tapCommand from './tap.js';

// Mock dependencies
vi.mock('@/utils/user-config.js');
vi.mock('@/services/authorization-service.js');
vi.mock('consola');

describe('apps-previews-tap', () => {
  const mockUserConfig = vi.mocked(userConfig);
  const mockAuthorizationService = vi.mocked(authorizationService);
  const mockConsola = vi.mocked(consola);

  const testToken = 'test-token';
  const appId = '00000000-0000-0000-0000-000000000001';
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

  it('should exit with an error before any request when a ref and a position are both set', async () => {
    const options = { appId, previewId, ref: 'e1', x: 10 };

    const tapScope = nock(DEFAULT_API_BASE_URL).post(`/v1/apps/${appId}/previews/${previewId}/tap`).reply(204);

    await expect(tapCommand.action(options, undefined)).rejects.toThrow('Process exited with code 1');

    expect(tapScope.isDone()).toBe(false);
    expect(mockConsola.error).toHaveBeenCalledWith('You must provide either --ref or both --x and --y.');
  });

  it('should send one request when the simulator does not answer', async () => {
    const options = { appId, previewId, ref: 'e1' };

    let requestCount = 0;
    nock(DEFAULT_API_BASE_URL)
      .post(`/v1/apps/${appId}/previews/${previewId}/tap`, { ref: 'e1' })
      .times(4)
      .reply(() => {
        requestCount += 1;
        return [503, { message: 'The simulator did not answer.' }];
      });

    await expect(tapCommand.action(options, undefined)).rejects.toThrow();

    expect(requestCount).toBe(1);
  });
});
