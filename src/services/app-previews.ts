import authorizationService from '@/services/authorization-service.js';
import {
  AppPreviewDto,
  CreateAppPreviewDto,
  EndAppPreviewDto,
  FindAllAppPreviewsDto,
  FindOneAppPreviewDto,
} from '@/types/app-preview.js';
import httpClient, { HttpClient } from '@/utils/http-client.js';

export interface AppPreviewsService {
  create(dto: CreateAppPreviewDto): Promise<AppPreviewDto>;
  end(dto: EndAppPreviewDto): Promise<void>;
  findAll(dto: FindAllAppPreviewsDto): Promise<AppPreviewDto[]>;
  findOne(dto: FindOneAppPreviewDto): Promise<AppPreviewDto>;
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
}

const appPreviewsService = new AppPreviewsServiceImpl(httpClient);

export default appPreviewsService;
