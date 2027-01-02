import appPreviewsService from '@/services/app-previews.js';
import { withAuth } from '@/utils/auth.js';
import { writeFile } from '@/utils/file.js';
import consola from 'consola';
import pathModule from 'path';
import { z } from 'zod';
import { defineCommand, defineOptions } from 'zodline';

export default defineCommand({
  description: 'Save a screenshot of an Android or iOS preview as a JPEG file.',
  options: defineOptions(
    z.object({
      appId: z.uuid({ message: 'App ID must be a UUID.' }).optional().describe('ID of the app.'),
      previewId: z.uuid({ message: 'Preview ID must be a UUID.' }).optional().describe('ID of the preview.'),
      path: z.string().optional().describe('Path where the JPEG file should be saved.'),
    }),
  ),
  action: withAuth(async (options) => {
    const { appId, previewId, path } = options;

    if (!appId) {
      consola.error('You must provide an app ID.');
      process.exit(1);
    }
    if (!previewId) {
      consola.error('You must provide a preview ID.');
      process.exit(1);
    }
    if (!path) {
      consola.error('You must provide --path.');
      process.exit(1);
    }

    const screenshot = await appPreviewsService.downloadScreenshot({ appId, appPreviewId: previewId });
    const outputPath = pathModule.resolve(path);
    await writeFile(outputPath, Buffer.from(screenshot));
    consola.success(`Screenshot saved successfully: ${outputPath}`);
  }),
});
