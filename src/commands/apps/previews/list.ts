import appPreviewsService from '@/services/app-previews.js';
import { addAppPreviewUrls, APP_PREVIEW_RELATIONS, resolveAppPreviewTableRow } from '@/utils/app-previews.js';
import { withAuth } from '@/utils/auth.js';
import { isInteractive } from '@/utils/environment.js';
import { promptAppSelection, promptOrganizationSelection } from '@/utils/prompt.js';
import consola from 'consola';
import { z } from 'zod';
import { defineCommand, defineOptions } from 'zodline';

export default defineCommand({
  description: 'Retrieve a list of existing app previews.',
  options: defineOptions(
    z.object({
      appId: z.uuid({ message: 'App ID must be a UUID.' }).optional().describe('ID of the app.'),
      buildId: z.uuid({ message: 'Build ID must be a UUID.' }).optional().describe('ID of the build to filter by.'),
      json: z.boolean().optional().describe('Output in JSON format.'),
      limit: z.coerce.number().optional().describe('Limit for pagination.'),
      offset: z.coerce.number().optional().describe('Offset for pagination.'),
    }),
  ),
  action: withAuth(async (options) => {
    let { appId } = options;
    const { buildId, json, limit, offset } = options;

    if (!appId) {
      if (!isInteractive()) {
        consola.error('You must provide an app ID when running in non-interactive environment.');
        process.exit(1);
      }
      const organizationId = await promptOrganizationSelection();
      appId = await promptAppSelection(organizationId);
    }

    const foundAppPreviews = await appPreviewsService.findAll({
      appId,
      appBuildId: buildId,
      limit,
      offset,
      relations: APP_PREVIEW_RELATIONS,
    });
    const appPreviewsWithUrls = await Promise.all(foundAppPreviews.map(addAppPreviewUrls));
    if (json) {
      console.log(JSON.stringify(appPreviewsWithUrls, null, 2));
    } else {
      console.table(appPreviewsWithUrls.map(resolveAppPreviewTableRow));
      consola.success('Previews retrieved successfully.');
    }
  }),
});
