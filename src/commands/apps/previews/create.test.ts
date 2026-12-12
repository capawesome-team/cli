import { DEFAULT_API_BASE_URL } from '@/config/consts.js';
import authorizationService from '@/services/authorization-service.js';
import userConfig from '@/utils/user-config.js';
import nock from 'nock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import createCommand from './create.js';

// Mock dependencies
vi.mock('@/utils/user-config.js');
vi.mock('@/utils/prompt.js');
vi.mock('@/services/authorization-service.js');
vi.mock('consola');

vi.mock('@/utils/environment.js', () => ({
  isInteractive: () => false,
}));

describe('apps-previews-create', () => {
  const mockUserConfig = vi.mocked(userConfig);
  const mockAuthorizationService = vi.mocked(authorizationService);

  const testToken = 'test-token';
  const appId = '00000000-0000-0000-0000-000000000001';
  const buildId = '00000000-0000-0000-0000-000000000002';
  const previewId = '00000000-0000-0000-0000-000000000003';
  const createdAppPreview = {
    id: previewId,
    appId,
    appBuildId: buildId,
    expiresAt: null,
    createdAt: '2024-01-01T00:00:00Z',
    createdBy: 'user-1',
    updatedAt: '2024-01-01T00:00:00Z',
    updatedBy: 'user-1',
  };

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
    vi.unstubAllEnvs();
    nock.cleanAll();
    vi.restoreAllMocks();
  });

  it('should send no expiresAt without expiresInDays and print the API answer plus the addresses', async () => {
    const options = { appId, buildId, json: true };

    const previewScope = nock(DEFAULT_API_BASE_URL)
      .post(`/v1/apps/${appId}/previews`, { appBuildId: buildId })
      .matchHeader('Authorization', `Bearer ${testToken}`)
      .reply(201, createdAppPreview);

    await createCommand.action(options, undefined);

    expect(previewScope.isDone()).toBe(true);
    const url = `https://${previewId}.capawesome.app`;
    const qrCodeUrl = `${DEFAULT_API_BASE_URL}/v1/qrcodes?content=${encodeURIComponent(url)}&format=png`;
    expect(console.log).toHaveBeenCalledWith(JSON.stringify({ ...createdAppPreview, qrCodeUrl, url }, null, 2));
  });

  it('should send expiresAt from expiresInDays', async () => {
    const expiresInDays = 7;
    const options = { appId, buildId, expiresInDays, json: true };

    let capturedBody: { expiresAt?: string } = {};
    nock(DEFAULT_API_BASE_URL)
      .post(`/v1/apps/${appId}/previews`, (body) => {
        capturedBody = body;
        return true;
      })
      .reply(201, createdAppPreview);

    const before = Date.now();
    await createCommand.action(options, undefined);
    const after = Date.now();

    const expiresAtMs = new Date(capturedBody.expiresAt as string).getTime();
    const millisPerDay = 24 * 60 * 60 * 1000;
    expect(expiresAtMs).toBeGreaterThanOrEqual(before + expiresInDays * millisPerDay);
    expect(expiresAtMs).toBeLessThanOrEqual(after + expiresInDays * millisPerDay);
  });

  it('should build the preview address from the configured template', async () => {
    vi.stubEnv('CAPAWESOME_WEB_PREVIEW_URL_TEMPLATE', 'https://{id}.preview.example.com');
    const options = { appId, buildId, json: true };

    nock(DEFAULT_API_BASE_URL).post(`/v1/apps/${appId}/previews`).reply(201, createdAppPreview);

    await createCommand.action(options, undefined);

    const output = JSON.parse(vi.mocked(console.log).mock.calls[0]?.[0]);
    expect(output.url).toBe(`https://${previewId}.preview.example.com`);
  });
});
