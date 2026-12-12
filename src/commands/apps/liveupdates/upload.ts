import { MAX_CONCURRENT_FILE_UPLOADS } from '@/config/index.js';
import appBundleFilesService from '@/services/app-bundle-files.js';
import appBundlesService from '@/services/app-bundles.js';
import appsService from '@/services/apps.js';
import configService from '@/services/config.js';
import { AppBundleFileDto } from '@/types/app-bundle-file.js';
import { resolveAndroidAppVersionLimits, resolveIosAppVersionLimits } from '@/utils/app-version-limits.js';
import { withAuth } from '@/utils/auth.js';
import { stringOption } from '@/utils/cli-options.js';
import { parseCustomProperties } from '@/utils/custom-properties.js';
import { defineCommand, defineOptions } from 'zodline';
import {
  createBufferFromPath,
  createBufferFromReadStream,
  createBufferFromString,
  isPrivateKeyContent,
} from '@/utils/buffer.js';
import { isInteractive } from '@/utils/environment.js';
import {
  directoryContainsSourceMaps,
  directoryContainsSymlinks,
  isReadable,
  getFilesInDirectoryAndSubdirectories,
  isDirectory,
  readFileFromDirectory,
} from '@/utils/file.js';
import { createHash } from '@/utils/hash.js';
import { generateManifestJson } from '@/utils/manifest.js';
import { formatPrivateKey } from '@/utils/private-key.js';
import { prompt, promptAppSelection, promptOrganizationSelection } from '@/utils/prompt.js';
import { createSignature } from '@/utils/signature.js';
import zip from '@/utils/zip.js';
import consola from 'consola';
import { createReadStream } from 'fs';
import pathModule from 'path';
import { z } from 'zod';

