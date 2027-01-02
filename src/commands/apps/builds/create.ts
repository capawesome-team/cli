import appBuildPresetsService from '@/services/app-build-presets.js';
import appBuildSourcesService from '@/services/app-build-sources.js';
import appBuildsService from '@/services/app-builds.js';
import appCertificatesService from '@/services/app-certificates.js';
import appConfigurationsService from '@/services/app-configurations.js';
import appEnvironmentsService from '@/services/app-environments.js';
import appPreviewsService from '@/services/app-previews.js';
import appsService from '@/services/apps.js';
import configService from '@/services/config.js';
import { AppBuildPresetDto } from '@/types/app-build-preset.js';
import { AppPreviewDto } from '@/types/app-preview.js';
import {
  APP_BUILD_ARTIFACT_FORM_FACTORS,
  APP_BUILD_ARTIFACT_TYPES_BY_PLATFORM,
  handleAppBuildArtifactDownload,
} from '@/utils/app-build-artifacts.js';
import { getAppBuildShareUrls } from '@/utils/app-build-shares.js';
import { parseKeyValuePairs } from '@/utils/app-environments.js';
import { getAppPreviewUrls } from '@/utils/app-previews.js';
import { withAuth } from '@/utils/auth.js';
import { createBufferFromPath } from '@/utils/buffer.js';
import { parseListOption, stringOption } from '@/utils/cli-options.js';
import { isInteractive } from '@/utils/environment.js';
import { resolveExpiresAt } from '@/utils/expiration.js';
import { offerJobFailureSummary } from '@/utils/job-failure-summary.js';
import { isDirectory, isReadable } from '@/utils/file.js';
import { waitForJobCompletion } from '@/utils/job.js';
import { prompt, promptAppSelection, promptOrganizationSelection } from '@/utils/prompt.js';
import { parseReleaseNotes } from '@/utils/release-notes.js';
import zip from '@/utils/zip.js';
import consola from 'consola';
import fs from 'fs/promises';
import path from 'path';
import { z } from 'zod';
import { defineCommand, defineOptions } from 'zodline';

const IOS_BUILD_TYPES = ['simulator', 'development', 'ad-hoc', 'app-store', 'enterprise'] as const;
const ANDROID_BUILD_TYPES = ['debug', 'release'] as const;

