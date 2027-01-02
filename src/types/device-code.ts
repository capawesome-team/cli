export interface DeviceCodeDto {
  deviceCode: string;
  expiresAt: string;
  intervalInSeconds: number;
  userCode: string;
  verificationUrl: string;
}
