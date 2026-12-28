import { AppDto } from '@/types/app.js';

export const resolveAndroidAppVersionLimits = (
  app: Pick<AppDto, 'liveUpdateNativeVersionType'>,
  { eq, max, min }: { eq?: string; max?: string; min?: string },
) => {
  // ALWAYS send version names unless the app is set to version codes, because the setting is removed from the API in a year.
  if (app.liveUpdateNativeVersionType === 'version_code') {
    return { eqAndroidAppVersionCode: eq, maxAndroidAppVersionCode: max, minAndroidAppVersionCode: min };
  }
  return { eqAndroidAppVersionName: eq, maxAndroidAppVersionName: max, minAndroidAppVersionName: min };
};

export const resolveIosAppVersionLimits = (
  app: Pick<AppDto, 'liveUpdateNativeVersionType'>,
  { eq, max, min }: { eq?: string; max?: string; min?: string },
) => {
  // ALWAYS send version names unless the app is set to version codes, because the setting is removed from the API in a year.
  if (app.liveUpdateNativeVersionType === 'version_code') {
    return { eqIosAppVersionCode: eq, maxIosAppVersionCode: max, minIosAppVersionCode: min };
  }
  return { eqIosAppVersionName: eq, maxIosAppVersionName: max, minIosAppVersionName: min };
};
