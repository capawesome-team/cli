import appPreviewsService from '@/services/app-previews.js';
import { withAuth } from '@/utils/auth.js';
import { isInteractive } from '@/utils/environment.js';
import { followJobLogs } from '@/utils/job.js';
import { promptAppSelection, promptOrganizationSelection } from '@/utils/prompt.js';
import consola from 'consola';
import { z } from 'zod';
import { defineCommand, defineOptions } from 'zodline';

export default defineCommand({
  description: 'Show logs of an Android or iOS preview. Keeps printing new lines until the preview is over.',
  options: defineOptions(
    z.object({
      appId: z.uuid({ message: 'App ID must be a UUID.' }).optional().describe('ID of the app.'),
      previewId: z.uuid({ message: 'Preview ID must be a UUID.' }).optional().describe('ID of the preview.'),
    }),
  ),
  action: withAuth(async (options) => {
    let { appId } = options;
    const { previewId } = options;

    if (!previewId) {
      consola.error('You must provide a preview ID.');
      process.exit(1);
    }

    // Prompt for app ID if not provided
    if (!appId) {
      if (!isInteractive()) {
        consola.error('You must provide an app ID when running in non-interactive environment.');
        process.exit(1);
      }
      const organizationId = await promptOrganizationSelection();
      appId = await promptAppSelection(organizationId);
    }

    const appPreview = await appPreviewsService.findOne({ appId, appPreviewId: previewId });
    // A web preview has no job.
    if (!appPreview.jobId) {
      consola.error('A web preview has no logs. Only a preview of an Android or iOS build has logs.');
      process.exit(1);
    }

    await followJobLogs(async () => {
      const { job } = await appPreviewsService.findOne({
        appId,
        appPreviewId: previewId,
        relations: 'job,job.jobLogs',
      });
      return job;
    });
  }),
});
