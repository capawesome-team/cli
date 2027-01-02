import { JOB_POLLING_INTERVAL_IN_MS } from '@/config/consts.js';
import jobsService from '@/services/jobs.js';
import { JobDto, JobLogDto, JobStatus } from '@/types/job.js';
import { unescapeAnsi } from '@/utils/ansi.js';
import { wait } from '@/utils/wait.js';
import consola from 'consola';

/**
 * Prints the log lines of the job that `findJob` reads. It reads the job again for new lines until the job has finished.
 */
export const followJobLogs = async (findJob: () => Promise<JobDto | null | undefined>): Promise<void> => {
  let lastPrintedLogNumber = 0;
  while (true) {
    const job = await findJob();
    const newJobLogs = (job?.jobLogs ?? []).filter((jobLog) => jobLog.number > lastPrintedLogNumber);
    for (const jobLog of newJobLogs) {
      printJobLog(jobLog);
      lastPrintedLogNumber = jobLog.number;
    }
    if (job && FINISHED_JOB_STATUSES.includes(job.status)) {
      return;
    }
    await wait(JOB_POLLING_INTERVAL_IN_MS);
  }
};

export const printJobLog = (jobLog: JobLogDto): void => {
  console.log(unescapeAnsi(jobLog.payload));
};

/**
 * The statuses after which a job does not change any more. A rejected job never gets a `finishedAt`, so only the status shows that it is over.
 */
const FINISHED_JOB_STATUSES: JobStatus[] = ['succeeded', 'failed', 'canceled', 'rejected', 'timed_out'];

const getLabel = (job: JobDto): string => {
  if (job.appBuildId) {
    return 'build';
  }
  if (job.appDeploymentId) {
    return 'deployment';
  }
  return 'job';
};

const capitalize = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export const waitForJobCompletion = async (options: {
  jobId: string;
  onFailed?: (job: JobDto) => void | Promise<void>;
}): Promise<JobDto> => {
  const { jobId } = options;

  let lastPrintedLogNumber = 0;
  let isWaitingForStart = true;

  while (true) {
    try {
      const job = await jobsService.findOne({ jobId, relations: 'jobLogs' });
      const label = getLabel(job);
      const jobStatus = job.status;

      if (jobStatus === 'queued' || jobStatus === 'pending') {
        if (isWaitingForStart) {
          consola.start(`Waiting for ${label} to start (status: ${jobStatus})...`);
        }
        await wait(JOB_POLLING_INTERVAL_IN_MS);
        continue;
      }

      if (isWaitingForStart && jobStatus === 'in_progress') {
        isWaitingForStart = false;
        consola.success(`${capitalize(label)} started...`);
      }

      if (job.jobLogs && job.jobLogs.length > 0) {
        const newLogs = job.jobLogs
          .filter((log) => log.number > lastPrintedLogNumber)
          .sort((a, b) => a.number - b.number);

        for (const log of newLogs) {
          printJobLog(log);
          lastPrintedLogNumber = log.number;
        }
      }

      if (FINISHED_JOB_STATUSES.includes(jobStatus)) {
        console.log();
        if (jobStatus === 'succeeded') {
          return job;
        } else if (jobStatus === 'failed') {
          consola.error(`${capitalize(label)} failed.`);
          if (options.onFailed) {
            try {
              await options.onFailed(job);
            } catch {
              // Ignore errors from the failure handler -- the job failure is what matters.
            }
          }
          process.exit(1);
        } else if (jobStatus === 'canceled') {
          consola.error(`${capitalize(label)} was canceled.`);
          process.exit(1);
        } else if (jobStatus === 'rejected') {
          consola.error(`${capitalize(label)} was rejected.`);
          process.exit(1);
        } else if (jobStatus === 'timed_out') {
          consola.error(`${capitalize(label)} timed out.`);
          process.exit(1);
        }
      }

      await wait(JOB_POLLING_INTERVAL_IN_MS);
    } catch (error) {
      consola.error('Error polling job status:', error);
      process.exit(1);
    }
  }
};
