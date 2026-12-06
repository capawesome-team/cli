import configService from '@/services/config.js';
import { AppPreviewDto } from '@/types/app-preview.js';

/**
 * The public address of a preview and the address of its QR code picture.
 */
export const getAppPreviewUrls = async (appPreviewId: string): Promise<{ qrCodeUrl: string; url: string }> => {
  const urlTemplate = await configService.getValueForKey('WEB_PREVIEW_URL_TEMPLATE');
  const apiBaseUrl = await configService.getValueForKey('API_BASE_URL');
  const url = urlTemplate.replace('{id}', appPreviewId);
  const qrCodeUrl = `${apiBaseUrl}/v1/qrcodes?content=${encodeURIComponent(url)}&format=png`;
  return { qrCodeUrl, url };
};

/**
 * `ended` when the end of the preview or of its build's artifact has passed, or the artifact is gone. Else `active`.
 * The preview must hold the relations `appBuild` and `appBuild.appBuildArtifact`.
 */
export const resolveAppPreviewStatus = (appPreview: AppPreviewDto): 'active' | 'ended' => {
  const now = Date.now();
  const appBuildArtifact = appPreview.appBuild?.appBuildArtifact;
  const hasEnded =
    (appPreview.expiresAt !== null && Date.parse(appPreview.expiresAt) <= now) ||
    !appBuildArtifact ||
    Date.parse(appBuildArtifact.expiresAt) <= now;
  return hasEnded ? 'ended' : 'active';
};
