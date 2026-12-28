import { DEFAULT_API_BASE_URL, DEFAULT_CONSOLE_BASE_URL } from '@/config/consts.js';
import authorizationService from '@/services/authorization-service.js';
import userConfig from '@/utils/user-config.js';
import consola from 'consola';
import fs from 'fs/promises';
import nock from 'nock';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import createCommand from './create.js';

// Mock dependencies
vi.mock('@/utils/user-config.js');
vi.mock('@/utils/prompt.js');
vi.mock('@/services/authorization-service.js');
vi.mock('@/utils/job.js');
vi.mock('consola');

vi.mock('@/utils/environment.js', () => ({
  isInteractive: () => false,
}));

describe('apps-builds-create', () => {
  const mockUserConfig = vi.mocked(userConfig);
  const mockAuthorizationService = vi.mocked(authorizationService);
  const mockConsola = vi.mocked(consola);

  const testToken = 'test-token';
  const appId = '00000000-0000-0000-0000-000000000001';
  const buildId = '00000000-0000-0000-0000-000000000002';
  const validAppId = '11111111-1111-4111-8111-111111111111';
  const shareId = 'share-abc';
  const previewId = '00000000-0000-0000-0000-000000000003';

  beforeEach(async () => {
    vi.clearAllMocks();

    mockUserConfig.read.mockReturnValue({ token: testToken });
    mockAuthorizationService.hasAuthorizationToken.mockReturnValue(true);
    mockAuthorizationService.getCurrentAuthorizationToken.mockReturnValue(testToken);

    // Mock waitForJobCompletion to resolve immediately as succeeded
    const jobUtils = await import('@/utils/job.js');
    vi.mocked(jobUtils.waitForJobCompletion).mockResolvedValue({
      id: 'job-1',
      status: 'succeeded',
      createdAt: '2024-01-01T00:00:00Z',
    });

    vi.spyOn(process, 'exit').mockImplementation((code?: string | number | null | undefined) => {
      throw new Error(`Process exited with code ${code}`);
    });
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    nock.cleanAll();
    vi.restoreAllMocks();
  });

  it('should create a share and merge it into the JSON output', async () => {
    const options = { appId, platform: 'web' as const, gitRef: 'main', share: true, json: true };

    const buildScope = nock(DEFAULT_API_BASE_URL)
      .post(`/v1/apps/${appId}/builds`)
      .matchHeader('Authorization', `Bearer ${testToken}`)
      .reply(201, { id: buildId, jobId: 'job-1', numberAsString: '42' });

    const findScope = nock(DEFAULT_API_BASE_URL)
      .get(`/v1/apps/${appId}/builds/${buildId}`)
      .query({ relations: 'appBuildArtifacts' })
      .reply(200, { id: buildId, appBuildArtifacts: [] });

    const shareScope = nock(DEFAULT_API_BASE_URL)
      .post(`/v1/apps/${appId}/builds/${buildId}/shares`, {})
      .matchHeader('Authorization', `Bearer ${testToken}`)
      .reply(201, {
        id: shareId,
        appBuildId: buildId,
        description: null,
        expiresAt: null,
        createdAt: '2024-01-01T00:00:00Z',
        updatedAt: '2024-01-01T00:00:00Z',
      });

    await createCommand.action(options, undefined);

    expect(buildScope.isDone()).toBe(true);
    expect(findScope.isDone()).toBe(true);
    expect(shareScope.isDone()).toBe(true);

    const webUrl = `${DEFAULT_CONSOLE_BASE_URL}/app-build-shares/${shareId}`;
    const qrCodeUrl = `${DEFAULT_API_BASE_URL}/v1/qrcodes?content=${encodeURIComponent(webUrl)}&format=png`;
    expect(console.log).toHaveBeenCalledWith(
      JSON.stringify(
        {
          id: buildId,
          numberAsString: '42',
          appBuildShare: { id: shareId, qrCodeUrl, webUrl, expiresAt: null },
        },
        null,
        2,
      ),
    );
  });

  it('should create a preview and add it to the JSON output', async () => {
    const options = { appId, platform: 'web' as const, gitRef: 'main', preview: true, json: true };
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

    nock(DEFAULT_API_BASE_URL)
      .post(`/v1/apps/${appId}/builds`)
      .reply(201, { id: buildId, jobId: 'job-1', numberAsString: '42' });
    nock(DEFAULT_API_BASE_URL)
      .get(`/v1/apps/${appId}/builds/${buildId}`)
      .query({ relations: 'appBuildArtifacts' })
      .reply(200, { id: buildId, appBuildArtifacts: [] });
    const previewScope = nock(DEFAULT_API_BASE_URL)
      .post(`/v1/apps/${appId}/previews`, { appBuildId: buildId })
      .matchHeader('Authorization', `Bearer ${testToken}`)
      .reply(201, createdAppPreview);

    await createCommand.action(options, undefined);

    expect(previewScope.isDone()).toBe(true);
    const url = `https://${previewId}.capawesome.app`;
    const qrCodeUrl = `${DEFAULT_API_BASE_URL}/v1/qrcodes?content=${encodeURIComponent(url)}&format=png`;
    expect(console.log).toHaveBeenCalledWith(
      JSON.stringify(
        {
          id: buildId,
          numberAsString: '42',
          appPreview: { ...createdAppPreview, qrCodeUrl, url },
        },
        null,
        2,
      ),
    );
  });

  it('should reject --preview for a platform other than web', async () => {
    const options = { appId, platform: 'android' as const, gitRef: 'main', preview: true };

    const buildScope = nock(DEFAULT_API_BASE_URL)
      .post(`/v1/apps/${appId}/builds`)
      .reply(201, { id: buildId, jobId: 'job-1', numberAsString: '42' });

    await expect(createCommand.action(options, undefined)).rejects.toThrow('Process exited with code 1');

    expect(mockConsola.error).toHaveBeenCalledWith('The --preview flag can only be used with web builds.');
    expect(buildScope.isDone()).toBe(false);
  });

  it('should reject --preview combined with --detached', async () => {
    const options = { appId, platform: 'web' as const, gitRef: 'main', preview: true, detached: true };

    await expect(createCommand.action(options, undefined)).rejects.toThrow('Process exited with code 1');

    expect(mockConsola.error).toHaveBeenCalledWith(
      'The --detached flag cannot be used with --preview. A preview requires waiting for completion.',
    );
  });

  it('should reject --preview-expires-in-days without --preview', async () => {
    const options = { appId, platform: 'web' as const, gitRef: 'main', previewExpiresInDays: 7 };

    await expect(createCommand.action(options, undefined)).rejects.toThrow('Process exited with code 1');

    expect(mockConsola.error).toHaveBeenCalledWith('The --preview-expires-in-days flag requires --preview.');
  });

  it('should download the app artifact of an iOS simulator build with --app', async () => {
    const outputDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'capawesome-cli-create-'));
    const outputPath = path.join(outputDirectory, 'simulator.app.zip');
    const artifactId = 'artifact-1';
    const artifactContent = 'zipped app bundle';
    const options = { appId, platform: 'ios' as const, type: 'simulator', gitRef: 'main', app: outputPath };

    const buildScope = nock(DEFAULT_API_BASE_URL)
      .post(`/v1/apps/${appId}/builds`, (body) => body.platform === 'ios' && body.type === 'simulator')
      .reply(201, { id: buildId, jobId: 'job-1', numberAsString: '42' });
    const findScope = nock(DEFAULT_API_BASE_URL)
      .get(`/v1/apps/${appId}/builds/${buildId}`)
      .query({ relations: 'appBuildArtifacts' })
      .reply(200, {
        id: buildId,
        appBuildArtifacts: [
          { id: 'artifact-0', status: 'ready', type: 'xcarchive' },
          { formFactor: 'mobile', id: artifactId, status: 'ready', type: 'app' },
        ],
      });
    const downloadScope = nock(DEFAULT_API_BASE_URL)
      .get(`/v1/apps/${appId}/builds/${buildId}/artifacts/${artifactId}/download`)
      .reply(200, artifactContent);

    try {
      await createCommand.action(options, undefined);

      expect(buildScope.isDone()).toBe(true);
      expect(findScope.isDone()).toBe(true);
      expect(downloadScope.isDone()).toBe(true);
      expect(await fs.readFile(outputPath, 'utf-8')).toBe(artifactContent);
      expect(mockConsola.success).toHaveBeenCalledWith(`APP downloaded successfully: ${outputPath}`);
    } finally {
      await fs.rm(outputDirectory, { force: true, recursive: true });
    }
  });

  it('should reject --share combined with --detached', async () => {
    const options = { appId, platform: 'web' as const, gitRef: 'main', share: true, detached: true };

    await expect(createCommand.action(options, undefined)).rejects.toThrow('Process exited with code 1');

    expect(mockConsola.error).toHaveBeenCalledWith(
      'The --detached flag cannot be used with --share. Sharing requires waiting for completion.',
    );
  });

  it('should reject --share-description without --share', async () => {
    const options = { appId, platform: 'web' as const, gitRef: 'main', shareDescription: 'What to test' };

    await expect(createCommand.action(options, undefined)).rejects.toThrow('Process exited with code 1');

    expect(mockConsola.error).toHaveBeenCalledWith(
      'The --share-description and --share-expires-in-days flags require --share.',
    );
  });

  it('should reject --share-expires-in-days without --share', async () => {
    const options = { appId, platform: 'web' as const, gitRef: 'main', shareExpiresInDays: 7 };

    await expect(createCommand.action(options, undefined)).rejects.toThrow('Process exited with code 1');

    expect(mockConsola.error).toHaveBeenCalledWith(
      'The --share-description and --share-expires-in-days flags require --share.',
    );
  });

  it('should reject --configuration combined with a platform that does not support it', async () => {
    const options = { appId, platform: 'web' as const, gitRef: 'main', configuration: 'production' };

    await expect(createCommand.action(options, undefined)).rejects.toThrow('Process exited with code 1');

    expect(mockConsola.error).toHaveBeenCalledWith(
      'The --configuration flag can only be used with the android and ios platforms.',
    );
  });

  it.each(['android', 'ios'] as const)('should accept --configuration with the %s platform', async (platform) => {
    const options = { appId, platform, gitRef: 'main', configuration: 'production', detached: true };

    const buildScope = nock(DEFAULT_API_BASE_URL)
      .post(`/v1/apps/${appId}/builds`, (body) => body.appConfigurationName === 'production')
      .matchHeader('Authorization', `Bearer ${testToken}`)
      .reply(201, { id: buildId, jobId: 'job-1', numberAsString: '42' });

    await createCommand.action(options, undefined);

    expect(buildScope.isDone()).toBe(true);
    expect(mockConsola.error).not.toHaveBeenCalled();
  });

  it('should send the channels as appChannelNames', async () => {
    const options = { appId, platform: 'web' as const, gitRef: 'main', channel: ['beta', 'alpha'], detached: true };

    const buildScope = nock(DEFAULT_API_BASE_URL)
      .post(
        `/v1/apps/${appId}/builds`,
        (body) => JSON.stringify(body.appChannelNames) === JSON.stringify(['beta', 'alpha']),
      )
      .matchHeader('Authorization', `Bearer ${testToken}`)
      .reply(201, { id: buildId, jobId: 'job-1', numberAsString: '42' });

    await createCommand.action(options, undefined);

    expect(buildScope.isDone()).toBe(true);
    expect(mockConsola.error).not.toHaveBeenCalled();
  });

  it('should split comma-separated channels into separate appChannelNames', async () => {
    const options = { appId, platform: 'web' as const, gitRef: 'main', channel: ['beta, alpha'], detached: true };

    const buildScope = nock(DEFAULT_API_BASE_URL)
      .post(
        `/v1/apps/${appId}/builds`,
        (body) => JSON.stringify(body.appChannelNames) === JSON.stringify(['beta', 'alpha']),
      )
      .matchHeader('Authorization', `Bearer ${testToken}`)
      .reply(201, { id: buildId, jobId: 'job-1', numberAsString: '42' });

    await createCommand.action(options, undefined);

    expect(buildScope.isDone()).toBe(true);
    expect(mockConsola.error).not.toHaveBeenCalled();
  });

  it('should not send an empty environment', async () => {
    const options = createCommand.options!.schema.parse({
      appId: validAppId,
      platform: 'web',
      gitRef: 'main',
      environment: '',
      detached: true,
    });

    const buildScope = nock(DEFAULT_API_BASE_URL)
      .post(`/v1/apps/${validAppId}/builds`, (body) => !('appEnvironmentName' in body))
      .matchHeader('Authorization', `Bearer ${testToken}`)
      .reply(201, { id: buildId, jobId: 'job-1', numberAsString: '42' });

    await createCommand.action(options, undefined);

    expect(buildScope.isDone()).toBe(true);
    expect(mockConsola.error).not.toHaveBeenCalled();
  });

  it('should accept --channel combined with --detached', async () => {
    const options = { appId, platform: 'web' as const, gitRef: 'main', channel: ['beta'], detached: true };

    const buildScope = nock(DEFAULT_API_BASE_URL)
      .post(`/v1/apps/${appId}/builds`)
      .matchHeader('Authorization', `Bearer ${testToken}`)
      .reply(201, { id: buildId, jobId: 'job-1', numberAsString: '42' });

    await createCommand.action(options, undefined);

    expect(buildScope.isDone()).toBe(true);
    expect(mockConsola.error).not.toHaveBeenCalled();
  });

  it('should reject --detached combined with --destination', async () => {
    const options = { appId, platform: 'ios' as const, gitRef: 'main', destination: 'testflight', detached: true };

    await expect(createCommand.action(options, undefined)).rejects.toThrow('Process exited with code 1');

    expect(mockConsola.error).toHaveBeenCalledWith('The --detached flag cannot be used with the --destination flag.');
  });

  it('should reject release notes without --destination', async () => {
    const options = { appId, platform: 'android' as const, gitRef: 'main', releaseNotes: 'Bug fixes' };

    await expect(createCommand.action(options, undefined)).rejects.toThrow('Process exited with code 1');

    expect(mockConsola.error).toHaveBeenCalledWith(
      'The --release-notes, --release-notes-file, and --release-notes-locale flags require --destination.',
    );
  });

  it('should send the release notes with the deployment to the destination', async () => {
    const options = {
      appId,
      platform: 'android' as const,
      gitRef: 'main',
      destination: 'Google Play',
      releaseNotes: 'Bug fixes',
      releaseNotesLocale: ['de-DE=Fehlerbehebungen'],
    };

    const buildScope = nock(DEFAULT_API_BASE_URL)
      .post(`/v1/apps/${appId}/builds`)
      .reply(201, { id: buildId, jobId: 'job-1', numberAsString: '42' });
    const findScope = nock(DEFAULT_API_BASE_URL)
      .get(`/v1/apps/${appId}/builds/${buildId}`)
      .query({ relations: 'appBuildArtifacts' })
      .reply(200, { id: buildId, appBuildArtifacts: [] });
    const deploymentBuildScope = nock(DEFAULT_API_BASE_URL)
      .get(`/v1/apps/${appId}/builds/${buildId}`)
      .reply(200, { id: buildId, platform: 'android' });
    const deploymentScope = nock(DEFAULT_API_BASE_URL)
      .post(`/v1/apps/${appId}/deployments`, {
        appId,
        appBuildId: buildId,
        appDestinationName: 'Google Play',
        releaseNotes: { default: 'Bug fixes', 'de-DE': 'Fehlerbehebungen' },
      })
      .matchHeader('Authorization', `Bearer ${testToken}`)
      .reply(201, { id: 'deployment-1', jobId: 'job-2' });

    await createCommand.action(options, undefined);

    expect(buildScope.isDone()).toBe(true);
    expect(findScope.isDone()).toBe(true);
    expect(deploymentBuildScope.isDone()).toBe(true);
    expect(deploymentScope.isDone()).toBe(true);
  });

  describe('with --preset', () => {
    const appBuildPreset = {
      id: 'build-preset-1',
      appId,
      name: 'Production',
      platform: 'ios',
      gitRef: 'main',
      buildType: 'app-store',
      buildStack: 'macos-tahoe',
      appCertificateId: 'certificate-1',
      appChannelIds: [],
      appConfigurationId: 'configuration-1',
      appDestination: null,
      appDestinationId: null,
      appEnvironmentId: 'environment-1',
    };

    it('should send the name of a flag instead of the id of the build preset', async () => {
      const options = {
        appId,
        platform: 'ios' as const,
        preset: 'Production',
        gitRef: 'develop',
        environment: 'staging',
        detached: true,
      };

      const presetScope = nock(DEFAULT_API_BASE_URL)
        .get(`/v1/apps/${appId}/build-presets`)
        .query({ name: 'Production', platform: 'ios', relations: 'appDestination' })
        .reply(200, [appBuildPreset]);
      const buildScope = nock(DEFAULT_API_BASE_URL)
        .post(
          `/v1/apps/${appId}/builds`,
          (body) => body.gitRef === 'develop' && body.appEnvironmentName === 'staging' && !('appEnvironmentId' in body),
        )
        .reply(201, { id: buildId, jobId: 'job-1', numberAsString: '42' });

      await createCommand.action(options, undefined);

      expect(presetScope.isDone()).toBe(true);
      expect(buildScope.isDone()).toBe(true);
    });

    it('should send the values and the ids of the build preset', async () => {
      const options = { appId, platform: 'ios' as const, preset: 'Production', detached: true };

      const presetScope = nock(DEFAULT_API_BASE_URL)
        .get(`/v1/apps/${appId}/build-presets`)
        .query({ name: 'Production', platform: 'ios', relations: 'appDestination' })
        .reply(200, [appBuildPreset]);
      const buildScope = nock(DEFAULT_API_BASE_URL)
        .post(`/v1/apps/${appId}/builds`, {
          appCertificateId: 'certificate-1',
          appChannelIds: [],
          appConfigurationId: 'configuration-1',
          appEnvironmentId: 'environment-1',
          gitRef: 'main',
          platform: 'ios',
          stack: 'macos-tahoe',
          type: 'app-store',
        })
        .reply(201, { id: buildId, jobId: 'job-1', numberAsString: '42' });

      await createCommand.action(options, undefined);

      expect(presetScope.isDone()).toBe(true);
      expect(buildScope.isDone()).toBe(true);
    });

    it('should create no build when the destination of the build preset was deleted', async () => {
      const options = { appId, platform: 'ios' as const, preset: 'Production' };

      nock(DEFAULT_API_BASE_URL)
        .get(`/v1/apps/${appId}/build-presets`)
        .query({ name: 'Production', platform: 'ios', relations: 'appDestination' })
        .reply(200, [{ ...appBuildPreset, appDestinationId: 'destination-1' }]);
      const buildScope = nock(DEFAULT_API_BASE_URL).post(`/v1/apps/${appId}/builds`).reply(201, {});

      await expect(createCommand.action(options, undefined)).rejects.toThrow('Process exited with code 1');

      expect(mockConsola.error).toHaveBeenCalledWith('Destination not found.');
      expect(buildScope.isDone()).toBe(false);
    });
  });

  it('should parse a single channel into an array', () => {
    const schema = createCommand.options?.schema;

    const result = schema?.safeParse({
      appId: validAppId,
      platform: 'web',
      gitRef: 'main',
      channel: ['beta'],
    });
    expect(result?.success).toBe(true);
    expect(result?.data?.channel).toEqual(['beta']);
  });

  it('should reject a non-positive shareExpiresInDays value', () => {
    const schema = createCommand.options?.schema;

    for (const shareExpiresInDays of [0, -1]) {
      const result = schema?.safeParse({
        appId: validAppId,
        platform: 'web',
        gitRef: 'main',
        share: true,
        shareExpiresInDays,
      });
      expect(result?.success).toBe(false);
      expect(result?.error?.issues[0]?.message).toBe('Expires in days must be a positive integer.');
    }
  });

  it('should accept a positive shareExpiresInDays value', () => {
    const schema = createCommand.options?.schema;

    const result = schema?.safeParse({
      appId: validAppId,
      platform: 'web',
      gitRef: 'main',
      share: true,
      shareExpiresInDays: 7,
    });
    expect(result?.success).toBe(true);
    expect(result?.data?.shareExpiresInDays).toBe(7);
  });
});
