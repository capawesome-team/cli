import consola from 'consola';
import authorizationService from '@/services/authorization-service.js';
import sessionsService from '@/services/sessions.js';
import credentialStore from '@/utils/credential-store.js';
import userConfig from '@/utils/user-config.js';
import { defineCommand } from 'zodline';

export default defineCommand({
  description: 'Sign out from the Capawesome Cloud Console.',
  action: async (options, args) => {
    const token = authorizationService.getCurrentAuthorizationToken();
    // Clear the user ID but keep other flags (e.g. the telemetry notice).
    // Clear the waiting sign-in too, so the next sign-in starts in the browser.
    const {
      pendingDeviceCode: _pendingDeviceCode,
      token: _token,
      userId: _userId,
      ...persistentConfig
    } = userConfig.read();
    if (token && !token.startsWith('ca_')) {
      await sessionsService.delete({ token }).catch(() => {});
    }
    credentialStore.deleteToken();
    userConfig.write(persistentConfig);
    consola.success('Successfully signed out.');
  },
});
