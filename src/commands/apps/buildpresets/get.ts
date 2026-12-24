import appBuildPresetsService from '@/services/app-build-presets.js';
import { AppBuildPresetDto } from '@/types/app-build-preset.js';
import { withAuth } from '@/utils/auth.js';
import { isInteractive } from '@/utils/environment.js';
import { prompt, promptAppSelection, promptOrganizationSelection } from '@/utils/prompt.js';
import consola from 'consola';
import { z } from 'zod';
import { defineCommand, defineOptions } from 'zodline';

export default defineCommand({
  description: 'Get an existing build preset.',
  options: defineOptions(
    z.object({
      appId: z.string().optional().describe('ID of the app.'),
      buildPresetId: z.string().optional().describe('ID of the build preset. Either the ID or name must be provided.'),
      json: z.boolean().optional().describe('Output in JSON format.'),
      name: z.string().optional().describe('Name of the build preset. Either the ID or name must be provided.'),
      platform: z
        .enum(['android', 'ios', 'web'], {
          message: 'Platform must be either `android`, `ios`, or `web`.',
        })
        .optional()
        .describe('Platform of the build preset. Required with `--name`, since a name is unique per platform.'),
    }),
  ),
  action: withAuth(async (options, args) => {
    let { appId, buildPresetId, json, name, platform } = options;

    if (!appId) {
      if (!isInteractive()) {
        consola.error('You must provide an app ID when running in non-interactive environment.');
        process.exit(1);
      }
      const organizationId = await promptOrganizationSelection();
      appId = await promptAppSelection(organizationId);
    }

    if (!buildPresetId && !name) {
      if (!isInteractive()) {
        consola.error(
          'You must provide either the build preset ID or name when running in non-interactive environment.',
        );
        process.exit(1);
      }
      const buildPresets = await appBuildPresetsService.findAll({ appId });
      if (!buildPresets.length) {
        consola.error('No build presets found for this app. Create one first.');
        process.exit(1);
      }
      // @ts-ignore wait till https://github.com/unjs/consola/pull/280 is merged
      buildPresetId = await prompt('Select the build preset:', {
        type: 'select',
        options: buildPresets.map((buildPreset) => ({
          label: `${buildPreset.name} (${buildPreset.platform})`,
          value: buildPreset.id,
        })),
      });
    }

    let buildPreset: AppBuildPresetDto | undefined;
    if (buildPresetId) {
      buildPreset = await appBuildPresetsService.findOneById({ appId, buildPresetId });
    } else if (name) {
      if (!platform) {
        consola.error('You must provide the platform together with the name, since a name is unique per platform.');
        process.exit(1);
      }
      const buildPresets = await appBuildPresetsService.findAll({ appId, name, platform });
      buildPreset = buildPresets[0];
    }
    if (!buildPreset) {
      consola.error('Build preset not found.');
      process.exit(1);
    }

    if (json) {
      console.log(JSON.stringify(buildPreset, null, 2));
    } else {
      console.table(buildPreset);
      consola.success('Build preset retrieved successfully.');
    }
  }),
});
