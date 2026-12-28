import appChannelsService from '@/services/app-channels.js';
import { withAuth } from '@/utils/auth.js';
import { isInteractive } from '@/utils/environment.js';
import { getMessageFromUnknownError } from '@/utils/error.js';
import { prompt, promptAppSelection, promptOrganizationSelection } from '@/utils/prompt.js';
import consola from 'consola';
import { z } from 'zod';
import { defineCommand, defineOptions } from 'zodline';

export default defineCommand({
  description: 'Create a new app channel.',
  options: defineOptions(
    z.object({
      appId: z.string().optional().describe('ID of the app.'),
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
      ignoreErrors: z.boolean().optional().describe('Whether to ignore errors or not.'),
      json: z.boolean().optional().describe('Output in JSON format.'),
      name: z.string().optional().describe('Name of the channel.'),
      protected: z.boolean().optional().describe('Whether to protect the channel or not. Default is `false`.'),
    }),
  ),
  action: withAuth(async (options, args) => {
    let { appId, expiresInDays, ignoreErrors, json, name, protected: _protected } = options;

    // Validate the app ID
    if (!appId) {
      if (!isInteractive()) {
        consola.error('You must provide an app ID when running in non-interactive environment.');
        process.exit(1);
      }
      const organizationId = await promptOrganizationSelection({ allowCreate: true });
      appId = await promptAppSelection(organizationId, { allowCreate: true });
    }
    // Validate the channel name
    if (!name) {
      if (!isInteractive()) {
        consola.error('You must provide the channel name when running in non-interactive environment.');
        process.exit(1);
      }
      name = await prompt('Enter the name of the channel:', { type: 'text' });
    }
    const expiresAt =
      expiresInDays !== undefined
        ? new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000).toISOString()
        : undefined;
    try {
      const response = await appChannelsService.create({
        appId,
        expiresAt,
        protected: _protected,
        name,
      });
      if (json) {
        console.log(JSON.stringify({ id: response.id }, null, 2));
      } else {
        consola.info(`Channel ID: ${response.id}`);
        consola.success('Channel created successfully.');
      }
    } catch (error) {
      if (ignoreErrors) {
        const message = getMessageFromUnknownError(error);
        consola.error(message);
        process.exit(0);
      } else {
        throw error;
      }
    }
  }),
});
