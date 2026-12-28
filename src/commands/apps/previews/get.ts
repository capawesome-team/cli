import appPreviewsService from '@/services/app-previews.js';
import { addAppPreviewUrls, APP_PREVIEW_RELATIONS, resolveAppPreviewTableRow } from '@/utils/app-previews.js';
import { withAuth } from '@/utils/auth.js';
import consola from 'consola';
import { z } from 'zod';
import { defineCommand, defineOptions } from 'zodline';

export default defineCommand({
  description: 'Retrieve an existing app preview.',
  options: defineOptions(
    z.object({
      appId: z.uuid({ message: 'App ID must be a UUID.' }).optional().describe('ID of the app.'),
      previewId: z.uuid({ message: 'Preview ID must be a UUID.' }).optional().describe('ID of the preview.'),
      json: z.boolean().optional().describe('Output in JSON format.'),
    }),
  ),
  action: withAuth(async (options) => {
    const { appId, previewId, json } = options;

    if (!appId) {
      consola.error('You must provide an app ID.');
      process.exit(1);
    }
    if (!previewId) {
      consola.error('You must provide a preview ID.');
      process.exit(1);
    }

    const appPreview = await appPreviewsService.findOne({
      appId,
      appPreviewId: previewId,
      relations: APP_PREVIEW_RELATIONS,
    });
    const appPreviewWithUrls = await addAppPreviewUrls(appPreview);
    if (json) {
      console.log(JSON.stringify(appPreviewWithUrls, null, 2));
    } else {
      console.table(resolveAppPreviewTableRow(appPreviewWithUrls));
      consola.success('Preview retrieved successfully.');
    }
  }),
});
