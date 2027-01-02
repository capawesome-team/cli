import { JOB_POLLING_INTERVAL_IN_MS } from '@/config/consts.js';
import appBuildsService from '@/services/app-builds.js';
import appPreviewsService from '@/services/app-previews.js';
import { AppPreviewDto } from '@/types/app-preview.js';
import { addAppPreviewUrls, APP_PREVIEW_RELATIONS, resolveAppPreviewStatus } from '@/utils/app-previews.js';
import { withAuth } from '@/utils/auth.js';
import { stringOption } from '@/utils/cli-options.js';
import { isInteractive } from '@/utils/environment.js';
import { resolveExpiresAt } from '@/utils/expiration.js';
import { prompt, promptAppSelection, promptOrganizationSelection } from '@/utils/prompt.js';
import { wait } from '@/utils/wait.js';
import consola from 'consola';
import { z } from 'zod';
import { defineCommand, defineOptions } from 'zodline';

export default defineCommand({
  description:
    'Create a preview for a build. An Android or iOS build runs in a simulator for at most 30 minutes and uses the build minutes of your plan.',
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
        .describe('Build ID to preview. An Android build needs an APK, an iOS build the build type `simulator`.'),
      buildNumber: z.string().optional().describe('Build number to preview (e.g., "1", "42").'),
      detached: z
        .boolean()
        .optional()
        .describe('Exit immediately after creating the preview without waiting for it to start (Android/iOS only).'),
      // ALWAYS check for a string first. The parser gives a bare flag as `true`, which the coercion would read as 1.
      expiresInDays: z
        .string({ message: 'Expires in days must be a positive integer.' })
        .pipe(
          z.coerce.number<string>().int().min(1, {
            message: 'Expires in days must be a positive integer.',
          }),
        )
        .optional()
        .describe('Number of days until the preview expires (Web only).'),
      json: z.boolean().optional().describe('Output in JSON format.'),
      osVersion: stringOption.describe(
        'The major OS version of the simulator, e.g. `17` for Android or `26` for iOS (Android/iOS only). Defaults to the newest version.',
      ),
    }),
  ),
  action: withAuth(async (options) => {
    let { appId, buildId } = options;
    const { buildNumber, expiresInDays, json, osVersion } = options;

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
      const builds = await appBuildsService.findAll({ appId, jobStatus: 'succeeded' });
      if (builds.length === 0) {
        consola.error('No builds that succeeded found for this app.');
        process.exit(1);
      }
      // @ts-ignore wait till https://github.com/unjs/consola/pull/280 is merged
      buildId = await prompt('Select the build you want to preview:', {
        type: 'select',
        options: builds.map((build) => ({
          label: `Build #${build.numberAsString} (${build.platform})`,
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

    const createdAppPreview = await appPreviewsService.create({ appId, appBuildId: buildId, expiresAt, osVersion });

    // A web preview has no job. It is ready at once.
    const shouldWait = !!createdAppPreview.jobId && !options.detached;
    // A script that waits with --json needs the ID to end a preview that runs on when the wait fails or is stopped.
    if (!json || shouldWait) {
      consola.success('Preview created successfully.');
      consola.info(`Preview ID: ${createdAppPreview.id}`);
    }
    const appPreview = shouldWait
      ? await waitForAppPreviewStart({ appId, appPreviewId: createdAppPreview.id })
      : createdAppPreview;
    const appPreviewWithUrls = await addAppPreviewUrls(appPreview);
    if (json) {
      console.log(JSON.stringify(appPreviewWithUrls, null, 2));
    } else if ('webUrl' in appPreviewWithUrls) {
      consola.info(`Preview URL: ${appPreviewWithUrls.webUrl}`);
    } else {
      consola.info(`Preview URL: ${appPreviewWithUrls.url}`);
      consola.info(`QR Code URL: ${appPreviewWithUrls.qrCodeUrl}`);
      if (appPreviewWithUrls.expiresAt) {
        consola.info(`Expires At: ${appPreviewWithUrls.expiresAt}`);
      }
    }
  }),
});

/**
 * Reads the preview until its simulator can be used. Exits with an error when the preview ends first.
 */
const waitForAppPreviewStart = async (options: { appId: string; appPreviewId: string }): Promise<AppPreviewDto> => {
  while (true) {
    const appPreview = await appPreviewsService.findOne({ ...options, relations: APP_PREVIEW_RELATIONS });
    const status = resolveAppPreviewStatus(appPreview);
    if (status === 'active') {
      consola.success('Preview started successfully.');
      return appPreview;
    }
    // A preview can start and end between two reads.
    if (status === 'ended') {
      consola.error('Preview has ended.');
      process.exit(1);
    }
    if (status !== 'pending' && status !== 'queued' && status !== 'starting') {
      consola.error(`Preview did not start (status: ${status}).`);
      process.exit(1);
    }
    consola.start(`Waiting for preview to start (status: ${status})...`);
    await wait(JOB_POLLING_INTERVAL_IN_MS);
  }
};
