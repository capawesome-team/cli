import { AppBuildDto } from './app-build.js';
import { JobDto } from './job.js';

export interface AppPreviewDto {
  id: string;
  appBuild?: AppBuildDto;
  appBuildId: string;
  appId: string;
  expiresAt: string | null;
  job?: JobDto | null;
  jobId: string | null;
  osVersion: string | null;
  readyAt: string | null;
  simulatorName: string | null;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  updatedBy: string;
}

/**
 * The elements on the screen of the simulator of a preview. Every size and position is in pixels of the screenshot.
 */
export interface AppPreviewSnapshotDto {
  elements: {
    frame: { height: number; width: number; x: number; y: number };
    label: string;
    ref: string;
    type: string;
    value: string;
  }[];
  height: number;
  width: number;
}

export interface CreateAppPreviewDto {
  appId: string;
  appBuildId: string;
  expiresAt?: string;
  osVersion?: string;
}

export interface DownloadAppPreviewScreenshotDto {
  appId: string;
  appPreviewId: string;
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

export interface FindOneAppPreviewSnapshotDto {
  appId: string;
  appPreviewId: string;
}

export interface PressAppPreviewDto {
  appId: string;
  appPreviewId: string;
  button: 'back' | 'home';
}

export interface SwipeAppPreviewDto {
  appId: string;
  appPreviewId: string;
  from: { x: number; y: number };
  to: { x: number; y: number };
}

export interface TapAppPreviewDto {
  appId: string;
  appPreviewId: string;
  ref?: string;
  x?: number;
  y?: number;
}

export interface TypeAppPreviewDto {
  appId: string;
  appPreviewId: string;
  key?: 'backspace' | 'enter';
  text?: string;
}

export interface UpdateAppPreviewDto {
  appId: string;
  appPreviewId: string;
  expiresAt?: string | null;
}
