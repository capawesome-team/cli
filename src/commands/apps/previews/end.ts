import appPreviewsService from '@/services/app-previews.js';
import { withAuth } from '@/utils/auth.js';
import { isInteractive } from '@/utils/environment.js';
import { prompt, promptAppSelection, promptOrganizationSelection } from '@/utils/prompt.js';
import consola from 'consola';
import { z } from 'zod';
import { defineCommand, defineOptions } from 'zodline';

export default defineCommand({
  description:
    'End a preview. The link of a web preview stops working and the simulator of an Android or iOS preview stops. An ended preview cannot be restored.',
  options: defineOptions(
    z.object({
      appId: z.uuid({ message: 'App ID must be a UUID.' }).optional().describe('ID of the app.'),
      previewId: z.uuid({ message: 'Preview ID must be a UUID.' }).optional().describe('ID of the preview.'),
      yes: z.boolean().optional().describe('Skip confirmation prompt.'),
    }),
    { y: 'yes' },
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

    // Confirm the end
    if (!options.yes && isInteractive()) {
      const confirmed = await prompt('Are you sure you want to end this preview? It cannot be restored.', {
        type: 'confirm',
      });
      if (!confirmed) {
        return;
      }
    }

    await appPreviewsService.end({ appId, appPreviewId: previewId });
    consola.success('Preview ended successfully.');
  }),
});
