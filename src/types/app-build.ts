import { JobDto } from './job.js';

export interface AppBuildArtifactDto {
  id: string;
  expiresAt: string;
  fileMimeType: string;
  fileName: string;
  fileSizeInBytes: number;
  formFactor: 'automotive' | 'mobile' | 'tv' | 'watch';
  status: 'pending' | 'ready';
  type: 'apk' | 'aab' | 'app' | 'ipa' | 'zip';
}

export interface AppBuildDto {
  id: string;
  appBuildArtifact?: AppBuildArtifactDto | null;
  appBuildArtifactId: string | null;
  appBuildArtifacts?: AppBuildArtifactDto[];
  appCertificateId?: string;
  appConfigurationId?: string;
  appEnvironmentId?: string;
  appBuildSourceId?: string;
  appId: string;
  eqAndroidAppVersionCode: string | null;
  eqAndroidAppVersionName: string | null;
  eqIosAppVersionCode: string | null;
  eqIosAppVersionName: string | null;
  gitRef?: string;
  job?: JobDto;
  jobId: string;
  maxAndroidAppVersionCode: string | null;
  maxAndroidAppVersionName: string | null;
  maxIosAppVersionCode: string | null;
  maxIosAppVersionName: string | null;
  minAndroidAppVersionCode: string | null;
  minAndroidAppVersionName: string | null;
  minIosAppVersionCode: string | null;
  minIosAppVersionName: string | null;
  numberAsString: string;
  packageName: string | null;
  platform: 'ios' | 'android' | 'web';
  type: string;
}

export type AppBuildStack = 'macos-sequoia' | 'macos-tahoe' | 'macos-golden-gate';

export interface CreateAppBuildDto {
  adHocEnvironmentVariables?: Record<string, string>;
  appBuildSourceId?: string;
  appCertificateId?: string | null;
  appCertificateName?: string;
  appChannelIds?: string[];
  appChannelNames?: string[];
  appConfigurationId?: string | null;
  appConfigurationName?: string;
  appEnvironmentId?: string | null;
  appEnvironmentName?: string;
  appId: string;
  stack?: AppBuildStack;
  gitRef?: string;
  platform: 'ios' | 'android' | 'web';
  type?: string;
}

export interface AppBuildShareDto {
  id: string;
  appBuildId: string;
  description: string | null;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAppBuildShareDto {
  appId: string;
  appBuildId: string;
  description?: string;
  expiresAt?: string;
}

export interface DeleteAppBuildShareDto {
  appId: string;
  appBuildId: string;
  id: string;
}

export interface FindAllAppBuildSharesDto {
  appId: string;
  appBuildId: string;
}

export interface FindOneAppBuildDto {
  appId: string;
  appBuildId: string;
  relations?: string;
}

export interface UpdateAppBuildDto {
  appId: string;
  appBuildId: string;
  customProperties?: Record<string, string>;
  eqAndroidAppVersionCode?: string;
  eqAndroidAppVersionName?: string;
  maxAndroidAppVersionCode?: string;
  maxAndroidAppVersionName?: string;
  minAndroidAppVersionCode?: string;
  minAndroidAppVersionName?: string;
  eqIosAppVersionCode?: string;
  eqIosAppVersionName?: string;
  maxIosAppVersionCode?: string;
  maxIosAppVersionName?: string;
  minIosAppVersionCode?: string;
  minIosAppVersionName?: string;
}

export interface FindAllAppBuildsDto {
  appId: string;
  jobStatus?: string;
  limit?: number;
  numberAsString?: string;
  offset?: number;
  platform?: 'android' | 'ios' | 'web';
  relations?: string;
}
