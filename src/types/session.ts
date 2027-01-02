export interface CreateSessionDto {
  deviceCode: string;
}

export interface DeleteSessionDto {
  token: string;
}

export interface SessionDto {
  token: string;
}
