import { CLI_CLIENT_ID } from '@/config/consts.js';
import { DeviceCodeDto } from '@/types/index.js';
import httpClient, { HttpClient } from '@/utils/http-client.js';

export interface DeviceCodesService {
  create(): Promise<DeviceCodeDto>;
}

class DeviceCodesServiceImpl implements DeviceCodesService {
  private readonly httpClient: HttpClient;

  constructor(httpClient: HttpClient) {
    this.httpClient = httpClient;
  }

  async create(): Promise<DeviceCodeDto> {
    const response = await this.httpClient.post<{
      device_code: string;
      expires_in: number;
      interval: number;
      user_code: string;
      verification_uri_complete: string;
    }>(`/v1/auth/device/code`, { client_id: CLI_CLIENT_ID });
    return {
      deviceCode: response.data.device_code,
      expiresAt: new Date(Date.now() + response.data.expires_in * 1000).toISOString(),
      intervalInSeconds: response.data.interval,
      userCode: response.data.user_code,
      verificationUrl: response.data.verification_uri_complete,
    };
  }
}

const deviceCodesService = new DeviceCodesServiceImpl(httpClient);

export default deviceCodesService;
