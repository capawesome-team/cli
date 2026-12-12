import { AppBuildDto } from './app-build.js';

export interface AppPreviewDto {
  id: string;
  appBuild?: AppBuildDto;
  appBuildId: string;
  appId: string;
  expiresAt: string | null;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
}

export interface CreateAppPreviewDto {
  appId: string;
  appBuildId: string;
  expiresAt?: string;
}

export interface EndAppPreviewDto {
  appId: string;
  appPreviewId: string;
}

export interface FindAllAppPreviewsDto {
  appId: string;
  appBuildId?: string;
  limit?: number;
  offset?: number;
  relations?: string;
}

export interface FindOneAppPreviewDto {
  appId: string;
  appPreviewId: string;
  relations?: string;
}