export default defineCommand({
  description: 'Upload a locally built bundle to Capawesome Cloud.',
  options: defineOptions(
    z.object({
      androidMax: z.coerce
        .string()
        .optional()
        .describe(
          'The maximum Android version that the bundle supports. A version name (`versionName`) such as `1.2.3`, or a version code (`versionCode`) if the app still uses version codes.',
        ),
      androidMin: z.coerce
        .string()
        .optional()
        .describe(
          'The minimum Android version that the bundle supports. A version name (`versionName`) such as `1.2.3`, or a version code (`versionCode`) if the app still uses version codes.',
        ),
      androidEq: z.coerce
        .string()
        .optional()
        .describe(
          'The exact Android version of the native binary that already includes this bundle. A version name (`versionName`) such as `1.2.3`, or a version code (`versionCode`) if the app still uses version codes. Devices on that version do not download it while they run their built-in bundle.',
        ),
      appId: z
        .string({
          message: 'App ID must be a UUID.',
        })
        .uuid({
          message: 'App ID must be a UUID.',
        })
        .optional()
        .describe('App ID to deploy to.'),
      artifactType: z
        .enum(['manifest', 'zip'], {
          message: 'Invalid artifact type. Must be either `manifest` or `zip`.',
        })
        .optional()
        .describe('The type of artifact to deploy. Must be either `manifest` or `zip`. The default is `zip`.')
        .default('zip'),
      channel: stringOption.describe('Channel to associate the bundle with.'),
      commitMessage: z
        .string()
        .optional()
        .describe('The commit message related to the bundle. Deprecated, use `--git-ref` instead.'),
      commitRef: z
        .string()
        .optional()
        .describe('The commit ref related to the bundle. Deprecated, use `--git-ref` instead.'),
      commitSha: z
        .string()
        .optional()
        .describe('The commit sha related to the bundle. Deprecated, use `--git-ref` instead.'),
      customProperty: z
        .array(z.string().min(1).max(100))
        .max(10)
        .optional()
        .describe(
          'A custom property to assign to the bundle. Must be in the format `key=value`. Can be specified multiple times.',
        ),
      electronMax: z
        .string()
        .optional()
        .describe(
          'The maximum Electron app version (`app.getVersion()`, from `electron/package.json`) that the bundle supports. Must be in the format `major[.minor[.patch]]`. Prerelease suffixes are not supported.',
        ),
      electronMin: z
        .string()
        .optional()
        .describe(
          'The minimum Electron app version (`app.getVersion()`, from `electron/package.json`) that the bundle supports. Must be in the format `major[.minor[.patch]]`. Prerelease suffixes are not supported.',
        ),
      electronEq: z
        .string()
        .optional()
        .describe(
          'The exact Electron app version (`app.getVersion()`, from `electron/package.json`) of the native binary that already includes this bundle. Devices on that version do not download it while they run their built-in bundle. The value must be in the format `major[.minor[.patch]]`. Prerelease suffixes are not supported.',
        ),
      expiresInDays: z.coerce
        .number({
          message: 'Expiration days must be an integer.',
        })
        .int({
          message: 'Expiration days must be an integer.',
        })
        .optional()
        .describe('The number of days until the bundle is automatically deleted.'),
      gitRef: z
        .string()
        .optional()
        .describe('The Git reference (branch, tag, or commit SHA) to associate with the bundle.'),
      iosMax: z
        .string()
        .optional()
        .describe(
          'The maximum iOS version that the bundle supports. A version name (`CFBundleShortVersionString`) such as `1.2.3`, or a version code (`CFBundleVersion`) if the app still uses version codes.',
        ),
      iosMin: z
        .string()
        .optional()
        .describe(
          'The minimum iOS version that the bundle supports. A version name (`CFBundleShortVersionString`) such as `1.2.3`, or a version code (`CFBundleVersion`) if the app still uses version codes.',
        ),
      iosEq: z
        .string()
        .optional()
        .describe(
          'The exact iOS version of the native binary that already includes this bundle. A version name (`CFBundleShortVersionString`) such as `1.2.3`, or a version code (`CFBundleVersion`) if the app still uses version codes. Devices on that version do not download it while they run their built-in bundle.',
        ),
      json: z.boolean().optional().describe('Output in JSON format.'),
      path: z
        .string()
        .optional()
        .describe('Path to the bundle to upload. Must be a folder (e.g. `www` or `dist`) or a zip file.'),
      privateKey: z
        .string()
        .optional()
        .describe(
          'The private key to sign the bundle with. Can be a file path to a .pem file or the private key content as plain text.',
        ),
      rolloutPercentage: z.coerce
        .number()
        .int({
          message: 'Percentage must be an integer.',
        })
        .min(0, {
          message: 'Percentage must be at least 0.',
        })
        .max(100, {
          message: 'Percentage must be at most 100.',
        })
        .optional()
        .describe('The percentage of devices to deploy the bundle to. Must be an integer between 0 and 100.'),
      yes: z.boolean().optional().describe('Skip confirmation prompt.'),
    }),
    { y: 'yes' },
  ),
  action: withAuth(async (options, args) => {
    let {
      androidEq,
      androidMax,
      androidMin,
      appId,
      artifactType,
      channel,
      commitMessage,
      commitRef,
      commitSha,
      customProperty,
      electronEq,
      electronMax,
      electronMin,
      expiresInDays,
      gitRef,
      iosEq,
      iosMax,
      iosMin,
      json,
      path,
      privateKey,
      rolloutPercentage,
    } = options;

    if (expiresInDays) {
      consola.warn(
        'The `--expires-in-days` option is deprecated and will be removed in a future version. Bundle expiration is now managed by the data retention policy of your organization billing plan.',
      );
    }

    // Prompt for path if not provided
    if (!path) {
      if (!isInteractive()) {
        consola.error('You must provide a path when running in non-interactive environment.');
        process.exit(1);
      }
      consola.warn('Make sure you have built your web assets before uploading (e.g., `npm run build`).');
      path = await prompt('Enter the path to the web assets directory (e.g., `dist` or `www`):', {
        type: 'text',
      });
      if (!path) {
        consola.error('You must provide a path to the app bundle.');
        process.exit(1);
      }
    }

    // Validate the provided path
    const pathReadable = await isReadable(path);
    if (!pathReadable) {
      consola.error(`The path does not exist or is not accessible: ${path}`);
      process.exit(1);
    }

    // Check if the directory contains an index.html file
    const pathIsDirectory = await isDirectory(path);
    if (pathIsDirectory) {
      const files = await getFilesInDirectoryAndSubdirectories(path);
      const indexHtml = files.find((file) => file.href === 'index.html');
      if (!indexHtml) {
        consola.error('The directory must contain an `index.html` file.');
        process.exit(1);
      }
    } else if (zip.isZipped(path)) {
      // No-op
    } else {
      consola.error('The path must be either a folder or a zip file.');
      process.exit(1);
    }

    // Check for symlinks
    if (pathIsDirectory) {
      const containsSymlinks = await directoryContainsSymlinks(path);
      if (containsSymlinks) {
        consola.warn('Symbolic links were detected in the specified path. Symbolic links are skipped during upload.');
      }
    }
    // Check for source maps
    if (pathIsDirectory) {
      const containsSourceMaps = await directoryContainsSourceMaps(path);
      if (containsSourceMaps) {
        consola.warn(
          'Source map files were detected in the specified path. Source maps should not be distributed to end users as they expose your original source code and increase the download size. Consider excluding source map files from your build output.',
        );
      }
    }

    // Check that the path is a directory when creating a bundle with an artifact type of manifest
    if (artifactType === 'manifest') {
      const pathIsDirectory = await isDirectory(path);
      if (!pathIsDirectory) {
        consola.error('The path must be a folder when creating a bundle with an artifact type of `manifest`.');
        process.exit(1);
      }
      consola.warn(
        'The `zip` artifact type is faster and more efficient for most apps. The `manifest` type can result in longer downloads and more network requests if your files change frequently between builds. Learn more: https://capawesome.io/cloud/live-updates/advanced/delta-updates/',
      );
    }

    // Prompt for appId if not provided
    if (!appId) {
      if (!isInteractive()) {
        consola.error('You must provide an app ID when running in non-interactive environment.');
        process.exit(1);
      }
      const organizationId = await promptOrganizationSelection({ allowCreate: true });
      appId = await promptAppSelection(organizationId, { allowCreate: true });
    }

    // Prompt for channel if interactive
    if (!channel && !options.yes && isInteractive()) {
      const shouldDeployToChannel = await prompt('Do you want to deploy to a specific channel?', {
        type: 'confirm',
        initial: false,
      });
      if (shouldDeployToChannel) {
        channel = await prompt('Enter the channel name:', {
          type: 'text',
        });
        if (!channel) {
          consola.error('The channel name must be at least one character long.');
          process.exit(1);
        }
      }
    }

    // Create the private key buffer
    let privateKeyBuffer: Buffer | undefined;
    if (privateKey) {
      if (isPrivateKeyContent(privateKey)) {
        // Handle plain text private key content
        const formattedPrivateKey = formatPrivateKey(privateKey);
        privateKeyBuffer = createBufferFromString(formattedPrivateKey);
      } else if (privateKey.endsWith('.pem')) {
        // Handle file path
        const privateKeyReadable = await isReadable(privateKey);
        if (privateKeyReadable) {
          const keyBuffer = await createBufferFromPath(privateKey);
          const keyContent = keyBuffer.toString('utf8');
          const formattedPrivateKey = formatPrivateKey(keyContent);
          privateKeyBuffer = createBufferFromString(formattedPrivateKey);
        } else {
          consola.error(`The private key file does not exist or is not accessible: ${privateKey}`);
          process.exit(1);
        }
      } else {
        consola.error('Private key must be either a path to a .pem file or the private key content as plain text.');
        process.exit(1);
      }
    }

    // Get app details for confirmation
    const app = await appsService.findOne({ appId });
    const appName = app.name;

    // Final confirmation before uploading
    if (!options.yes && isInteractive()) {
      const relativePath = pathModule.relative(process.cwd(), path);
      const confirmed = await prompt(
        `Are you sure you want to upload a bundle from path "${relativePath}" for app "${appName}" (${appId})?`,
        {
          type: 'confirm',
        },
      );
      if (!confirmed) {
        consola.info('Bundle upload cancelled.');
        process.exit(0);
      }
    }

    // Create the app bundle
    consola.start('Creating bundle...');
    const createBundleResponse = await appBundlesService.create({
      appId,
      artifactType,
      channelName: channel,
      ...resolveAndroidAppVersionLimits(app, { eq: androidEq, max: androidMax, min: androidMin }),
      ...resolveIosAppVersionLimits(app, { eq: iosEq, max: iosMax, min: iosMin }),
      eqElectronAppVersionName: electronEq,
      gitCommitMessage: commitMessage,
      gitCommitRef: commitRef,
      gitCommitSha: commitSha,
      gitRef,
      customProperties: parseCustomProperties(customProperty),
      maxElectronAppVersionName: electronMax,
      minElectronAppVersionName: electronMin,
      // Convert percentage from 0-100 to 0-1 for API
      rolloutPercentage: (rolloutPercentage ?? 100) / 100,
    });

    let appBundleFileId: string | undefined;
    // Upload the app bundle files
    if (artifactType === 'manifest') {
      await uploadFiles({ appId, appBundleId: createBundleResponse.id, path, privateKeyBuffer });
    } else {
      const result = await uploadZip({ appId, appBundleId: createBundleResponse.id, path, privateKeyBuffer });
      appBundleFileId = result.appBundleFileId;
    }

    // Update the app bundle
    consola.start('Updating bundle...');
    const updateBundleResponse = await appBundlesService.update({
      appBundleFileId,
      appId,
      artifactStatus: 'ready',
      appBundleId: createBundleResponse.id,
    });

    consola.info(`Build Artifact ID: ${createBundleResponse.id}`);
    if (updateBundleResponse.appDeploymentId) {
      const consoleBaseUrl = await configService.getValueForKey('CONSOLE_BASE_URL');
      consola.info(
        `Deployment URL: ${consoleBaseUrl}/apps/${appId}/deployments/${updateBundleResponse.appDeploymentId}`,
      );
    }
    consola.success('Live Update successfully uploaded.');

    if (json) {
      console.log(
        JSON.stringify(
          {
            appBuildId: createBundleResponse.appBuildId,
            appBuildArtifactId: createBundleResponse.id,
          },
          null,
          2,
        ),
      );
    }
  }),
});

