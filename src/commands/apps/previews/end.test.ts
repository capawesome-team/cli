import { DEFAULT_API_BASE_URL } from '@/config/consts.js';
import authorizationService from '@/services/authorization-service.js';
import { prompt } from '@/utils/prompt.js';
import userConfig from '@/utils/user-config.js';
import consola from 'consola';
import nock from 'nock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import endCommand from './end.js';

// Mock dependencies
vi.mock('@/utils/user-config.js');
vi.mock('@/utils/prompt.js');
vi.mock('@/services/authorization-service.js');
vi.mock('consola');

vi.mock('@/utils/environment.js', () => ({
  isInteractive: () => true,
}));

describe('apps-previews-end', () => {
  const mockUserConfig = vi.mocked(userConfig);
  const mockAuthorizationService = vi.mocked(authorizationService);
  const mockPrompt = vi.mocked(prompt);
  const mockConsola = vi.mocked(consola);

  const testToken = 'test-token';
  const appId = '00000000-0000-0000-0000-000000000001';
  const previewId = '00000000-0000-0000-0000-000000000003';
  const confirmationQuestion = 'Are you sure you want to end this preview? The link will stop working.';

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

  it('should end the preview without a question when --yes is set', async () => {
    const options = { appId, previewId, yes: true };

    const endScope = nock(DEFAULT_API_BASE_URL)
      .post(`/v1/apps/${appId}/previews/${previewId}/end`)
      .matchHeader('Authorization', `Bearer ${testToken}`)
      .reply(204);

    await endCommand.action(options, undefined);

    expect(endScope.isDone()).toBe(true);
    expect(mockPrompt).not.toHaveBeenCalled();
    expect(mockConsola.success).toHaveBeenCalledWith('Preview ended successfully.');
  });

  it('should ask before it ends the preview in a terminal', async () => {
    const options = { appId, previewId };
    mockPrompt.mockResolvedValueOnce(true);

    const endScope = nock(DEFAULT_API_BASE_URL).post(`/v1/apps/${appId}/previews/${previewId}/end`).reply(204);

    await endCommand.action(options, undefined);

    expect(mockPrompt).toHaveBeenCalledWith(confirmationQuestion, { type: 'confirm' });
    expect(endScope.isDone()).toBe(true);
    expect(mockConsola.success).toHaveBeenCalledWith('Preview ended successfully.');
  });

  it('should not end the preview when the answer is no', async () => {
    const options = { appId, previewId };
    mockPrompt.mockResolvedValueOnce(false);

    const endScope = nock(DEFAULT_API_BASE_URL).post(`/v1/apps/${appId}/previews/${previewId}/end`).reply(204);

    await endCommand.action(options, undefined);

    expect(mockPrompt).toHaveBeenCalledWith(confirmationQuestion, { type: 'confirm' });
    expect(endScope.isDone()).toBe(false);
    expect(mockConsola.success).not.toHaveBeenCalled();
  });
});
