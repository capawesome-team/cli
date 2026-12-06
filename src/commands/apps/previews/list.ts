import appPreviewsService from '@/services/app-previews.js';
import { getAppPreviewUrls, resolveAppPreviewStatus } from '@/utils/app-previews.js';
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
      relations: 'appBuild,appBuild.appBuildArtifact',
    });
    const appPreviewsWithUrls = await Promise.all(
      foundAppPreviews.map(async (appPreview) => ({ ...appPreview, ...(await getAppPreviewUrls(appPreview.id)) })),
    );
    if (json) {
      console.log(JSON.stringify(appPreviewsWithUrls, null, 2));
    } else {
      console.table(
        appPreviewsWithUrls.map((appPreview) => ({
          id: appPreview.id,
          appBuildId: appPreview.appBuildId,
          status: resolveAppPreviewStatus(appPreview),
          expiresAt: appPreview.expiresAt,
          url: appPreview.url,
        })),
      );
      consola.success('Previews retrieved successfully.');
    }
  }),
});