export default defineCommand({
  description: 'Create a new app build on Capawesome Cloud Runners.',
  options: defineOptions(
    z.object({
      aab: z
        .union([z.boolean(), z.string()])
        .optional()
        .describe('Download the generated AAB file (Android only). Optionally provide a file path.'),
      apk: z
        .union([z.boolean(), z.string()])
        .optional()
        .describe('Download the generated APK file (Android only). Optionally provide a file path.'),
      app: z
        .union([z.boolean(), z.string()])
        .optional()
        .describe(
          'Download the generated APP file, a zipped `.app` bundle (iOS simulator builds only). Optionally provide a file path.',
        ),
      appId: z
        .uuid({
          message: 'App ID must be a UUID.',
        })
        .optional()
        .describe('App ID to create the build for.'),
      certificate: stringOption.describe('The name of the certificate to use for the build.'),
      channel: z
        .array(z.string())
        .optional()
        .describe('The name of a channel to deploy to (Web only). Can be specified multiple times or comma-separated.'),
      configuration: stringOption.describe('The name of the native configuration (Android/iOS only).'),
      destination: stringOption.describe('The name of the destination to deploy to (Android/iOS only).'),
      detached: z
        .boolean()
        .optional()
        .describe('Exit immediately after creating the build without waiting for completion.'),
      environment: stringOption.describe('The name of the environment to use for the build.'),
      failureSummary: z
        .boolean()
        .optional()
        .describe('Request an AI-powered failure summary (Capawesome Cloud Assist) if the build fails.'),
      formFactor: z
        .enum(APP_BUILD_ARTIFACT_FORM_FACTORS, {
          message: 'Invalid form factor. Must be one of `mobile`, `watch`, `tv`, or `automotive`.',
        })
        .optional()
        .describe(
          'The form factor of the Android artifact to download with `--apk` or `--aab`. Supported values are `mobile`, `watch`, `tv`, and `automotive`. Without it, the first artifact in the order `mobile`, `watch`, `tv`, `automotive` is downloaded. The build always includes every application module.',
        ),
      gitRef: z.string().optional().describe('The Git reference (branch, tag, or commit SHA) to build.'),
      ipa: z
        .union([z.boolean(), z.string()])
        .optional()
        .describe('Download the generated IPA file (iOS only). Optionally provide a file path.'),
      json: z.boolean().optional().describe('Output in JSON format.'),
      path: z.string().optional().describe('Path to local source files to upload. Must be a folder or a zip file.'),
      platform: z
        .enum(['ios', 'android', 'web'], {
          message: 'Platform must be either `ios`, `android`, or `web`.',
        })
        .optional()
        .describe('The platform for the build. Supported values are `ios`, `android`, and `web`.'),
      preset: stringOption.describe('The name of the build preset to take the build settings from.'),
      preview: z
        .boolean()
        .optional()
        .describe('Create a public preview link for the build after it succeeds. Web builds only.'),
      previewExpiresInDays: z.coerce
        .number()
        .int()
        .min(1, {
          message: 'Expires in days must be a positive integer.',
        })
        .optional()
        .describe('Number of days until the preview expires. Requires --preview.'),
      releaseNotes: z
        .string()
        .optional()
        .describe('Release notes for the deployment (default text). Requires --destination.'),
      releaseNotesFile: z
        .string()
        .optional()
        .describe(
          'Path to a JSON file with release notes by locale, e.g. `{"default": "…", "de-DE": "…"}`. Requires --destination.',
        ),
      releaseNotesLocale: z
        .array(z.string())
        .optional()
        .describe(
          'Translated release notes as `<locale>=<text>`, e.g. `de-DE=Fehlerbehebungen`. Can be specified multiple times. Requires --destination.',
        ),
      share: z.boolean().optional().describe('Create a public share link for the build after it succeeds.'),
      shareDescription: z
        .string()
        .optional()
        .describe('Additional information for testers, e.g. what to test. Requires --share.'),
      shareExpiresInDays: z.coerce
        .number()
        .int()
        .min(1, {
          message: 'Expires in days must be a positive integer.',
        })
        .optional()
        .describe('Number of days until the share link expires. Requires --share.'),
      stack: z
        .enum(['macos-sequoia', 'macos-tahoe', 'macos-golden-gate'], {
          message: 'Build stack must be one of `macos-sequoia`, `macos-tahoe`, or `macos-golden-gate`.',
        })
        .optional()
        .describe('The build stack to use for the build process.'),
      url: z.string().optional().describe('URL to a zip file to use as build source.'),
      type: z
        .string()
        .optional()
        .describe(
          'The type of build. For iOS, supported values are `simulator`, `development`, `ad-hoc`, `app-store`, and `enterprise`. For Android, supported values are `debug` and `release`. For Web, no type is required.',
        ),
      variable: z
        .array(z.string())
        .optional()
        .describe('Ad hoc environment variable in key=value format. Can be specified multiple times.'),
      variableFile: z
        .string()
        .optional()
        .describe('Path to a file containing ad hoc environment variables in .env format.'),
      zip: z
        .union([z.boolean(), z.string()])
        .optional()
        .describe('Download the generated ZIP file (Web only). Optionally provide a file path.'),
      yes: z.boolean().optional().describe('Skip confirmation prompts.'),
    }),
    { y: 'yes' },
  ),
  action: withAuth(async (options) => {
    let {
      appId,
      platform,
      type,
      gitRef,
      environment,
      certificate,
      configuration,
      destination,
      json,
      stack,
      path: sourcePath,
      url,
    } = options;

    const channels = parseListOption(options.channel);

    // Validate that detached flag cannot be used with artifact flags
    if (options.detached && (options.apk || options.aab || options.ipa || options.app || options.zip)) {
      consola.error('The --detached flag cannot be used with --apk, --aab, --ipa, --app, or --zip flags.');
      process.exit(1);
    }

    // Validate that detached flag cannot be used with destination
    if (options.detached && options.destination) {
      consola.error('The --detached flag cannot be used with the --destination flag.');
      process.exit(1);
    }

    // Validate that detached flag cannot be used with failure summary
    if (options.detached && options.failureSummary) {
      consola.error('The --detached flag cannot be used with --failure-summary.');
      process.exit(1);
    }

    // Validate that detached flag cannot be used with share
    if (options.detached && options.share) {
      consola.error('The --detached flag cannot be used with --share. Sharing requires waiting for completion.');
      process.exit(1);
    }

    // Validate that share sub-flags cannot be used without share
    if (!options.share && (options.shareDescription !== undefined || options.shareExpiresInDays !== undefined)) {
      consola.error('The --share-description and --share-expires-in-days flags require --share.');
      process.exit(1);
    }

    // Validate that detached flag cannot be used with preview
    if (options.detached && options.preview) {
      consola.error('The --detached flag cannot be used with --preview. A preview requires waiting for completion.');
      process.exit(1);
    }

    // Validate that preview expiration cannot be used without preview
    if (!options.preview && options.previewExpiresInDays !== undefined) {
      consola.error('The --preview-expires-in-days flag requires --preview.');
      process.exit(1);
    }

    // Validate that channel and destination cannot be used together
    if (channels?.length && options.destination) {
      consola.error('The --channel and --destination flags cannot be used together.');
      process.exit(1);
    }

    // Validate the release notes before the build starts since they are only used for the deployment afterwards
    const releaseNotes = await parseReleaseNotes(options);
    // A preset may add the destination, so with a preset this check runs once the preset is read
    if (!options.preset) {
      assertReleaseNotesWithDestination({ destination: options.destination, releaseNotes });
    }

    // Validate that path, url, and gitRef cannot be used together
    if (sourcePath && gitRef) {
      consola.error('The --path and --git-ref flags cannot be used together.');
      process.exit(1);
    }
    if (url && gitRef) {
      consola.error('The --url and --git-ref flags cannot be used together.');
      process.exit(1);
    }
    if (url && sourcePath) {
      consola.error('The --url and --path flags cannot be used together.');
      process.exit(1);
    }

    // Validate url if provided
    if (url) {
      consola.warn('The --url option is experimental and may change in the future.');
    }

    // Validate path if provided
    if (sourcePath) {
      consola.warn('The --path option is experimental and may change in the future.');
      const resolvedPath = path.resolve(sourcePath);
      const pathReadable = await isReadable(resolvedPath);
      if (!pathReadable) {
        consola.error(`The path does not exist or is not accessible: ${resolvedPath}`);
        process.exit(1);
      }
      const pathIsDirectory = await isDirectory(resolvedPath);
      if (pathIsDirectory) {
        const packageJsonPath = path.join(resolvedPath, 'package.json');
        const packageJsonReadable = await isReadable(packageJsonPath);
        if (!packageJsonReadable) {
          consola.error(`The path must contain a package.json file: ${packageJsonPath}`);
          process.exit(1);
        }
      } else if (!zip.isZipped(resolvedPath)) {
        consola.error(`The path must be a folder or a zip file: ${resolvedPath}`);
        process.exit(1);
      }
    }

    // Prompt for app ID if not provided
    if (!appId) {
      if (!isInteractive()) {
        consola.error('You must provide an app ID when running in non-interactive environment.');
        process.exit(1);
      }
      const organizationId = await promptOrganizationSelection({ allowCreate: true });
      appId = await promptAppSelection(organizationId, { allowCreate: true });
    }

    // Derive platform from app type for single-platform apps
    if (!platform) {
      const app = await appsService.findOne({ appId });
      if (app.type === 'android' || app.type === 'ios') {
        platform = app.type;
      }
    }

    // Prompt for platform if not provided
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

    // Take every setting the user did not pass from the build preset
    let appBuildPreset: AppBuildPresetDto | undefined;
    if (options.preset) {
      const appBuildPresets = await appBuildPresetsService.findAll({
        appId,
        name: options.preset,
        platform,
        relations: 'appDestination',
      });
      appBuildPreset = appBuildPresets[0];
      if (!appBuildPreset) {
        consola.error('Build preset not found.');
        process.exit(1);
      }
      if (!sourcePath && !url && !gitRef) {
        gitRef = appBuildPreset.gitRef ?? undefined;
      }
      type ??= appBuildPreset.buildType ?? undefined;
      stack ??= appBuildPreset.buildStack ?? undefined;
      if (!destination && appBuildPreset.appDestinationId) {
        if (!appBuildPreset.appDestination) {
          consola.error('Destination not found.');
          process.exit(1);
        }
        destination = appBuildPreset.appDestination.name;
      }
      // The deployment to the destination waits for the build
      if (options.detached && destination) {
        consola.error('The --detached flag cannot be used with a build preset that has a destination.');
        process.exit(1);
      }
      assertReleaseNotesWithDestination({ destination, releaseNotes });
    }

    // Prompt for git ref if not provided and no path or url specified
    if (!sourcePath && !url && !gitRef) {
      if (!isInteractive()) {
        consola.error('You must provide a git ref, path, or url when running in non-interactive environment.');
        process.exit(1);
      }
      gitRef = await prompt('Enter the Git reference (branch, tag, or commit SHA):', {
        type: 'text',
      });
      if (!gitRef) {
        consola.error('You must provide a git ref.');
        process.exit(1);
      }
    }

    // Set default type based on platform if not provided
    if (!type) {
      if (platform === 'android') {
        type = 'debug';
      } else if (platform === 'ios') {
        type = 'simulator';
      }
    }

    // Validate type based on platform
    if (platform === 'ios' && !IOS_BUILD_TYPES.includes(type as any)) {
      consola.error(
        `Invalid build type for iOS. Supported values are: ${IOS_BUILD_TYPES.map((t) => `\`${t}\``).join(', ')}.`,
      );
      process.exit(1);
    }
    if (platform === 'android' && !ANDROID_BUILD_TYPES.includes(type as any)) {
      consola.error(
        `Invalid build type for Android. Supported values are: ${ANDROID_BUILD_TYPES.map((t) => `\`${t}\``).join(', ')}.`,
      );
      process.exit(1);
    }

    // Validate that channel is only used with web platform
    if (channels?.length && platform !== 'web') {
      consola.error('The --channel flag can only be used with the web platform.');
      process.exit(1);
    }

    // Validate that preview is only used with web platform
    if (options.preview && platform !== 'web') {
      consola.error('The --preview flag can only be used with web builds.');
      process.exit(1);
    }

    // Validate that destination is only used with non-web platforms
    if (options.destination && platform === 'web') {
      consola.error('The --destination flag cannot be used with the web platform.');
      process.exit(1);
    }

    // Validate that configuration is only used with the platforms that support it
    const supportsConfiguration = platform === 'android' || platform === 'ios';
    if (options.configuration && !supportsConfiguration) {
      consola.error('The --configuration flag can only be used with the android and ios platforms.');
      process.exit(1);
    }

    // Prompt for environment if not provided
    if (!environment && !options.preset && !options.yes && isInteractive()) {
      // @ts-ignore wait till https://github.com/unjs/consola/pull/280 is merged
      const selectEnvironment = await prompt('Do you want to select an environment?', {
        type: 'confirm',
        initial: false,
      });
      if (selectEnvironment) {
        const environments = await appEnvironmentsService.findAll({ appId });
        if (environments.length === 0) {
          consola.warn('No environments found for this app.');
        } else {
          // @ts-ignore wait till https://github.com/unjs/consola/pull/280 is merged
          environment = await prompt('Select the environment for the build:', {
            type: 'select',
            options: environments.map((env) => ({ label: env.name, value: env.name })),
          });
        }
      }
    }

    // Prompt for certificate if not provided
    if (!certificate && !options.preset && !options.yes && isInteractive()) {
      // @ts-ignore wait till https://github.com/unjs/consola/pull/280 is merged
      const selectCertificate = await prompt('Do you want to select a certificate?', {
        type: 'confirm',
        initial: false,
      });
      if (selectCertificate) {
        const certificates = await appCertificatesService.findAll({ appId, platform });
        if (certificates.length === 0) {
          consola.warn('No certificates found for this app.');
        } else {
          // @ts-ignore wait till https://github.com/unjs/consola/pull/280 is merged
          certificate = await prompt('Select the certificate for the build:', {
            type: 'select',
            options: certificates.map((cert) => ({ label: cert.name, value: cert.name })),
          });
        }
      }
    }

    // Prompt for configuration if not provided
    if (!configuration && supportsConfiguration && !options.preset && !options.yes && isInteractive()) {
      // @ts-ignore wait till https://github.com/unjs/consola/pull/280 is merged
      const selectConfiguration = await prompt('Do you want to select a native configuration?', {
        type: 'confirm',
        initial: false,
      });
      if (selectConfiguration) {
        const configurations = await appConfigurationsService.findAll({ appId });
        if (configurations.length === 0) {
          consola.warn('No native configurations found for this app.');
        } else {
          // @ts-ignore wait till https://github.com/unjs/consola/pull/280 is merged
          configuration = await prompt('Select the native configuration for the build:', {
            type: 'select',
            options: configurations.map((config) => ({ label: config.name, value: config.name })),
          });
        }
      }
    }

    // Parse ad hoc environment variables from inline and file
    const variablesMap = new Map<string, string>();
    if (options.variableFile) {
      const variableFileReadable = await isReadable(options.variableFile);
      if (!variableFileReadable) {
        consola.error(`The variable file does not exist or is not accessible: ${options.variableFile}`);
        process.exit(1);
      }
      const fileContent = await fs.readFile(options.variableFile, 'utf-8');
      const fileVariables = parseKeyValuePairs(fileContent);
      fileVariables.forEach((v) => variablesMap.set(v.key, v.value));
    }
    if (options.variable) {
      const inlineVariables = parseKeyValuePairs(options.variable.join('\n'));
      inlineVariables.forEach((v) => variablesMap.set(v.key, v.value));
    }
    const adHocEnvironmentVariables = variablesMap.size > 0 ? Object.fromEntries(variablesMap) : undefined;

    // Create build source from URL if provided
    let appBuildSourceId: string | undefined;
    if (url) {
      consola.start('Creating build source from URL...');
      const appBuildSource = await appBuildSourcesService.createFromUrl({ appId, fileUrl: url });
      appBuildSourceId = appBuildSource.id;
      consola.success('Build source created successfully.');
    }

    // Upload source files if path is provided
    if (sourcePath) {
      const resolvedPath = path.resolve(sourcePath);
      const sourcePathIsDirectory = await isDirectory(resolvedPath);
      let buffer: Buffer;
      if (sourcePathIsDirectory) {
        consola.start('Zipping source files...');
        buffer = await zip.zipFolderWithGitignore(resolvedPath);
      } else {
        buffer = await createBufferFromPath(resolvedPath);
      }
      consola.start('Uploading source files...');
      const appBuildSource = await appBuildSourcesService.createFromFile(
        {
          appId,
          fileSizeInBytes: buffer.byteLength,
          buffer,
          name: 'source.zip',
        },
        (currentPart, totalParts) => {
          consola.start(`Uploading source files (${currentPart}/${totalParts})...`);
        },
      );
      appBuildSourceId = appBuildSource.id;
      consola.success('Source files uploaded successfully.');
    }

    // Create the app build
    consola.start('Creating build...');
    const response = await appBuildsService.create({
      adHocEnvironmentVariables,
      appBuildSourceId,
      // NEVER send both the name and the id of a setting, since the API lets the id win over the name
      appCertificateId: certificate ? undefined : appBuildPreset?.appCertificateId,
      appCertificateName: certificate,
      appChannelIds: channels?.length ? undefined : appBuildPreset?.appChannelIds,
      appChannelNames: channels,
      appConfigurationId: configuration ? undefined : appBuildPreset?.appConfigurationId,
      appConfigurationName: configuration,
      appEnvironmentId: environment ? undefined : appBuildPreset?.appEnvironmentId,
      appEnvironmentName: environment,
      appId,
      stack,
      gitRef,
      platform,
      type,
    });
    consola.info(`Build ID: ${response.id}`);
    consola.info(`Build Number: ${response.numberAsString}`);
    const consoleBaseUrl = await configService.getValueForKey('CONSOLE_BASE_URL');
    consola.info(`Build URL: ${consoleBaseUrl}/apps/${appId}/builds/${response.id}`);
    consola.success('Build created successfully.');
    if (channels?.length) {
      consola.info(
        `The build will be deployed to the following ${channels.length === 1 ? 'channel' : 'channels'} once it succeeds: ${channels.join(', ')}.`,
      );
    }

    // Wait for build job to complete by default, unless --detached flag is set
    const shouldWait = !options.detached;
    if (shouldWait) {
      await waitForJobCompletion({
        jobId: response.jobId,
        onFailed: () =>
          offerJobFailureSummary({
            jobId: response.jobId,
            requested: !!options.failureSummary,
            command: `npx @capawesome/cli apps:builds:failure-summary --app-id ${appId} --build-id ${response.id}`,
          }),
      });
      const appBuild = await appBuildsService.findOne({
        appId,
        appBuildId: response.id,
        relations: 'appBuildArtifacts',
      });

      consola.info(`Build ID: ${response.id}`);
      consola.info(`Build Number: ${response.numberAsString}`);
      consola.info(`Build URL: ${consoleBaseUrl}/apps/${appId}/builds/${response.id}`);
      consola.success('Build completed successfully.');
      console.log();

      // Download artifacts if flags are set
      for (const artifactType of APP_BUILD_ARTIFACT_TYPES_BY_PLATFORM[platform]) {
        const option = options[artifactType];
        if (option) {
          await handleAppBuildArtifactDownload({
            appId,
            buildId: response.id,
            buildArtifacts: appBuild.appBuildArtifacts,
            artifactType,
            formFactor: options.formFactor,
            filePath: typeof option === 'string' ? option : undefined,
          });
        }
      }
      // Create a public share link if requested
      let appBuildShare: { id: string; qrCodeUrl: string; webUrl: string; expiresAt: string | null } | undefined;
      if (options.share) {
        const expiresAt =
          options.shareExpiresInDays !== undefined ? resolveExpiresAt(options.shareExpiresInDays) : undefined;
        const createdShare = await appBuildsService.createShare({
          appId,
          appBuildId: response.id,
          description: options.shareDescription,
          expiresAt,
        });
        const shareUrls = await getAppBuildShareUrls(createdShare.id);
        appBuildShare = {
          id: createdShare.id,
          qrCodeUrl: shareUrls.qrCodeUrl,
          webUrl: shareUrls.webUrl,
          expiresAt: createdShare.expiresAt,
        };
        if (!json) {
          consola.success('Build shared successfully.');
          consola.info(`Share URL: ${shareUrls.webUrl}`);
        }
      }

      // Create a preview if requested
      let appPreview: (AppPreviewDto & { qrCodeUrl: string; url: string }) | undefined;
      if (options.preview) {
        const expiresAt =
          options.previewExpiresInDays !== undefined ? resolveExpiresAt(options.previewExpiresInDays) : undefined;
        const createdAppPreview = await appPreviewsService.create({ appId, appBuildId: response.id, expiresAt });
        const { qrCodeUrl, url } = await getAppPreviewUrls(createdAppPreview.id);
        appPreview = { ...createdAppPreview, qrCodeUrl, url };
        if (!json) {
          consola.success('Preview created successfully.');
          consola.info(`Preview URL: ${url}`);
          consola.info(`Preview QR Code URL: ${qrCodeUrl}`);
          if (createdAppPreview.expiresAt) {
            consola.info(`Preview Expires At: ${createdAppPreview.expiresAt}`);
          }
        }
      }

      // Create deployment if destination is set
      if (destination) {
        await (
          await import('@/commands/apps/deployments/create.js').then((mod) => mod.default)
        ).action(
          {
            appId,
            buildId: response.id,
            destination,
            releaseNotes: options.releaseNotes,
            releaseNotesFile: options.releaseNotesFile,
            releaseNotesLocale: options.releaseNotesLocale,
          },
          undefined,
        );
      }

      // Output JSON if json flag is set
      if (json) {
        console.log(
          JSON.stringify(
            {
              id: response.id,
              numberAsString: response.numberAsString,
              ...(appBuildShare ? { appBuildShare } : {}),
              ...(appPreview ? { appPreview } : {}),
            },
            null,
            2,
          ),
        );
      }
    } else {
      if (json) {
        console.log(
          JSON.stringify(
            {
              id: response.id,
              numberAsString: response.numberAsString,
            },
            null,
            2,
          ),
        );
      } else {
        consola.info(`Build ID: ${response.id}`);
        consola.info(`Build Number: ${response.numberAsString}`);
        consola.info(`Build URL: ${consoleBaseUrl}/apps/${appId}/builds/${response.id}`);
        consola.success('Build started successfully.');
      }
    }
  }),
});

function assertReleaseNotesWithDestination({
  destination,
  releaseNotes,
}: {
  destination?: string;
  releaseNotes?: Record<string, string>;
}) {
  if (releaseNotes && !destination) {
    consola.error('The --release-notes, --release-notes-file, and --release-notes-locale flags require --destination.');
    process.exit(1);
  }
}
