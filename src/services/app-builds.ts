import authorizationService from '@/services/authorization-service.js';
import {
  AppBuildDto,
  AppBuildShareDto,
  CreateAppBuildDto,
  CreateAppBuildShareDto,
  DeleteAppBuildShareDto,
  FindAllAppBuildSharesDto,
  FindAllAppBuildsDto,
  FindOneAppBuildDto,
  UpdateAppBuildDto,
} from '@/types/app-build.js';
import httpClient, { HttpClient } from '@/utils/http-client.js';

export interface DownloadArtifactDto {
  appId: string;
  appBuildId: string;
  artifactId: string;
}

export interface AppBuildsService {
  create(dto: CreateAppBuildDto): Promise<AppBuildDto>;
  createShare(dto: CreateAppBuildShareDto): Promise<AppBuildShareDto>;
  deleteShare(dto: DeleteAppBuildShareDto): Promise<void>;
  findAll(dto: FindAllAppBuildsDto): Promise<AppBuildDto[]>;
  findAllShares(dto: FindAllAppBuildSharesDto): Promise<AppBuildShareDto[]>;
  findOne(dto: FindOneAppBuildDto): Promise<AppBuildDto>;
  update(dto: UpdateAppBuildDto): Promise<AppBuildDto>;
  downloadArtifact(dto: DownloadArtifactDto): Promise<ArrayBuffer>;
}

class AppBuildsServiceImpl implements AppBuildsService {
  private readonly httpClient: HttpClient;

  constructor(httpClient: HttpClient) {
    this.httpClient = httpClient;
  }

  async create(dto: CreateAppBuildDto): Promise<AppBuildDto> {
    const { appId, ...bodyData } = dto;
    const response = await this.httpClient.post<AppBuildDto>(`/v1/apps/${appId}/builds`, bodyData, {
      headers: {
        Authorization: `Bearer ${authorizationService.getCurrentAuthorizationToken()}`,
      },
    });
    return response.data;
  }

  async createShare(dto: CreateAppBuildShareDto): Promise<AppBuildShareDto> {
    const { appId, appBuildId, ...bodyData } = dto;
    const response = await this.httpClient.post<AppBuildShareDto>(
      `/v1/apps/${appId}/builds/${appBuildId}/shares`,
      bodyData,
      {
        headers: {
          Authorization: `Bearer ${authorizationService.getCurrentAuthorizationToken()}`,
        },
      },
    );
    return response.data;
  }

  async deleteShare(dto: DeleteAppBuildShareDto): Promise<void> {
    await this.httpClient.delete(`/v1/apps/${dto.appId}/builds/${dto.appBuildId}/shares/${dto.id}`, {
      headers: {
        Authorization: `Bearer ${authorizationService.getCurrentAuthorizationToken()}`,
      },
    });
  }

  async findAll(dto: FindAllAppBuildsDto): Promise<AppBuildDto[]> {
    const params: Record<string, string> = {};
    if (dto.jobStatus) {
      params.jobStatus = dto.jobStatus;
    }
    if (dto.limit !== undefined) {
      params.limit = dto.limit.toString();
    }
    if (dto.numberAsString) {
      params.numberAsString = dto.numberAsString;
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
    const response = await this.httpClient.get<AppBuildDto[]>(`/v1/apps/${dto.appId}/builds`, {
      headers: {
        Authorization: `Bearer ${authorizationService.getCurrentAuthorizationToken()}`,
      },
      params,
    });
    return response.data;
  }

  async findAllShares(dto: FindAllAppBuildSharesDto): Promise<AppBuildShareDto[]> {
    const response = await this.httpClient.get<AppBuildShareDto[]>(
      `/v1/apps/${dto.appId}/builds/${dto.appBuildId}/shares`,
      {
        headers: {
          Authorization: `Bearer ${authorizationService.getCurrentAuthorizationToken()}`,
        },
      },
    );
    return response.data;
  }

  async findOne(dto: FindOneAppBuildDto): Promise<AppBuildDto> {
    const { appId, appBuildId, relations } = dto;
    const params: Record<string, string> = {};
    if (relations) {
      params.relations = relations;
    }
    const response = await this.httpClient.get<AppBuildDto>(`/v1/apps/${appId}/builds/${appBuildId}`, {
      headers: {
        Authorization: `Bearer ${authorizationService.getCurrentAuthorizationToken()}`,
      },
      params,
    });
    return response.data;
  }

  async update(dto: UpdateAppBuildDto): Promise<AppBuildDto> {
    const { appId, appBuildId, ...bodyData } = dto;
    const response = await this.httpClient.patch<AppBuildDto>(`/v1/apps/${appId}/builds/${appBuildId}`, bodyData, {
      headers: {
        Authorization: `Bearer ${authorizationService.getCurrentAuthorizationToken()}`,
      },
    });
    return response.data;
  }

  async downloadArtifact(dto: DownloadArtifactDto): Promise<ArrayBuffer> {
    const { appId, appBuildId, artifactId } = dto;
    const response = await this.httpClient.get<ArrayBuffer>(
      `/v1/apps/${appId}/builds/${appBuildId}/artifacts/${artifactId}/download`,
      {
        headers: {
          Authorization: `Bearer ${authorizationService.getCurrentAuthorizationToken()}`,
        },
        responseType: 'arraybuffer',
      },
    );
    return response.data;
  }
}

const appBuildsService = new AppBuildsServiceImpl(httpClient);

export default appBuildsService;
