import { AppBuildStack } from '@/types/app-build.js';
import { AppDestinationDto } from '@/types/app-destination.js';

export type AppBuildPresetPlatform = 'android' | 'ios' | 'web';

export interface AppBuildPresetDto {
  id: string;
  appId: string;
  appCertificateId: string | null;
  appChannelIds: string[];
  appConfigurationId: string | null;
  appDestination?: AppDestinationDto | null;
  appDestinationId: string | null;
  appEnvironmentId: string | null;
  buildStack: AppBuildStack | null;
  buildType: string | null;
  gitRef: string | null;
  name: string;
  platform: AppBuildPresetPlatform;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
}

export interface CreateAppBuildPresetDto {
  appId: string;
  appCertificateName?: string;
  appChannelNames?: string[];
  appConfigurationName?: string;
  appDestinationName?: string;
  appEnvironmentName?: string;
  buildStack?: AppBuildStack;
  buildType?: string;
  gitRef?: string;
  name: string;
  platform: AppBuildPresetPlatform;
}

export interface UpdateAppBuildPresetDto {
  appId: string;
  buildPresetId: string;
  appCertificateName?: string | null;
  appChannelNames?: string[];
  appConfigurationName?: string | null;
  appDestinationName?: string | null;
  appEnvironmentName?: string | null;
  buildStack?: AppBuildStack | null;
  buildType?: string | null;
  gitRef?: string | null;
  name?: string;
}

export interface DeleteAppBuildPresetDto {
  appId: string;
  buildPresetId: string;
}

export interface FindAllAppBuildPresetsDto {
  appId: string;
  limit?: number;
  name?: string;
  offset?: number;
  platform?: AppBuildPresetPlatform;
  relations?: string;
}

export interface FindOneAppBuildPresetByIdDto {
  appId: string;
  buildPresetId: string;
}
