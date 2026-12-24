import appBuildPresetsService from '@/services/app-build-presets.js';
import { withAuth } from '@/utils/auth.js';
import { clearableStringOption, clearableValue, parseListOption } from '@/utils/cli-options.js';
import { isInteractive } from '@/utils/environment.js';
import { prompt, promptAppSelection, promptOrganizationSelection } from '@/utils/prompt.js';
import consola from 'consola';
import { z } from 'zod';
import { defineCommand, defineOptions } from 'zodline';

export default defineCommand({
  description: 'Update an existing build preset.',
  options: defineOptions(
    z.object({
      appId: z.string().optional().describe('ID of the app.'),
      buildPresetId: z.string().optional().describe('ID of the build preset.'),
      certificate: clearableStringOption.describe(
        'The name of the certificate to use for the build. Pass an empty string to clear it.',
      ),
      channel: z
        .array(z.string())
        .optional()
        .describe(
          'The name of a channel to deploy to (Web only). Can be specified multiple times or comma-separated. Pass an empty string to clear them.',
        ),
      configuration: clearableStringOption.describe(
        'The name of the native configuration (Android/iOS only). Pass an empty string to clear it.',
      ),
      destination: clearableStringOption.describe(
        'The name of the destination to deploy to (Android/iOS only). Pass an empty string to clear it.',
      ),
      environment: clearableStringOption.describe(
        'The name of the environment to use for the build. Pass an empty string to clear it.',
      ),
      gitRef: clearableStringOption.describe(
        'The Git reference (branch, tag, or commit SHA) to build. Pass an empty string to clear it.',
      ),
      json: z.boolean().optional().describe('Output in JSON format.'),
      name: z.string().optional().describe('The new name of the build preset.'),
      stack: z
        .union([z.enum(['macos-sequoia', 'macos-tahoe', 'macos-golden-gate']), z.literal('')], {
          message: 'Build stack must be one of `macos-sequoia`, `macos-tahoe`, or `macos-golden-gate`.',
        })
        .optional()
        .describe(
          "The build stack to use for the build process. Pass an empty string to use the app's default build stack.",
        ),
      type: z
        .union(
          [
            z.enum(['app-store', 'ad-hoc', 'debug', 'development', 'enterprise', 'release', 'simulator']),
            z.literal(''),
          ],
          {
            message:
              'Build type must be one of `app-store`, `ad-hoc`, `debug`, `development`, `enterprise`, `release`, or `simulator`.',
          },
        )
        .optional()
        .describe('The type of build to create. Pass an empty string to clear it.'),
    }),
  ),
  action: withAuth(async (options, args) => {
    let { appId, buildPresetId, json } = options;

    if (!appId) {
      if (!isInteractive()) {
        consola.error('You must provide an app ID when running in non-interactive environment.');
        process.exit(1);
      }
      const organizationId = await promptOrganizationSelection();
      appId = await promptAppSelection(organizationId);
    }

    if (!buildPresetId) {
      if (!isInteractive()) {
        consola.error('You must provide the build preset ID when running in non-interactive environment.');
        process.exit(1);
      }
      const buildPresets = await appBuildPresetsService.findAll({ appId });
      if (!buildPresets.length) {
        consola.error('No build presets found for this app. Create one first.');
        process.exit(1);
      }
      // @ts-ignore wait till https://github.com/unjs/consola/pull/280 is merged
      buildPresetId = await prompt('Select the build preset to update:', {
        type: 'select',
        options: buildPresets.map((buildPreset) => ({
          label: `${buildPreset.name} (${buildPreset.platform})`,
          value: buildPreset.id,
        })),
      });
    }

    await appBuildPresetsService.update({
      appCertificateName: options.certificate,
      appChannelNames: parseListOption(options.channel),
      appConfigurationName: options.configuration,
      appDestinationName: options.destination,
      appEnvironmentName: options.environment,
      appId,
      buildPresetId,
      buildStack: clearableValue(options.stack),
      buildType: clearableValue(options.type),
      gitRef: options.gitRef,
      name: options.name,
    });
    if (json) {
      console.log(JSON.stringify({ id: buildPresetId }, null, 2));
    } else {
      consola.success('Build preset updated successfully.');
    }
  }),
});
