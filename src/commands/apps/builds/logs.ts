import appBuildsService from '@/services/app-builds.js';
import { withAuth } from '@/utils/auth.js';
import { followJobLogs } from '@/utils/job.js';
import { prompt, promptAppSelection, promptOrganizationSelection } from '@/utils/prompt.js';
import consola from 'consola';
import { isInteractive } from '@/utils/environment.js';
import { z } from 'zod';
import { defineCommand, defineOptions } from 'zodline';

export default defineCommand({
  description: 'Show logs of an app build.',
  options: defineOptions(
    z.object({
      appId: z
        .uuid({
          message: 'App ID must be a UUID.',
        })
        .optional()
        .describe('App ID to display the build logs for.'),
      buildId: z
        .uuid({
          message: 'Build ID must be a UUID.',
        })
        .optional()
        .describe('Build ID to display the build logs for.'),
    }),
  ),
  action: withAuth(async (options) => {
    let { appId, buildId } = options;

    // Prompt for app ID if not provided
    if (!appId) {
      if (!isInteractive()) {
        consola.error('You must provide an app ID when running in non-interactive environment.');
        process.exit(1);
      }
      const organizationId = await promptOrganizationSelection();
      appId = await promptAppSelection(organizationId);
    }

    // Prompt for platform if not provided
    if (!buildId) {
      if (!isInteractive()) {
        consola.error('You must provide a platform when running in non-interactive environment.');
        process.exit(1);
      }
      const appBuilds = await appBuildsService.findAll({ appId });
      if (appBuilds.length === 0) {
        consola.error('You must create a build before viewing the logs.');
        process.exit(1);
      }
      buildId = await prompt('Select the build of the app for which you want to view the logs.', {
        type: 'select',
        options: appBuilds.map((build) => ({
          label: `Build #${build.numberAsString} (${build.platform} - ${build.type})`,
          value: build.id,
        })),
      });
      if (!buildId) {
        consola.error('You must select the build of an app for which you want to view the logs.');
        process.exit(1);
      }
    }

    await followJobLogs(async () => {
      const appBuild = await appBuildsService.findOne({ appId, appBuildId: buildId, relations: 'job,job.jobLogs' });
      return appBuild.job;
    });
  }),
});