const uploadFile = async (options: {
  appId: string;
  appBundleId: string;
  buffer: Buffer;
  href?: string;
  mimeType: string;
  name: string;
  onProgress?: (completedParts: number, totalParts: number) => void;
  privateKeyBuffer: Buffer | undefined;
  retryOnFailure?: boolean;
}): Promise<AppBundleFileDto> => {
  let { appId, appBundleId, buffer, href, mimeType, name, onProgress, privateKeyBuffer, retryOnFailure } = options;

  try {
    // Generate checksum
    const hash = await createHash(buffer);
    // Sign the bundle
    let signature: string | undefined;
    if (privateKeyBuffer) {
      try {
        signature = await createSignature(privateKeyBuffer, buffer);
      } catch {
        consola.error(
          'Failed to parse the private key. Make sure the private key is a valid PEM-formatted key and is not encrypted.',
        );
        process.exit(1);
      }
    }
    // Create the multipart upload
    return await appBundleFilesService.create(
      {
        appId,
        appBundleId,
        buffer,
        checksum: hash,
        href,
        mimeType,
        name,
        signature,
      },
      onProgress,
    );
  } catch (error) {
    if (retryOnFailure) {
      return uploadFile({
        ...options,
        retryOnFailure: false,
      });
    }
    throw error;
  }
};

