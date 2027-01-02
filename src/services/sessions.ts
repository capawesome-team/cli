import { CLI_CLIENT_ID } from '@/config/consts.js';
import { CreateSessionDto, DeleteSessionDto, SessionDto } from '@/types/session.js';
import httpClient, { HttpClient } from '@/utils/http-client.js';

export interface SessionsService {
  create(dto: CreateSessionDto): Promise<SessionDto>;
  delete(dto: DeleteSessionDto): Promise<void>;
}

class SessionsServiceImpl implements SessionsService {
  private readonly httpClient: HttpClient;

  constructor(httpClient: HttpClient) {
    this.httpClient = httpClient;
  }

  async create(dto: CreateSessionDto): Promise<SessionDto> {
    const response = await this.httpClient.post<{ access_token: string }>(`/v1/auth/device/token`, {
      client_id: CLI_CLIENT_ID,
      device_code: dto.deviceCode,
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
    });
    return { token: response.data.access_token };
  }

  async delete(dto: DeleteSessionDto): Promise<void> {
    await this.httpClient.post(
      `/v1/auth/revoke-session`,
      { token: dto.token },
      {
        headers: {
          Authorization: `Bearer ${dto.token}`,
        },
      },
    );
  }
}

const sessionsService = new SessionsServiceImpl(httpClient);

export default sessionsService;
