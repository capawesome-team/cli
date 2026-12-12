import appBuildsService from '@/services/app-builds.js';
import appsService from '@/services/apps.js';
import { AppBuildDto } from '@/types/app-build.js';
import { AppLiveUpdateNativeVersionType } from '@/types/app.js';
import { resolveAndroidAppVersionLimits, resolveIosAppVersionLimits } from '@/utils/app-version-limits.js';
import { withAuth } from '@/utils/auth.js';
import { isInteractive } from '@/utils/environment.js';
import consola from 'consola';
import { z } from 'zod';
import { defineCommand, defineOptions } from 'zodline';

export default defineCommand({
  description: 'Set native version constraints on a web build.',
  options: defineOptions(
    z.object({
      appId: z
        .string({
          message: 'App ID must be a UUID.',
        })
        .uuid({
          message: 'App ID must be a UUID.',
        })
        .optional()
        .describe('The app ID of the build.'),
      buildId: z
        .string({
          message: 'Build ID must be a UUID.',
        })
        .uuid({
          message: 'Build ID must be a UUID.',
        })
        .optional()
        .describe('The build ID to update.'),
      androidEq: z.coerce
        .string()
        .optional()
        .describe(
          'The exact Android version of the native binary that already includes this build. A version name (`versionName`) such as `1.2.3`, or a version code (`versionCode`) if the app still uses version codes. Devices on that version do not download it while they run their built-in bundle.',
        ),
      androidMax: z.coerce
        .string()
        .optional()
        .describe(
          'The maximum Android version that the build supports. A version name (`versionName`) such as `1.2.3`, or a version code (`versionCode`) if the app still uses version codes.',
        ),
      androidMin: z.coerce
        .string()
        .optional()
        .describe(
          'The minimum Android version that the build supports. A version name (`versionName`) such as `1.2.3`, or a version code (`versionCode`) if the app still uses version codes.',
        ),
      iosEq: z
        .string()
        .optional()
        .describe(
          'The exact iOS version of the native binary that already includes this build. A version name (`CFBundleShortVersionString`) such as `1.2.3`, or a version code (`CFBundleVersion`) if the app still uses version codes. Devices on that version do not download it while they run their built-in bundle.',
        ),
      iosMax: z
        .string()
        .optional()
        .describe(
          'The maximum iOS version that the build supports. A version name (`CFBundleShortVersionString`) such as `1.2.3`, or a version code (`CFBundleVersion`) if the app still uses version codes.',
        ),
      iosMin: z
        .string()
        .optional()
        .describe(
          'The minimum iOS version that the build supports. A version name (`CFBundleShortVersionString`) such as `1.2.3`, or a version code (`CFBundleVersion`) if the app still uses version codes.',
        ),
    }),
  ),
  action: withAuth(async (options) => {
    const { appId, buildId, androidEq, androidMax, androidMin, iosEq, iosMax, iosMin } = options;

    if (!appId) {
      if (!isInteractive()) {
        consola.error('You must provide an app ID when running in non-interactive environment.');
        process.exit(1);
      }
      consola.error('You must provide an app ID with the `--app-id` flag.');
      process.exit(1);
    }

    if (!buildId) {
      if (!isInteractive()) {
        consola.error('You must provide a build ID when running in non-interactive environment.');
        process.exit(1);
      }
      consola.error('You must provide a build ID with the `--build-id` flag.');
      process.exit(1);
    }

    const app = await appsService.findOne({ appId });
    const appBuild = await appBuildsService.findOne({ appId, appBuildId: buildId });

    consola.start('Setting native version constraints...');
    await appBuildsService.update({
      appId,
      appBuildId: buildId,
      ...resolveAndroidAppVersionLimits(app, { eq: androidEq, max: androidMax, min: androidMin }),
      ...resolveIosAppVersionLimits(app, { eq: iosEq, max: iosMax, min: iosMin }),
    });

    consola.success('Native version constraints set successfully.');

    const replacedType = app.liveUpdateNativeVersionType === 'version_code' ? 'version_name' : 'version_code';
    if ((androidEq || androidMax || androidMin) && hasAndroidAppVersionLimits(appBuild, { type: replacedType })) {
      warnAboutReplacedAppVersionLimits({ platform: 'Android', type: replacedType });
    }
    if ((iosEq || iosMax || iosMin) && hasIosAppVersionLimits(appBuild, { type: replacedType })) {
      warnAboutReplacedAppVersionLimits({ platform: 'iOS', type: replacedType });
    }
  }),
});

const hasAndroidAppVersionLimits = (appBuild: AppBuildDto, { type }: { type: AppLiveUpdateNativeVersionType }) => {
  if (type === 'version_code') {
    return Boolean(
      appBuild.eqAndroidAppVersionCode || appBuild.maxAndroidAppVersionCode || appBuild.minAndroidAppVersionCode,
    );
  }
  return Boolean(
    appBuild.eqAndroidAppVersionName || appBuild.maxAndroidAppVersionName || appBuild.minAndroidAppVersionName,
  );
};

const hasIosAppVersionLimits = (appBuild: AppBuildDto, { type }: { type: AppLiveUpdateNativeVersionType }) => {
  if (type === 'version_code') {
    return Boolean(appBuild.eqIosAppVersionCode || appBuild.maxIosAppVersionCode || appBuild.minIosAppVersionCode);
  }
  return Boolean(appBuild.eqIosAppVersionName || appBuild.maxIosAppVersionName || appBuild.minIosAppVersionName);
};

const warnAboutReplacedAppVersionLimits = ({
  platform,
  type,
}: {
  platform: 'Android' | 'iOS';
  type: AppLiveUpdateNativeVersionType;
}) => {
  const typeName = type === 'version_code' ? 'version code' : 'version name';
  consola.warn(
    `The limits by ${typeName} for ${platform} were replaced. Learn more: https://capawesome.io/docs/cloud/live-updates/bundles/#move-from-version-codes-to-version-names`,
  );
};
