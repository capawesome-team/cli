import appBuildsService from '@/services/app-builds.js';
import appPreviewsService from '@/services/app-previews.js';
import { getAppPreviewUrls } from '@/utils/app-previews.js';
import { withAuth } from '@/utils/auth.js';
import { isInteractive } from '@/utils/environment.js';
import { resolveExpiresAt } from '@/utils/expiration.js';
import { prompt, promptAppSelection, promptOrganizationSelection } from '@/utils/prompt.js';
import consola from 'consola';
import { z } from 'zod';
import { defineCommand, defineOptions } from 'zodline';

export default defineCommand({
  description: 'Create a preview for a web build.',
  options: defineOptions(
    z.object({
      appId: z
        .uuid({
          message: 'App ID must be a UUID.',
        })
        .optional()
        .describe('App ID the build belongs to.'),
      buildId: z
        .uuid({
          message: 'Build ID must be a UUID.',
        })
        .optional()
        .describe('Build ID to preview.'),
      buildNumber: z.string().optional().describe('Build number to preview (e.g., "1", "42").'),
      expiresInDays: z.coerce
        .number()
        .int()
        .min(1, {
          message: 'Expires in days must be a positive integer.',
        })
        .optional()
        .describe('Number of days until the preview expires.'),
      json: z.boolean().optional().describe('Output in JSON format.'),
    }),
  ),
  action: withAuth(async (options) => {
    let { appId, buildId } = options;
    const { buildNumber, expiresInDays, json } = options;

    // Prompt for app ID if not provided
    if (!appId) {
      if (!isInteractive()) {
        consola.error('You must provide an app ID when running in non-interactive environment.');
        process.exit(1);
      }
      const organizationId = await promptOrganizationSelection();
      appId = await promptAppSelection(organizationId);
    }

    // Convert build number to build ID if provided
    if (!buildId && buildNumber) {
      const builds = await appBuildsService.findAll({ appId, numberAsString: buildNumber });
      if (builds.length === 0) {
        consola.error(`Build #${buildNumber} not found.`);
        process.exit(1);
      }
      buildId = builds[0]?.id;
    }

    // Prompt for build ID if not provided
    if (!buildId) {
      if (!isInteractive()) {
        consola.error('You must provide a build ID when running in non-interactive environment.');
        process.exit(1);
      }
      const builds = await appBuildsService.findAll({ appId, jobStatus: 'succeeded', platform: 'web' });
      if (builds.length === 0) {
        consola.error('No web builds that succeeded found for this app.');
        process.exit(1);
      }
      // @ts-ignore wait till https://github.com/unjs/consola/pull/280 is merged
      buildId = await prompt('Select the build you want to preview:', {
        type: 'select',
        options: builds.map((build) => ({
          label: `Build #${build.numberAsString}`,
          value: build.id,
        })),
      });
      if (!buildId) {
        consola.error('You must select a build to preview.');
        process.exit(1);
      }
    }

    // Compute the expiration date if provided
    const expiresAt = expiresInDays !== undefined ? resolveExpiresAt(expiresInDays) : undefined;

    const appPreview = await appPreviewsService.create({ appId, appBuildId: buildId, expiresAt });
    const { qrCodeUrl, url } = await getAppPreviewUrls(appPreview.id);

    if (json) {
      console.log(JSON.stringify({ ...appPreview, qrCodeUrl, url }, null, 2));
    } else {
      consola.success('Preview created successfully.');
      consola.info(`Preview ID: ${appPreview.id}`);
      consola.info(`Preview URL: ${url}`);
      consola.info(`QR Code URL: ${qrCodeUrl}`);
      if (appPreview.expiresAt) {
        consola.info(`Expires At: ${appPreview.expiresAt}`);
      }
    }
  }),
});
