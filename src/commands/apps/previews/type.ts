import appPreviewsService from '@/services/app-previews.js';
import { withAuth } from '@/utils/auth.js';
import consola from 'consola';
import { z } from 'zod';
import { defineCommand, defineOptions } from 'zodline';

export default defineCommand({
  description: 'Type a text or press a key in an Android or iOS preview.',
  options: defineOptions(
    z.object({
      appId: z.uuid({ message: 'App ID must be a UUID.' }).optional().describe('ID of the app.'),
      previewId: z.uuid({ message: 'Preview ID must be a UUID.' }).optional().describe('ID of the preview.'),
      key: z
        .enum(['backspace', 'enter'], {
          message: 'Key must be either `enter` or `backspace`.',
        })
        .optional()
        .describe('Key to press. Supported values are `enter` and `backspace`.'),
      text: z
        .string({ message: 'Text must not be empty.' })
        .min(1, { message: 'Text must not be empty.' })
        .optional()
        .describe(
          'Text to type, at most 1,000 characters. Only the characters of a US keyboard are typed. Any other character, such as an accented letter or an emoji, is skipped. Use `--text=<text>` for a text that starts with a dash.',
        ),
    }),
  ),
  action: withAuth(async (options) => {
    const { appId, previewId, key, text } = options;

    if (!appId) {
      consola.error('You must provide an app ID.');
      process.exit(1);
    }
    if (!previewId) {
      consola.error('You must provide a preview ID.');
      process.exit(1);
    }
    if ((text === undefined) === (key === undefined)) {
      consola.error('You must provide either --text or --key.');
      process.exit(1);
    }

    await appPreviewsService.type({ appId, appPreviewId: previewId, key, text });
    // NEVER print the text. It can be the password of a test account.
    consola.success(text === undefined ? 'Key pressed successfully.' : 'Text typed successfully.');
  }),
});
