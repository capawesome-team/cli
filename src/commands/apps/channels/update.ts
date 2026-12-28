import appChannelsService from '@/services/app-channels.js';
import { withAuth } from '@/utils/auth.js';
import { isInteractive } from '@/utils/environment.js';
import { prompt, promptAppSelection, promptOrganizationSelection } from '@/utils/prompt.js';
import consola from 'consola';
import { z } from 'zod';
import { defineCommand, defineOptions } from 'zodline';

export default defineCommand({
  description: 'Update an existing app channel.',
  options: defineOptions(
    z.object({
      appId: z.string().optional().describe('ID of the app.'),
      channelId: z.string().optional().describe('ID of the channel.'),
      expiresInDays: z.coerce
        .number({
          message: 'Expiration days must be an integer.',
        })
        .int({
          message: 'Expiration days must be an integer.',
        })
        .min(1, {
          message: 'Expiration days must be a positive integer.',
        })
        .optional()
        .describe('The number of days until the channel is automatically deleted.'),
      name: z.string().optional().describe('Name of the channel.'),
      protected: z.boolean().optional().describe('Whether to protect the channel or not.'),
    }),
  ),
  action: withAuth(async (options, args) => {
    let { appId, channelId, expiresInDays, name, protected: _protected } = options;

    // Prompt app ID if not provided
    if (!appId) {
      if (!isInteractive()) {
        consola.error('You must provide an app ID when running in non-interactive environment.');
        process.exit(1);
      }
      const organizationId = await promptOrganizationSelection();
      appId = await promptAppSelection(organizationId);
    }
    // Prompt for channel ID if not provided
    if (!channelId) {
      if (!isInteractive()) {
        consola.error('You must provide the channel ID when running in non-interactive environment.');
        process.exit(1);
      }
      channelId = await prompt('Enter the channel ID:', {
        type: 'text',
      });
    }
    const expiresAt =
      expiresInDays !== undefined
        ? new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000).toISOString()
        : undefined;
    // Update channel
    await appChannelsService.update({
      appId,
      appChannelId: channelId,
      expiresAt,
      name,
      protected: _protected,
    });
    consola.success('Channel updated successfully.');
  }),
});
