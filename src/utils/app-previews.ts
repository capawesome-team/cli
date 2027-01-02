import configService from '@/services/config.js';
import { AppPreviewDto } from '@/types/app-preview.js';
import { z } from 'zod';

/**
 * The relations that `resolveAppPreviewStatus` reads.
 */
export const APP_PREVIEW_RELATIONS = 'appBuild,appBuild.appBuildArtifact,job';

export type AppPreviewStatus =
  | 'active'
  | 'canceled'
  | 'ended'
  | 'failed'
  | 'pending'
  | 'queued'
  | 'rejected'
  | 'starting'
  | 'timed_out';

/**
 * The status of a preview in the words of the Console.
 */
export const APP_PREVIEW_STATUS_LABELS: Record<AppPreviewStatus, string> = {
  active: 'Active',
  canceled: 'Canceled',
  ended: 'Ended',
  failed: 'Failed',
  pending: 'Pending',
  queued: 'Queued',
  rejected: 'Rejected',
  starting: 'Starting',
  timed_out: 'Timed out',
};

/**
 * One coordinate of a position on the screen of a preview, in pixels of the screenshot.
 */
export const appPreviewCoordinateOption = z
  // ALWAYS check for a string first. The parser gives a bare flag as `true`, which the coercion would read as 1.
  .string({ message: 'A coordinate must be a whole number.' })
  .trim()
  .min(1, { message: 'A coordinate must be a whole number.' })
  .pipe(
    z.coerce
      .number<string>({ message: 'A coordinate must be a whole number.' })
      .int({ message: 'A coordinate must be a whole number.' })
      .min(0, { message: 'A coordinate must not be negative.' }),
  );

/**
 * The preview with the addresses that the API has no field for.
 * A web preview gets its public link and a QR code picture of it.
 * An Android or iOS preview gets its page in the Console, where a person uses its simulator.
 */
export const addAppPreviewUrls = async (
  appPreview: AppPreviewDto,
): Promise<AppPreviewDto & ({ qrCodeUrl: string; url: string } | { webUrl: string })> =>
  appPreview.jobId
    ? { ...appPreview, webUrl: await getAppPreviewWebUrl(appPreview) }
    : { ...appPreview, ...(await getAppPreviewUrls(appPreview.id)) };

/**
 * The public address of a web preview and the address of its QR code picture.
 */
export const getAppPreviewUrls = async (appPreviewId: string): Promise<{ qrCodeUrl: string; url: string }> => {
  const urlTemplate = await configService.getValueForKey('WEB_PREVIEW_URL_TEMPLATE');
  const apiBaseUrl = await configService.getValueForKey('API_BASE_URL');
  const url = urlTemplate.replace('{id}', appPreviewId);
  const qrCodeUrl = `${apiBaseUrl}/v1/qrcodes?content=${encodeURIComponent(url)}&format=png`;
  return { qrCodeUrl, url };
};

/**
 * The fields of a preview that the text output shows: the status in words and the address that a person opens.
 */
export const resolveAppPreviewTableRow = (appPreview: AppPreviewDto & ({ url: string } | { webUrl: string })) => ({
  id: appPreview.id,
  appBuildId: appPreview.appBuildId,
  status: APP_PREVIEW_STATUS_LABELS[resolveAppPreviewStatus(appPreview)],
  expiresAt: appPreview.expiresAt,
  ...('url' in appPreview ? { url: appPreview.url } : { webUrl: appPreview.webUrl }),
});

/**
 * A preview with a job has the status of its job, where `in_progress` is `starting` until the simulator is ready
 * and `active` after it, and `succeeded` is `ended`.
 * A web preview is `ended` when its end or the end of its build's artifact has passed, or the artifact is gone. Else `active`.
 * The preview must hold the relations of `APP_PREVIEW_RELATIONS`.
 */
export const resolveAppPreviewStatus = (appPreview: AppPreviewDto): AppPreviewStatus => {
  const { job } = appPreview;
  if (!job) {
    return hasWebAppPreviewEnded(appPreview) ? 'ended' : 'active';
  }
  if (job.status === 'in_progress') {
    return appPreview.readyAt ? 'active' : 'starting';
  }
  return job.status === 'succeeded' ? 'ended' : job.status;
};

/**
 * The page of a preview in the Console.
 */
const getAppPreviewWebUrl = async (appPreview: Pick<AppPreviewDto, 'appId' | 'id'>): Promise<string> => {
  const consoleBaseUrl = await configService.getValueForKey('CONSOLE_BASE_URL');
  return `${consoleBaseUrl}/apps/${appPreview.appId}/previews/${appPreview.id}`;
};

const hasWebAppPreviewEnded = (appPreview: AppPreviewDto): boolean => {
  const now = Date.now();
  const appBuildArtifact = appPreview.appBuild?.appBuildArtifact;
  return (
    (appPreview.expiresAt !== null && Date.parse(appPreview.expiresAt) <= now) ||
    !appBuildArtifact ||
    Date.parse(appBuildArtifact.expiresAt) <= now
  );
};
