import authorizationService from '@/services/authorization-service.js';
import {
  AppPreviewDto,
  AppPreviewSnapshotDto,
  CreateAppPreviewDto,
  DownloadAppPreviewScreenshotDto,
  EndAppPreviewDto,
  FindAllAppPreviewsDto,
  FindOneAppPreviewDto,
  FindOneAppPreviewSnapshotDto,
  PressAppPreviewDto,
  SwipeAppPreviewDto,
  TapAppPreviewDto,
  TypeAppPreviewDto,
  UpdateAppPreviewDto,
} from '@/types/app-preview.js';
import httpClient, { HttpClient } from '@/utils/http-client.js';

export interface AppPreviewsService {
  create(dto: CreateAppPreviewDto): Promise<AppPreviewDto>;
  downloadScreenshot(dto: DownloadAppPreviewScreenshotDto): Promise<ArrayBuffer>;
  end(dto: EndAppPreviewDto): Promise<void>;
  findAll(dto: FindAllAppPreviewsDto): Promise<AppPreviewDto[]>;
  findOne(dto: FindOneAppPreviewDto): Promise<AppPreviewDto>;
  findOneSnapshot(dto: FindOneAppPreviewSnapshotDto): Promise<AppPreviewSnapshotDto>;
  press(dto: PressAppPreviewDto): Promise<void>;
  swipe(dto: SwipeAppPreviewDto): Promise<void>;
  tap(dto: TapAppPreviewDto): Promise<void>;
  type(dto: TypeAppPreviewDto): Promise<void>;
  update(dto: UpdateAppPreviewDto): Promise<AppPreviewDto>;
}

class AppPreviewsServiceImpl implements AppPreviewsService {
  private readonly httpClient: HttpClient;

  constructor(httpClient: HttpClient) {
    this.httpClient = httpClient;
  }

  async create(dto: CreateAppPreviewDto): Promise<AppPreviewDto> {
    const { appId, ...bodyData } = dto;
    const response = await this.httpClient.post<AppPreviewDto>(`/v1/apps/${appId}/previews`, bodyData, {
      headers: {
        Authorization: `Bearer ${authorizationService.getCurrentAuthorizationToken()}`,
      },
    });
    return response.data;
  }

  async downloadScreenshot(dto: DownloadAppPreviewScreenshotDto): Promise<ArrayBuffer> {
    const response = await this.httpClient.get<ArrayBuffer>(
      `/v1/apps/${dto.appId}/previews/${dto.appPreviewId}/screenshot`,
      {
        headers: {
          Authorization: `Bearer ${authorizationService.getCurrentAuthorizationToken()}`,
        },
        responseType: 'arraybuffer',
        // The API has already waited for the simulator, so more tries only make a hang longer.
        'axios-retry': { retries: 0 },
      },
    );
    return response.data;
  }

  async end(dto: EndAppPreviewDto): Promise<void> {
    await this.httpClient.post(
      `/v1/apps/${dto.appId}/previews/${dto.appPreviewId}/end`,
      {},
      {
        headers: {
          Authorization: `Bearer ${authorizationService.getCurrentAuthorizationToken()}`,
        },
      },
    );
  }

  async findAll(dto: FindAllAppPreviewsDto): Promise<AppPreviewDto[]> {
    const params: Record<string, string> = {};
    if (dto.appBuildId) {
      params.appBuildId = dto.appBuildId;
    }
    if (dto.limit !== undefined) {
      params.limit = dto.limit.toString();
    }
    if (dto.offset !== undefined) {
      params.offset = dto.offset.toString();
    }
    if (dto.relations) {
      params.relations = dto.relations;
    }
    const response = await this.httpClient.get<AppPreviewDto[]>(`/v1/apps/${dto.appId}/previews`, {
      headers: {
        Authorization: `Bearer ${authorizationService.getCurrentAuthorizationToken()}`,
      },
      params,
    });
    return response.data;
  }

  async findOne(dto: FindOneAppPreviewDto): Promise<AppPreviewDto> {
    const params: Record<string, string> = {};
    if (dto.relations) {
      params.relations = dto.relations;
    }
    const response = await this.httpClient.get<AppPreviewDto>(`/v1/apps/${dto.appId}/previews/${dto.appPreviewId}`, {
      headers: {
        Authorization: `Bearer ${authorizationService.getCurrentAuthorizationToken()}`,
      },
      params,
    });
    return response.data;
  }

  async findOneSnapshot(dto: FindOneAppPreviewSnapshotDto): Promise<AppPreviewSnapshotDto> {
    const response = await this.httpClient.get<AppPreviewSnapshotDto>(
      `/v1/apps/${dto.appId}/previews/${dto.appPreviewId}/snapshot`,
      {
        headers: {
          Authorization: `Bearer ${authorizationService.getCurrentAuthorizationToken()}`,
        },
        'axios-retry': { retries: 0 },
      },
    );
    return response.data;
  }

  async press(dto: PressAppPreviewDto): Promise<void> {
    await this.sendAction(dto, { action: 'press' });
  }

  async swipe(dto: SwipeAppPreviewDto): Promise<void> {
    await this.sendAction(dto, { action: 'swipe' });
  }

  async tap(dto: TapAppPreviewDto): Promise<void> {
    await this.sendAction(dto, { action: 'tap' });
  }

  async type(dto: TypeAppPreviewDto): Promise<void> {
    await this.sendAction(dto, { action: 'type' });
  }

  async update(dto: UpdateAppPreviewDto): Promise<AppPreviewDto> {
    const { appId, appPreviewId, ...bodyData } = dto;
    const response = await this.httpClient.patch<AppPreviewDto>(
      `/v1/apps/${appId}/previews/${appPreviewId}`,
      bodyData,
      {
        headers: {
          Authorization: `Bearer ${authorizationService.getCurrentAuthorizationToken()}`,
        },
      },
    );
    return response.data;
  }

  private async sendAction(
    dto: PressAppPreviewDto | SwipeAppPreviewDto | TapAppPreviewDto | TypeAppPreviewDto,
    options: { action: 'press' | 'swipe' | 'tap' | 'type' },
  ): Promise<void> {
    const { appId, appPreviewId, ...bodyData } = dto;
    await this.httpClient.post(`/v1/apps/${appId}/previews/${appPreviewId}/${options.action}`, bodyData, {
      headers: {
        Authorization: `Bearer ${authorizationService.getCurrentAuthorizationToken()}`,
      },
      // NEVER retry this request. The action may have run although the answer was an error, so a second try could tap or type twice.
      'axios-retry': { retries: 0 },
    });
  }
}

const appPreviewsService = new AppPreviewsServiceImpl(httpClient);

export default appPreviewsService;