const uploadFiles = async (options: {
  appId: string;
  appBundleId: string;
  path: string;
  privateKeyBuffer: Buffer | undefined;
}) => {
  let { appId, appBundleId, path, privateKeyBuffer } = options;

  // Generate the manifest file
  await generateManifestJson(path);
  // Get all files in the directory
  const files = await getFilesInDirectoryAndSubdirectories(path);
  // Iterate over each file
  let fileIndex = 0;
  const uploadNextFile = async () => {
    if (fileIndex >= files.length) {
      return;
    }

    const file = files[fileIndex] as { href: string; mimeType: string; name: string; path: string };
    fileIndex++;

    consola.start(`Uploading file (${fileIndex}/${files.length})...`);
    const buffer = await readFileFromDirectory(file.path);

    await uploadFile({
      appId,
      appBundleId: appBundleId,
      buffer,
      href: file.href,
      mimeType: file.mimeType,
      name: file.name,
      privateKeyBuffer: privateKeyBuffer,
      retryOnFailure: true,
    });
    await uploadNextFile();
  };

  const uploadPromises = Array.from({ length: MAX_CONCURRENT_FILE_UPLOADS });
  for (let i = 0; i < MAX_CONCURRENT_FILE_UPLOADS; i++) {
    uploadPromises[i] = uploadNextFile();
  }
  await Promise.all(uploadPromises);
};

const uploadZip = async (options: {
  appId: string;
  appBundleId: string;
  path: string;
  privateKeyBuffer: Buffer | undefined;
}): Promise<{ appBundleFileId: string }> => {
  let { appId, appBundleId, path, privateKeyBuffer } = options;

  // Read the zip file
  let fileBuffer;
  if (zip.isZipped(path)) {
    const readStream = createReadStream(path);
    fileBuffer = await createBufferFromReadStream(readStream);
  } else {
    consola.start('Zipping folder...');
    fileBuffer = await zip.zipFolder(path);
  }
  // Upload the zip file
  consola.start('Uploading file...');
  const result = await uploadFile({
    appId,
    appBundleId: appBundleId,
    buffer: fileBuffer,
    mimeType: 'application/zip',
    name: 'bundle.zip',
    onProgress: (completed, total) => {
      consola.start(`Uploading file (part ${completed}/${total})...`);
    },
    privateKeyBuffer: privateKeyBuffer,
  });
  return {
    appBundleFileId: result.id,
  };
};
