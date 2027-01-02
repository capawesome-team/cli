export interface JobLogDto {
  jobId: string;
  number: number;
  payload: string;
}

export type JobStatus =
  | 'canceled'
  | 'failed'
  | 'in_progress'
  | 'pending'
  | 'queued'
  | 'rejected'
  | 'succeeded'
  | 'timed_out';

export interface JobDto {
  id: string;
  status: JobStatus;
  statusMessage?: string;
  appBuildId?: string;
  appDeploymentId?: string;
  appId?: string;
  organizationId?: string;
  finishedAt?: string;
  queueTimeInSeconds?: number;
  pendingTimeInSeconds?: number;
  inProgressTimeInSeconds?: number;
  totalTimeInSeconds?: number;
  jobLogs?: JobLogDto[];
  createdAt: string;
}

export interface FindOneJobDto {
  jobId: string;
  relations?: string;
}

export interface UpdateJobDto {
  status: string;
}

export interface GenerateJobFailureSummaryDto {
  jobId: string;
}

export interface JobFailureSummaryDto {
  summary: string;
}
