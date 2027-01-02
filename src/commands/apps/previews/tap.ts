import appPreviewsService from '@/services/app-previews.js';
import { appPreviewCoordinateOption } from '@/utils/app-previews.js';
import { withAuth } from '@/utils/auth.js';
import { stringOption } from '@/utils/cli-options.js';
import consola from 'consola';
import { z } from 'zod';
import { defineCommand, defineOptions } from 'zodline';

export default defineCommand({
  description: 'Tap an element or a position on the screen of an Android or iOS preview.',
  options: defineOptions(
    z.object({
      appId: z.uuid({ message: 'App ID must be a UUID.' }).optional().describe('ID of the app.'),
      previewId: z.uuid({ message: 'Preview ID must be a UUID.' }).optional().describe('ID of the preview.'),
      ref: stringOption.describe('Ref of an element from the last snapshot, e.g. `e3`.'),
      x: appPreviewCoordinateOption
        .optional()
        .describe('Distance from the left edge of the screen in pixels of the screenshot. Requires --y.'),
      y: appPreviewCoordinateOption
        .optional()
        .describe('Distance from the top edge of the screen in pixels of the screenshot. Requires --x.'),
    }),
  ),
  action: withAuth(async (options) => {
    const { appId, previewId, ref, x, y } = options;

    if (!appId) {
      consola.error('You must provide an app ID.');
      process.exit(1);
    }
    if (!previewId) {
      consola.error('You must provide a preview ID.');
      process.exit(1);
    }
    const isValidTarget = ref === undefined ? x !== undefined && y !== undefined : x === undefined && y === undefined;
    if (!isValidTarget) {
      consola.error('You must provide either --ref or both --x and --y.');
      process.exit(1);
    }

    await appPreviewsService.tap({ appId, appPreviewId: previewId, ref, x, y });
    consola.success('Tap performed successfully.');
  }),
});
