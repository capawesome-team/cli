import appBuildPresetsService from '@/services/app-build-presets.js';
import { withAuth } from '@/utils/auth.js';
import { isInteractive } from '@/utils/environment.js';
import { prompt, promptAppSelection, promptOrganizationSelection } from '@/utils/prompt.js';
import consola from 'consola';
import { z } from 'zod';
import { defineCommand, defineOptions } from 'zodline';

export default defineCommand({
  description: 'Delete a build preset.',
  options: defineOptions(
    z.object({
      appId: z.string().optional().describe('ID of the app.'),
      buildPresetId: z.string().optional().describe('ID of the build preset. Either the ID or name must be provided.'),
      name: z.string().optional().describe('Name of the build preset. Either the ID or name must be provided.'),
      platform: z
        .enum(['android', 'ios', 'web'], {
          message: 'Platform must be either `android`, `ios`, or `web`.',
        })
        .optional()
        .describe('Platform of the build preset. Required with `--name`, since a name is unique per platform.'),
      yes: z.boolean().optional().describe('Skip confirmation prompt.'),
    }),
    { y: 'yes' },
  ),
  action: withAuth(async (options, args) => {
    let { appId, buildPresetId, name, platform } = options;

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
      buildPresetId = await prompt('Select the build preset to delete:', {
        type: 'select',
        options: buildPresets.map((buildPreset) => ({
          label: `${buildPreset.name} (${buildPreset.platform})`,
          value: buildPreset.id,
        })),
      });
    }

    if (!buildPresetId && name) {
      if (!platform) {
        consola.error('You must provide the platform together with the name, since a name is unique per platform.');
        process.exit(1);
      }
      const buildPresets = await appBuildPresetsService.findAll({ appId, name, platform });
      buildPresetId = buildPresets[0]?.id;
    }
    if (!buildPresetId) {
      consola.error('Build preset not found.');
      process.exit(1);
    }

    if (!options.yes && isInteractive()) {
      const confirmed = await prompt('Are you sure you want to delete this build preset?', {
        type: 'confirm',
      });
      if (!confirmed) {
        return;
      }
    }

    await appBuildPresetsService.delete({ appId, buildPresetId });
    consola.success('Build preset deleted successfully.');
  }),
});
