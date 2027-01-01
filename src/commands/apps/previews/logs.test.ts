import { DEFAULT_API_BASE_URL } from '@/config/consts.js';
import authorizationService from '@/services/authorization-service.js';
import userConfig from '@/utils/user-config.js';
import consola from 'consola';
import nock from 'nock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import logsCommand from './logs.js';

// Mock dependencies
vi.mock('@/utils/user-config.js');
vi.mock('@/utils/prompt.js');
vi.mock('@/utils/wait.js');
vi.mock('@/services/authorization-service.js');
vi.mock('consola');

vi.mock('@/utils/environment.js', () => ({
  isInteractive: () => false,
}));

describe('apps-previews-logs', () => {
  const mockUserConfig = vi.mocked(userConfig);
  const mockAuthorizationService = vi.mocked(authorizationService);
  const mockConsola = vi.mocked(consola);

  const testToken = 'test-token';
  const appId = '00000000-0000-0000-0000-000000000001';
  const buildId = '00000000-0000-0000-0000-000000000002';
  const previewId = '00000000-0000-0000-0000-000000000003';
  const jobId = '00000000-0000-0000-0000-000000000004';
  const appPreview = {
    id: previewId,
    appId,
    appBuildId: buildId,
    expiresAt: null,
    jobId,
    osVersion: '17',
    readyAt: '2024-01-01T00:01:00Z',
    simulatorName: 'Example Phone',
    createdAt: '2024-01-01T00:00:00Z',
    createdBy: 'user-1',
    updatedAt: '2024-01-01T00:00:00Z',
    updatedBy: 'user-1',
  };
  const firstJobLog = { jobId, number: 1, payload: 'line 1' };
  const secondJobLog = { jobId, number: 2, payload: 'line 2' };
  const runningJob = { id: jobId, status: 'in_progress', jobLogs: [firstJobLog] };
  const finishedJob = {
    ...runningJob,
    status: 'succeeded',
    finishedAt: '2024-01-01T00:30:00Z',
    jobLogs: [firstJobLog, secondJobLog],
  };
  const appPreviewPath = `/v1/apps/${appId}/previews/${previewId}`;
  const appPreviewWithJobLogsQuery = { relations: 'job,job.jobLogs' };

  beforeEach(() => {
    vi.clearAllMocks();
    // A request that is not mocked fails instead of leaving the machine, so a command that reads once more fails its test.
    nock.disableNetConnect();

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
    nock.enableNetConnect();
    vi.restoreAllMocks();
  });

  it('should print the log of a preview that is over and end', async () => {
    const options = { appId, previewId };

    const readScope = nock(DEFAULT_API_BASE_URL)
      .get(appPreviewPath)
      .matchHeader('Authorization', `Bearer ${testToken}`)
      .reply(200, appPreview)
      .get(appPreviewPath)
      .query(appPreviewWithJobLogsQuery)
      .reply(200, { ...appPreview, job: finishedJob });

    await logsCommand.action(options, undefined);

    expect(readScope.isDone()).toBe(true);
    expect(vi.mocked(console.log).mock.calls).toEqual([['line 1'], ['line 2']]);
  });

  it('should print each new line of a running preview once until it is over', async () => {
    const options = { appId, previewId };

    const readScope = nock(DEFAULT_API_BASE_URL)
      .get(appPreviewPath)
      .reply(200, appPreview)
      .get(appPreviewPath)
      .query(appPreviewWithJobLogsQuery)
      .reply(200, { ...appPreview, job: runningJob })
      .get(appPreviewPath)
      .query(appPreviewWithJobLogsQuery)
      .reply(200, { ...appPreview, job: finishedJob });

    await logsCommand.action(options, undefined);

    expect(readScope.isDone()).toBe(true);
    expect(vi.mocked(console.log).mock.calls).toEqual([['line 1'], ['line 2']]);
  });

  it('should end for a preview whose job is rejected', async () => {
    const options = { appId, previewId };

    const readScope = nock(DEFAULT_API_BASE_URL)
      .get(appPreviewPath)
      .reply(200, appPreview)
      .get(appPreviewPath)
      .query(appPreviewWithJobLogsQuery)
      .reply(200, { ...appPreview, job: { id: jobId, status: 'rejected', jobLogs: [] } });

    await logsCommand.action(options, undefined);

    expect(readScope.isDone()).toBe(true);
  });

  it('should exit with an error for a web preview', async () => {
    const options = { appId, previewId };

    nock(DEFAULT_API_BASE_URL)
      .get(appPreviewPath)
      .reply(200, { ...appPreview, jobId: null, osVersion: null, readyAt: null, simulatorName: null });

    await expect(logsCommand.action(options, undefined)).rejects.toThrow('Process exited with code 1');

    expect(mockConsola.error).toHaveBeenCalledWith(
      'A web preview has no logs. Only a preview of an Android or iOS build has logs.',
    );
  });
});
