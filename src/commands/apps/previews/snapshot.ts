import appPreviewsService from '@/services/app-previews.js';
import { withAuth } from '@/utils/auth.js';
import consola from 'consola';
import { z } from 'zod';
import { defineCommand, defineOptions } from 'zodline';

export default defineCommand({
  description: 'Retrieve the elements on the screen of an Android or iOS preview.',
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

    const snapshot = await appPreviewsService.findOneSnapshot({ appId, appPreviewId: previewId });
    if (json) {
      console.log(JSON.stringify(snapshot, null, 2));
    } else {
      consola.info(`Screen: ${snapshot.width} x ${snapshot.height} pixels`);
      // The app in the preview writes the labels and values. `console.table` quotes them and escapes control characters, so they cannot act on the terminal.
      console.table(
        snapshot.elements.map(({ frame, label, ref, type, value }) => ({
          ref,
          type,
          label,
          value,
          x: frame.x,
          y: frame.y,
          width: frame.width,
          height: frame.height,
        })),
      );
      consola.success('Snapshot retrieved successfully.');
    }
  }),
});
