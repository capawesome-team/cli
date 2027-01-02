import appPreviewsService from '@/services/app-previews.js';
import { getAppPreviewUrls } from '@/utils/app-previews.js';
import { withAuth } from '@/utils/auth.js';
import { isInteractive } from '@/utils/environment.js';
import { resolveExpiresAt } from '@/utils/expiration.js';
import { promptAppSelection, promptOrganizationSelection } from '@/utils/prompt.js';
import consola from 'consola';
import { z } from 'zod';
import { defineCommand, defineOptions } from 'zodline';

export default defineCommand({
  description: 'Update an existing web preview.',
  options: defineOptions(
    z.object({
      appId: z.uuid({ message: 'App ID must be a UUID.' }).optional().describe('ID of the app.'),
      previewId: z.uuid({ message: 'Preview ID must be a UUID.' }).optional().describe('ID of the preview.'),
      // ALWAYS check for a string first. The parser gives a bare flag as `true`, which the coercion would read as 1.
      expiresInDays: z
        .string({ message: 'Expires in days must be a positive integer.' })
        .pipe(
          z.union(
            [
              z.literal(''),
              z.coerce
                .number<string>()
                .int({ message: 'Expires in days must be a positive integer.' })
                .min(1, { message: 'Expires in days must be a positive integer.' }),
            ],
            { message: 'Expires in days must be a positive integer.' },
          ),
        )
        .optional()
        .describe('Number of days until the preview expires. Pass an empty string to clear it.'),
      json: z.boolean().optional().describe('Output in JSON format.'),
    }),
  ),
  action: withAuth(async (options) => {
    let { appId } = options;
    const { expiresInDays, json, previewId } = options;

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

    const expiresAt =
      expiresInDays === '' ? null : expiresInDays !== undefined ? resolveExpiresAt(expiresInDays) : undefined;
    const appPreview = await appPreviewsService.update({ appId, appPreviewId: previewId, expiresAt });
    if (json) {
      const { qrCodeUrl, url } = await getAppPreviewUrls(appPreview.id);
      console.log(JSON.stringify({ ...appPreview, qrCodeUrl, url }, null, 2));
    } else {
      consola.success('Preview updated successfully.');
    }
  }),
});
