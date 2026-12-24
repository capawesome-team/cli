import authorizationService from '@/services/authorization-service.js';
import {
  AppBuildPresetDto,
  CreateAppBuildPresetDto,
  DeleteAppBuildPresetDto,
  FindAllAppBuildPresetsDto,
  FindOneAppBuildPresetByIdDto,
  UpdateAppBuildPresetDto,
} from '@/types/app-build-preset.js';
import httpClient, { HttpClient } from '@/utils/http-client.js';

export interface AppBuildPresetsService {
  create(dto: CreateAppBuildPresetDto): Promise<AppBuildPresetDto>;
  delete(dto: DeleteAppBuildPresetDto): Promise<void>;
  findAll(dto: FindAllAppBuildPresetsDto): Promise<AppBuildPresetDto[]>;
  findOneById(dto: FindOneAppBuildPresetByIdDto): Promise<AppBuildPresetDto>;
  update(dto: UpdateAppBuildPresetDto): Promise<void>;
}

class AppBuildPresetsServiceImpl implements AppBuildPresetsService {
  private readonly httpClient: HttpClient;

  constructor(httpClient: HttpClient) {
    this.httpClient = httpClient;
  }

  async create(dto: CreateAppBuildPresetDto): Promise<AppBuildPresetDto> {
    const { appId, ...bodyData } = dto;
    const response = await this.httpClient.post<AppBuildPresetDto>(`/v1/apps/${appId}/build-presets`, bodyData, {
      headers: {
        Authorization: `Bearer ${authorizationService.getCurrentAuthorizationToken()}`,
      },
    });
    return response.data;
  }

  async delete(dto: DeleteAppBuildPresetDto): Promise<void> {
    await this.httpClient.delete(`/v1/apps/${dto.appId}/build-presets/${dto.buildPresetId}`, {
      headers: {
        Authorization: `Bearer ${authorizationService.getCurrentAuthorizationToken()}`,
      },
    });
  }

  async findAll(dto: FindAllAppBuildPresetsDto): Promise<AppBuildPresetDto[]> {
    const params: Record<string, string> = {};
    if (dto.limit !== undefined) {
      params.limit = dto.limit.toString();
    }
    if (dto.name) {
      params.name = dto.name;
    }
    if (dto.offset !== undefined) {
      params.offset = dto.offset.toString();
    }
    if (dto.platform) {
      params.platform = dto.platform;
    }
    if (dto.relations) {
      params.relations = dto.relations;
    }
    const response = await this.httpClient.get<AppBuildPresetDto[]>(`/v1/apps/${dto.appId}/build-presets`, {
      headers: {
        Authorization: `Bearer ${authorizationService.getCurrentAuthorizationToken()}`,
      },
      params,
    });
    return response.data;
  }

  async findOneById(dto: FindOneAppBuildPresetByIdDto): Promise<AppBuildPresetDto> {
    const response = await this.httpClient.get<AppBuildPresetDto>(
      `/v1/apps/${dto.appId}/build-presets/${dto.buildPresetId}`,
      {
        headers: {
          Authorization: `Bearer ${authorizationService.getCurrentAuthorizationToken()}`,
        },
      },
    );
    return response.data;
  }

  async update(dto: UpdateAppBuildPresetDto): Promise<void> {
    const { appId, buildPresetId, ...bodyData } = dto;
    await this.httpClient.patch(`/v1/apps/${appId}/build-presets/${buildPresetId}`, bodyData, {
      headers: {
        Authorization: `Bearer ${authorizationService.getCurrentAuthorizationToken()}`,
      },
    });
  }
}

const appBuildPresetsService = new AppBuildPresetsServiceImpl(httpClient);

export default appBuildPresetsService;
