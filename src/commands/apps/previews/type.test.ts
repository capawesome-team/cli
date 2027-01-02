import { DEFAULT_API_BASE_URL } from '@/config/consts.js';
import authorizationService from '@/services/authorization-service.js';
import userConfig from '@/utils/user-config.js';
import consola from 'consola';
import nock from 'nock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import typeCommand from './type.js';

// Mock dependencies
vi.mock('@/utils/user-config.js');
vi.mock('@/services/authorization-service.js');
vi.mock('consola');

describe('apps-previews-type', () => {
  const mockUserConfig = vi.mocked(userConfig);
  const mockAuthorizationService = vi.mocked(authorizationService);
  const mockConsola = vi.mocked(consola);

  const testToken = 'test-token';
  const appId = '00000000-0000-0000-0000-000000000001';
  const previewId = '00000000-0000-0000-0000-000000000003';
  const typePath = `/v1/apps/${appId}/previews/${previewId}/type`;

  beforeEach(() => {
    vi.clearAllMocks();

    mockUserConfig.read.mockReturnValue({ token: testToken });
    mockAuthorizationService.hasAuthorizationToken.mockReturnValue(true);
    mockAuthorizationService.getCurrentAuthorizationToken.mockReturnValue(testToken);

    vi.spyOn(process, 'exit').mockImplementation((code?: string | number | null | undefined) => {
      throw new Error(`Process exited with code ${code}`);
    });
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    nock.cleanAll();
    vi.restoreAllMocks();
  });

  it('should exit with an error before any request when a text and a key are both set', async () => {
    const options = { appId, previewId, key: 'enter' as const, text: 'hello' };

    const typeScope = nock(DEFAULT_API_BASE_URL).post(typePath).reply(204);

    await expect(typeCommand.action(options, undefined)).rejects.toThrow('Process exited with code 1');

    expect(typeScope.isDone()).toBe(false);
    expect(mockConsola.error).toHaveBeenCalledWith('You must provide either --text or --key.');
  });

  it('should type the text without printing it', async () => {
    const text = 'example-password-123';
    const options = { appId, previewId, text };

    const typeScope = nock(DEFAULT_API_BASE_URL)
      .post(typePath, { text })
      .matchHeader('Authorization', `Bearer ${testToken}`)
      .reply(204);

    await typeCommand.action(options, undefined);

    expect(typeScope.isDone()).toBe(true);
    expect(mockConsola.success).toHaveBeenCalledWith('Text typed successfully.');
    const printedLines = [
      mockConsola.info,
      mockConsola.log,
      mockConsola.start,
      mockConsola.success,
      vi.mocked(console.log),
    ].flatMap((print) => print.mock.calls);
    expect(JSON.stringify(printedLines)).not.toContain(text);
  });
});
