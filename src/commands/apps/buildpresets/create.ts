import appBuildPresetsService from '@/services/app-build-presets.js';
import appsService from '@/services/apps.js';
import { withAuth } from '@/utils/auth.js';
import { parseListOption, stringOption } from '@/utils/cli-options.js';
import { isInteractive } from '@/utils/environment.js';
import { prompt, promptAppSelection, promptOrganizationSelection } from '@/utils/prompt.js';
import consola from 'consola';
import { z } from 'zod';
import { defineCommand, defineOptions } from 'zodline';

export default defineCommand({
  description: 'Create a new build preset.',
  options: defineOptions(
    z.object({
      appId: z.string().optional().describe('ID of the app.'),
      certificate: stringOption.describe('The name of the certificate to use for the build.'),
      channel: z
        .array(z.string())
        .optional()
        .describe('The name of a channel to deploy to (Web only). Can be specified multiple times or comma-separated.'),
      configuration: stringOption.describe('The name of the native configuration (Android/iOS only).'),
      destination: stringOption.describe('The name of the destination to deploy to (Android/iOS only).'),
      environment: stringOption.describe('The name of the environment to use for the build.'),
      gitRef: stringOption.describe('The Git reference (branch, tag, or commit SHA) to build.'),
      json: z.boolean().optional().describe('Output in JSON format.'),
      name: z.string().optional().describe('Name of the build preset.'),
      platform: z
        .enum(['android', 'ios', 'web'], {
          message: 'Platform must be either `android`, `ios`, or `web`.',
        })
        .optional()
        .describe('The platform for the build. Supported values are `android`, `ios`, and `web`.'),
      stack: z
        .enum(['macos-sequoia', 'macos-tahoe', 'macos-golden-gate'], {
          message: 'Build stack must be one of `macos-sequoia`, `macos-tahoe`, or `macos-golden-gate`.',
        })
        .optional()
        .describe('The build stack to use for the build process.'),
      type: z
        .enum(['app-store', 'ad-hoc', 'debug', 'development', 'enterprise', 'release', 'simulator'], {
          message:
            'Build type must be one of `app-store`, `ad-hoc`, `debug`, `development`, `enterprise`, `release`, or `simulator`.',
        })
        .optional()
        .describe('The type of build to create.'),
    }),
  ),
  action: withAuth(async (options, args) => {
    let { appId, json, name, platform } = options;

    if (!appId) {
      if (!isInteractive()) {
        consola.error('You must provide an app ID when running in non-interactive environment.');
        process.exit(1);
      }
      const organizationId = await promptOrganizationSelection();
      appId = await promptAppSelection(organizationId);
    }

    if (!name) {
      if (!isInteractive()) {
        consola.error('You must provide the build preset name when running in non-interactive environment.');
        process.exit(1);
      }
      name = await prompt('Enter the name of the build preset:', { type: 'text' });
      if (!name) {
        consola.error('You must provide a build preset name.');
        process.exit(1);
      }
    }

    // Derive platform from app type for single-platform apps
    if (!platform) {
      const app = await appsService.findOne({ appId });
      if (app.type === 'android' || app.type === 'ios') {
        platform = app.type;
      }
    }

    if (!platform) {
      if (!isInteractive()) {
        consola.error('You must provide a platform when running in non-interactive environment.');
        process.exit(1);
      }
      // @ts-ignore wait till https://github.com/unjs/consola/pull/280 is merged
      platform = await prompt('Select the platform for the build:', {
        type: 'select',
        options: [
          { label: 'Android', value: 'android' },
          { label: 'iOS', value: 'ios' },
          { label: 'Web', value: 'web' },
        ],
      });
      if (!platform) {
        consola.error('You must select a platform.');
        process.exit(1);
      }
    }

    const buildPreset = await appBuildPresetsService.create({
      appCertificateName: options.certificate,
      appChannelNames: parseListOption(options.channel),
      appConfigurationName: options.configuration,
      appDestinationName: options.destination,
      appEnvironmentName: options.environment,
      appId,
      buildStack: options.stack,
      buildType: options.type,
      gitRef: options.gitRef,
      name,
      platform,
    });
    if (json) {
      console.log(JSON.stringify({ id: buildPreset.id }, null, 2));
    } else {
      consola.info(`Build preset ID: ${buildPreset.id}`);
      consola.success('Build preset created successfully.');
    }
  }),
});
