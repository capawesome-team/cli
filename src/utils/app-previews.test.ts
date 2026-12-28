import { AppBuildArtifactDto, AppBuildDto } from '@/types/app-build.js';
import { AppPreviewDto } from '@/types/app-preview.js';
import { JobDto } from '@/types/job.js';
import { describe, expect, it } from 'vitest';
import { appPreviewCoordinateOption, resolveAppPreviewStatus } from './app-previews.js';

const oneMinuteAgo = () => new Date(Date.now() - 60_000).toISOString();
const inOneMinute = () => new Date(Date.now() + 60_000).toISOString();

const createAppPreview = (options: {
  appBuildArtifact: Pick<AppBuildArtifactDto, 'expiresAt'> | null;
  expiresAt: string | null;
  job?: Pick<JobDto, 'status'>;
  readyAt?: string | null;
}): AppPreviewDto => ({
  id: 'preview-1',
  appBuild: {
    id: 'build-1',
    appBuildArtifact:
      options.appBuildArtifact && ({ id: 'artifact-1', ...options.appBuildArtifact } as AppBuildArtifactDto),
  } as AppBuildDto,
  appBuildId: 'build-1',
  appId: 'app-1',
  expiresAt: options.expiresAt,
  job: options.job && ({ id: 'job-1', ...options.job } as JobDto),
  jobId: options.job ? 'job-1' : null,
  osVersion: null,
  readyAt: options.readyAt ?? null,
  simulatorName: null,
  createdAt: '2024-01-01T00:00:00Z',
  createdBy: 'user-1',
  updatedAt: '2024-01-01T00:00:00Z',
  updatedBy: 'user-1',
});

describe('appPreviewCoordinateOption', () => {
  it('should refuse a bare flag and an empty or blank value and accept a whole number', () => {
    for (const value of [true, '', '  ']) {
      expect(appPreviewCoordinateOption.safeParse(value).success).toBe(false);
    }
    expect(appPreviewCoordinateOption.safeParse('10').data).toBe(10);
  });
});

describe('resolveAppPreviewStatus', () => {
  it('should return active when the preview has no end and the artifact has not expired', () => {
    const appPreview = createAppPreview({ appBuildArtifact: { expiresAt: inOneMinute() }, expiresAt: null });

    expect(resolveAppPreviewStatus(appPreview)).toBe('active');
  });

  it('should return ended when the end of the preview has passed', () => {
    const appPreview = createAppPreview({ appBuildArtifact: { expiresAt: inOneMinute() }, expiresAt: oneMinuteAgo() });

    expect(resolveAppPreviewStatus(appPreview)).toBe('ended');
  });

  it('should return ended when the artifact has expired before the preview', () => {
    const appPreview = createAppPreview({ appBuildArtifact: { expiresAt: oneMinuteAgo() }, expiresAt: inOneMinute() });

    expect(resolveAppPreviewStatus(appPreview)).toBe('ended');
  });

  it('should return ended when the artifact is gone', () => {
    const appPreview = createAppPreview({ appBuildArtifact: null, expiresAt: null });

    expect(resolveAppPreviewStatus(appPreview)).toBe('ended');
  });

  it('should return starting while the job runs and the simulator is not ready', () => {
    const appPreview = createAppPreview({
      appBuildArtifact: null,
      expiresAt: null,
      job: { status: 'in_progress' },
      readyAt: null,
    });

    expect(resolveAppPreviewStatus(appPreview)).toBe('starting');
  });

  it('should return active while the job runs and the simulator is ready', () => {
    const appPreview = createAppPreview({
      appBuildArtifact: null,
      expiresAt: null,
      job: { status: 'in_progress' },
      readyAt: oneMinuteAgo(),
    });

    expect(resolveAppPreviewStatus(appPreview)).toBe('active');
  });

  it('should return ended when the job succeeded', () => {
    const appPreview = createAppPreview({
      appBuildArtifact: null,
      expiresAt: null,
      job: { status: 'succeeded' },
      readyAt: oneMinuteAgo(),
    });

    expect(resolveAppPreviewStatus(appPreview)).toBe('ended');
  });

  it('should return the status of the job when the job neither runs nor succeeded', () => {
    const appPreview = createAppPreview({ appBuildArtifact: null, expiresAt: null, job: { status: 'failed' } });

    expect(resolveAppPreviewStatus(appPreview)).toBe('failed');
  });
});
