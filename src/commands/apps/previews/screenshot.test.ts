import { DEFAULT_API_BASE_URL } from '@/config/consts.js';
import authorizationService from '@/services/authorization-service.js';
import userConfig from '@/utils/user-config.js';
import fs from 'fs/promises';
import nock from 'nock';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import screenshotCommand from './screenshot.js';

// Mock dependencies
vi.mock('@/utils/user-config.js');
vi.mock('@/services/authorization-service.js');
vi.mock('consola');

describe('apps-previews-screenshot', () => {
  const mockUserConfig = vi.mocked(userConfig);
  const mockAuthorizationService = vi.mocked(authorizationService);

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

  it('should write the bytes of the screenshot to the path', async () => {
    const outputDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'capawesome-cli-screenshot-'));
    const outputPath = path.join(outputDirectory, 'screen.jpg');
    const screenshot = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
    try {
      const screenshotScope = nock(DEFAULT_API_BASE_URL)
        .get(`/v1/apps/${appId}/previews/${previewId}/screenshot`)
        .matchHeader('Authorization', `Bearer ${testToken}`)
        .reply(200, screenshot, { 'Content-Type': 'image/jpeg' });

      await screenshotCommand.action({ appId, previewId, path: outputPath }, undefined);

      expect(screenshotScope.isDone()).toBe(true);
      expect(await fs.readFile(outputPath)).toEqual(screenshot);
    } finally {
      await fs.rm(outputDirectory, { force: true, recursive: true });
    }
  });
});
