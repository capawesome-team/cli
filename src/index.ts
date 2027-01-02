#!/usr/bin/env node
import configService from '@/services/config.js';
import telemetryService from '@/services/telemetry.js';
import updateService from '@/services/update.js';
import { getMessageFromUnknownError, UserError } from '@/utils/error.js';
import userConfig from '@/utils/user-config.js';
import * as Sentry from '@sentry/node';
import { AxiosError } from 'axios';
import consola from 'consola';
import { createRequire } from 'module';
import { ZodError } from 'zod';
import { defineConfig, processConfig, ZodlineError } from 'zodline';
const require = createRequire(import.meta.url);
const pkg = require('../package.json');

const config = defineConfig({
  meta: {
    name: pkg.name,
    version: pkg.version,
    description: pkg.description,
  },
  commands: {
    whoami: await import('@/commands/whoami.js').then((mod) => mod.default),
    login: await import('@/commands/login.js').then((mod) => mod.default),
    logout: await import('@/commands/logout.js').then((mod) => mod.default),
    doctor: await import('@/commands/doctor.js').then((mod) => mod.default),
    api: await import('@/commands/api.js').then((mod) => mod.default),
    'apps:create': await import('@/commands/apps/create.js').then((mod) => mod.default),
    'apps:delete': await import('@/commands/apps/delete.js').then((mod) => mod.default),
    'apps:get': await import('@/commands/apps/get.js').then((mod) => mod.default),
    // Relative path because tsc-alias fails to rewrite the alias after the key `'apps:import'`
    'apps:import': await import('./commands/apps/import.js').then((mod) => mod.default),
    'apps:link': await import('@/commands/apps/link.js').then((mod) => mod.default),
    'apps:list': await import('@/commands/apps/list.js').then((mod) => mod.default),
    'apps:transfer': await import('@/commands/apps/transfer.js').then((mod) => mod.default),
    'apps:unlink': await import('@/commands/apps/unlink.js').then((mod) => mod.default),
    'apps:update': await import('@/commands/apps/update.js').then((mod) => mod.default),
    'apps:automations:create': await import('@/commands/apps/automations/create.js').then((mod) => mod.default),
    'apps:automations:delete': await import('@/commands/apps/automations/delete.js').then((mod) => mod.default),
    'apps:automations:get': await import('@/commands/apps/automations/get.js').then((mod) => mod.default),
    'apps:automations:list': await import('@/commands/apps/automations/list.js').then((mod) => mod.default),
    'apps:automations:update': await import('@/commands/apps/automations/update.js').then((mod) => mod.default),
    'apps:buildpresets:create': await import('@/commands/apps/buildpresets/create.js').then((mod) => mod.default),
    'apps:buildpresets:delete': await import('@/commands/apps/buildpresets/delete.js').then((mod) => mod.default),
    'apps:buildpresets:get': await import('@/commands/apps/buildpresets/get.js').then((mod) => mod.default),
    'apps:buildpresets:list': await import('@/commands/apps/buildpresets/list.js').then((mod) => mod.default),
    'apps:buildpresets:update': await import('@/commands/apps/buildpresets/update.js').then((mod) => mod.default),
    'apps:builds:cancel': await import('@/commands/apps/builds/cancel.js').then((mod) => mod.default),
    'apps:builds:create': await import('@/commands/apps/builds/create.js').then((mod) => mod.default),
    'apps:builds:failure-summary': await import('@/commands/apps/builds/failure-summary.js').then((mod) => mod.default),
    'apps:builds:get': await import('@/commands/apps/builds/get.js').then((mod) => mod.default),
    'apps:builds:list': await import('@/commands/apps/builds/list.js').then((mod) => mod.default),
    'apps:builds:logs': await import('@/commands/apps/builds/logs.js').then((mod) => mod.default),
    'apps:builds:run': await import('@/commands/apps/builds/run.js').then((mod) => mod.default),
    'apps:builds:share': await import('@/commands/apps/builds/share.js').then((mod) => mod.default),
    'apps:builds:unshare': await import('@/commands/apps/builds/unshare.js').then((mod) => mod.default),
    'apps:builds:download': await import('@/commands/apps/builds/download.js').then((mod) => mod.default),
    'apps:bundles:create': await import('@/commands/apps/bundles/create.js').then((mod) => mod.default),
    'apps:bundles:delete': await import('@/commands/apps/bundles/delete.js').then((mod) => mod.default),
    'apps:bundles:update': await import('@/commands/apps/bundles/update.js').then((mod) => mod.default),
    'apps:certificates:create': await import('@/commands/apps/certificates/create.js').then((mod) => mod.default),
    'apps:certificates:delete': await import('@/commands/apps/certificates/delete.js').then((mod) => mod.default),
    'apps:certificates:get': await import('@/commands/apps/certificates/get.js').then((mod) => mod.default),
    'apps:certificates:list': await import('@/commands/apps/certificates/list.js').then((mod) => mod.default),
    'apps:certificates:update': await import('@/commands/apps/certificates/update.js').then((mod) => mod.default),
    'apps:channels:create': await import('@/commands/apps/channels/create.js').then((mod) => mod.default),
    'apps:channels:delete': await import('@/commands/apps/channels/delete.js').then((mod) => mod.default),
    'apps:channels:get': await import('@/commands/apps/channels/get.js').then((mod) => mod.default),
    'apps:channels:list': await import('@/commands/apps/channels/list.js').then((mod) => mod.default),
    'apps:channels:pause': await import('@/commands/apps/channels/pause.js').then((mod) => mod.default),
    'apps:channels:resume': await import('@/commands/apps/channels/resume.js').then((mod) => mod.default),
    'apps:channels:update': await import('@/commands/apps/channels/update.js').then((mod) => mod.default),
    'apps:configurations:create': await import('@/commands/apps/configurations/create.js').then((mod) => mod.default),
    'apps:configurations:delete': await import('@/commands/apps/configurations/delete.js').then((mod) => mod.default),
    'apps:configurations:get': await import('@/commands/apps/configurations/get.js').then((mod) => mod.default),
    'apps:configurations:list': await import('@/commands/apps/configurations/list.js').then((mod) => mod.default),
    'apps:configurations:update': await import('@/commands/apps/configurations/update.js').then((mod) => mod.default),
    'apps:deployments:create': await import('@/commands/apps/deployments/create.js').then((mod) => mod.default),
    'apps:deployments:cancel': await import('@/commands/apps/deployments/cancel.js').then((mod) => mod.default),
    'apps:deployments:failure-summary': await import('@/commands/apps/deployments/failure-summary.js').then(
      (mod) => mod.default,
    ),
    'apps:deployments:get': await import('@/commands/apps/deployments/get.js').then((mod) => mod.default),
    'apps:deployments:list': await import('@/commands/apps/deployments/list.js').then((mod) => mod.default),
    'apps:deployments:logs': await import('@/commands/apps/deployments/logs.js').then((mod) => mod.default),
    'apps:destinations:create': await import('@/commands/apps/destinations/create.js').then((mod) => mod.default),
    'apps:destinations:delete': await import('@/commands/apps/destinations/delete.js').then((mod) => mod.default),
    'apps:destinations:get': await import('@/commands/apps/destinations/get.js').then((mod) => mod.default),
    'apps:destinations:list': await import('@/commands/apps/destinations/list.js').then((mod) => mod.default),
    'apps:destinations:update': await import('@/commands/apps/destinations/update.js').then((mod) => mod.default),
    'apps:devices:delete': await import('@/commands/apps/devices/delete.js').then((mod) => mod.default),
    'apps:devices:forcechannel': await import('@/commands/apps/devices/forcechannel.js').then((mod) => mod.default),
    'apps:devices:probe': await import('@/commands/apps/devices/probe.js').then((mod) => mod.default),
    'apps:devices:unforcechannel': await import('@/commands/apps/devices/unforcechannel.js').then((mod) => mod.default),
    'apps:environments:create': await import('@/commands/apps/environments/create.js').then((mod) => mod.default),
    'apps:environments:delete': await import('@/commands/apps/environments/delete.js').then((mod) => mod.default),
    'apps:environments:get': await import('@/commands/apps/environments/get.js').then((mod) => mod.default),
    'apps:environments:list': await import('@/commands/apps/environments/list.js').then((mod) => mod.default),
    'apps:environments:set': await import('@/commands/apps/environments/set.js').then((mod) => mod.default),
    'apps:environments:unset': await import('@/commands/apps/environments/unset.js').then((mod) => mod.default),
    'apps:liveupdates:bundle': await import('@/commands/apps/liveupdates/bundle.js').then((mod) => mod.default),
    'apps:liveupdates:create': await import('@/commands/apps/liveupdates/create.js').then((mod) => mod.default),
    'apps:liveupdates:generatesigningkey': await import('@/commands/apps/liveupdates/generate-signing-key.js').then(
      (mod) => mod.default,
    ),
    'apps:liveupdates:rollback': await import('@/commands/apps/liveupdates/rollback.js').then((mod) => mod.default),
    'apps:liveupdates:rollout': await import('@/commands/apps/liveupdates/rollout.js').then((mod) => mod.default),
    'apps:liveupdates:upload': await import('@/commands/apps/liveupdates/upload.js').then((mod) => mod.default),
    'apps:liveupdates:register': await import('@/commands/apps/liveupdates/register.js').then((mod) => mod.default),
    'apps:liveupdates:setnativeversions': await import('@/commands/apps/liveupdates/set-native-versions.js').then(
      (mod) => mod.default,
    ),
    'apps:liveupdates:generatemanifest': await import('@/commands/apps/liveupdates/generate-manifest.js').then(
      (mod) => mod.default,
    ),
    'apps:previews:create': await import('@/commands/apps/previews/create.js').then((mod) => mod.default),
    'apps:previews:end': await import('@/commands/apps/previews/end.js').then((mod) => mod.default),
    'apps:previews:get': await import('@/commands/apps/previews/get.js').then((mod) => mod.default),
    'apps:previews:list': await import('@/commands/apps/previews/list.js').then((mod) => mod.default),
    'apps:previews:logs': await import('@/commands/apps/previews/logs.js').then((mod) => mod.default),
    'apps:previews:press': await import('@/commands/apps/previews/press.js').then((mod) => mod.default),
    'apps:previews:screenshot': await import('@/commands/apps/previews/screenshot.js').then((mod) => mod.default),
    'apps:previews:snapshot': await import('@/commands/apps/previews/snapshot.js').then((mod) => mod.default),
    'apps:previews:swipe': await import('@/commands/apps/previews/swipe.js').then((mod) => mod.default),
    'apps:previews:tap': await import('@/commands/apps/previews/tap.js').then((mod) => mod.default),
    'apps:previews:type': await import('@/commands/apps/previews/type.js').then((mod) => mod.default),
    'apps:previews:update': await import('@/commands/apps/previews/update.js').then((mod) => mod.default),
    'manifests:generate': await import('@/commands/manifests/generate.js').then((mod) => mod.default),
    'organizations:create': await import('@/commands/organizations/create.js').then((mod) => mod.default),
    'organizations:get': await import('@/commands/organizations/get.js').then((mod) => mod.default),
    'organizations:list': await import('@/commands/organizations/list.js').then((mod) => mod.default),
  },
});

