import appPreviewsService from '@/services/app-previews.js';
import { withAuth } from '@/utils/auth.js';
import consola from 'consola';
import { z } from 'zod';
import { defineCommand, defineOptions } from 'zodline';

export default defineCommand({
  description: 'Press a button of the simulator of an Android or iOS preview.',
  options: defineOptions(
    z.object({
      appId: z.uuid({ message: 'App ID must be a UUID.' }).optional().describe('ID of the app.'),
      previewId: z.uuid({ message: 'Preview ID must be a UUID.' }).optional().describe('ID of the preview.'),
      button: z
        .enum(['back', 'home'], {
          message: 'Button must be either `home` or `back`.',
        })
        .optional()
        .describe('Button to press. Supported values are `home` and `back`. `back` exists on Android only.'),
    }),
  ),
  action: withAuth(async (options) => {
    const { appId, previewId, button } = options;

    if (!appId) {
      consola.error('You must provide an app ID.');
      process.exit(1);
    }
    if (!previewId) {
      consola.error('You must provide a preview ID.');
      process.exit(1);
    }
    if (!button) {
      consola.error('You must provide --button.');
      process.exit(1);
    }

    await appPreviewsService.press({ appId, appPreviewId: previewId, button });
    consola.success('Button pressed successfully.');
  }),
});
