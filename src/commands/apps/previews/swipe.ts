import appPreviewsService from '@/services/app-previews.js';
import { appPreviewCoordinateOption } from '@/utils/app-previews.js';
import { withAuth } from '@/utils/auth.js';
import consola from 'consola';
import { z } from 'zod';
import { defineCommand, defineOptions } from 'zodline';

export default defineCommand({
  description: 'Swipe on the screen of an Android or iOS preview.',
  options: defineOptions(
    z.object({
      appId: z.uuid({ message: 'App ID must be a UUID.' }).optional().describe('ID of the app.'),
      previewId: z.uuid({ message: 'Preview ID must be a UUID.' }).optional().describe('ID of the preview.'),
      fromX: appPreviewCoordinateOption
        .optional()
        .describe('Distance from the left edge of the screen where the swipe starts, in pixels of the screenshot.'),
      fromY: appPreviewCoordinateOption
        .optional()
        .describe('Distance from the top edge of the screen where the swipe starts, in pixels of the screenshot.'),
      toX: appPreviewCoordinateOption
        .optional()
        .describe('Distance from the left edge of the screen where the swipe ends, in pixels of the screenshot.'),
      toY: appPreviewCoordinateOption
        .optional()
        .describe('Distance from the top edge of the screen where the swipe ends, in pixels of the screenshot.'),
    }),
  ),
  action: withAuth(async (options) => {
    const { appId, previewId, fromX, fromY, toX, toY } = options;

    if (!appId) {
      consola.error('You must provide an app ID.');
      process.exit(1);
    }
    if (!previewId) {
      consola.error('You must provide a preview ID.');
      process.exit(1);
    }
    if (fromX === undefined || fromY === undefined || toX === undefined || toY === undefined) {
      consola.error('You must provide --from-x, --from-y, --to-x and --to-y.');
      process.exit(1);
    }

    await appPreviewsService.swipe({
      appId,
      appPreviewId: previewId,
      from: { x: fromX, y: fromY },
      to: { x: toX, y: toY },
    });
    consola.success('Swipe performed successfully.');
  }),
});