const captureException = async (error: unknown) => {
  // Ignore failed HTTP requests
  if (error instanceof AxiosError) {
    return;
  }
  // Ignore expected user errors
  if (error instanceof UserError) {
    return;
  }
  // Ignore errors from the CLI itself (e.g. "No command found.")
  if (error instanceof ZodlineError) {
    return;
  }
  // Ignore validation errors
  if (error instanceof ZodError) {
    return;
  }
  // Respect telemetry opt-out
  if (!telemetryService.isEnabled()) {
    return;
  }
  const environment = await configService.getValueForKey('ENVIRONMENT');
  if (environment !== 'production') {
    return;
  }
  Sentry.init({
    dsn: 'https://19f30f2ec4b91899abc33818568ceb42@o4507446340747264.ingest.de.sentry.io/4508506426966096',
    release: `capawesome-team-cli@${pkg.version}`,
  });
  try {
    const { userId } = userConfig.read();
    if (userId) {
      Sentry.setUser({ id: userId });
    }
  } catch {
    // Still report the crash even if the user ID can't be read.
  }
  if (process.argv.slice(2).length > 0) {
    Sentry.setTag('cli_command', process.argv.slice(2)[0]);
  }
  Sentry.captureException(error);
  await Sentry.close();
};

try {
  const result = processConfig(config, process.argv.slice(2));
  await result.command.action(result.options, result.args);
} catch (error) {
  try {
    await captureException(error).catch(() => {
      // No op
    });
    // Print the error message
    const message = getMessageFromUnknownError(error);
    consola.error(message);
  } finally {
    // Suggest opening an issue
    consola.log('If you think this is a bug, please open an issue at:');
    consola.log('  https://github.com/capawesome-team/cli/issues/new/choose');
    // Show the telemetry notice
    telemetryService.showNoticeIfNeeded();
    // Check for updates
    await updateService.checkForUpdate();
    // Exit with a non-zero code
    process.exit(1);
  }
} finally {
  // Show the telemetry notice
  telemetryService.showNoticeIfNeeded();
  // Check for updates
  await updateService.checkForUpdate();
}
