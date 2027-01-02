import { DEFAULT_API_BASE_URL, DEFAULT_CONSOLE_BASE_URL } from '@/config/consts.js';
import authorizationService from '@/services/authorization-service.js';
import userConfig from '@/utils/user-config.js';
import consola from 'consola';
import nock from 'nock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import createCommand from './create.js';

// Mock dependencies
vi.mock('@/utils/user-config.js');
vi.mock('@/utils/prompt.js');
vi.mock('@/utils/wait.js');
vi.mock('@/services/authorization-service.js');
vi.mock('consola');

vi.mock('@/utils/environment.js', () => ({
  isInteractive: () => false,
}));

describe('apps-previews-create', () => {
  const mockUserConfig = vi.mocked(userConfig);
  const mockAuthorizationService = vi.mocked(authorizationService);
  const mockConsola = vi.mocked(consola);

  const testToken = 'test-token';
  const appId = '00000000-0000-0000-0000-000000000001';
  const buildId = '00000000-0000-0000-0000-000000000002';
  const previewId = '00000000-0000-0000-0000-000000000003';
  const jobId = '00000000-0000-0000-0000-000000000004';
  const createdAppPreview = {
    id: previewId,
    appId,
    appBuildId: buildId,
    expiresAt: null,
    jobId: null,
    osVersion: null,
    readyAt: null,
    simulatorName: null,
    createdAt: '2024-01-01T00:00:00Z',
    createdBy: 'user-1',
    updatedAt: '2024-01-01T00:00:00Z',
    updatedBy: 'user-1',
  };
  const createdNativeAppPreview = { ...createdAppPreview, jobId, osVersion: '17', simulatorName: 'Example Phone' };
  const appPreviewPath = `/v1/apps/${appId}/previews/${previewId}`;
  const appPreviewQuery = { relations: 'appBuild,appBuild.appBuildArtifact,job' };
  const webUrl = `${DEFAULT_CONSOLE_BASE_URL}/apps/${appId}/previews/${previewId}`;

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

  it('should refuse expires in days without a value and accept a number', () => {
    const schema = createCommand.options?.schema;

    expect(schema?.safeParse({ expiresInDays: true }).success).toBe(false);
    expect(schema?.safeParse({ expiresInDays: '7' }).data?.expiresInDays).toBe(7);
  });

  it('should wait until an Android or iOS preview is active and print it with its Console page', async () => {
    const options = { appId, buildId, json: true, osVersion: '17' };
    const activeAppPreview = {
      ...createdNativeAppPreview,
      job: { id: jobId, status: 'in_progress' },
      readyAt: '2024-01-01T00:01:00Z',
    };

    const createScope = nock(DEFAULT_API_BASE_URL)
      .post(`/v1/apps/${appId}/previews`, { appBuildId: buildId, osVersion: '17' })
      .reply(201, createdNativeAppPreview);
    const readScope = nock(DEFAULT_API_BASE_URL)
      .get(appPreviewPath)
      .query(appPreviewQuery)
      .reply(200, { ...createdNativeAppPreview, job: { id: jobId, status: 'queued' } })
      .get(appPreviewPath)
      .query(appPreviewQuery)
      .reply(200, { ...createdNativeAppPreview, job: { id: jobId, status: 'in_progress' } })
      .get(appPreviewPath)
      .query(appPreviewQuery)
      .reply(200, activeAppPreview);

    await createCommand.action(options, undefined);

    expect(createScope.isDone()).toBe(true);
    expect(readScope.isDone()).toBe(true);
    expect(mockConsola.info).toHaveBeenCalledWith(`Preview ID: ${previewId}`);
    expect(mockConsola.start).toHaveBeenCalledWith('Waiting for preview to start (status: queued)...');
    expect(mockConsola.start).toHaveBeenCalledWith('Waiting for preview to start (status: starting)...');
    expect(console.log).toHaveBeenCalledWith(JSON.stringify({ ...activeAppPreview, webUrl }, null, 2));
  });

  it('should exit with an error when an Android or iOS preview fails before it is active', async () => {
    const options = { appId, buildId };

    nock(DEFAULT_API_BASE_URL).post(`/v1/apps/${appId}/previews`).reply(201, createdNativeAppPreview);
    nock(DEFAULT_API_BASE_URL)
      .get(appPreviewPath)
      .query(appPreviewQuery)
      .reply(200, { ...createdNativeAppPreview, job: { id: jobId, status: 'failed' } });

    await expect(createCommand.action(options, undefined)).rejects.toThrow('Process exited with code 1');

    expect(mockConsola.error).toHaveBeenCalledWith('Preview did not start (status: failed).');
  });

  it('should not wait for an Android or iOS preview with detached', async () => {
    const options = { appId, buildId, detached: true, json: true };

    nock(DEFAULT_API_BASE_URL).post(`/v1/apps/${appId}/previews`).reply(201, createdNativeAppPreview);
    const readScope = nock(DEFAULT_API_BASE_URL).get(appPreviewPath).query(true).reply(200, createdNativeAppPreview);

    await createCommand.action(options, undefined);

    expect(readScope.isDone()).toBe(false);
    expect(mockConsola.success).not.toHaveBeenCalled();
    expect(console.log).toHaveBeenCalledWith(JSON.stringify({ ...createdNativeAppPreview, webUrl }, null, 2));
  });
});
