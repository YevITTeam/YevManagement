import type { JobDto } from "@/modules/file-access/types/file-access.dto";

// Screens and the job tray talk through window events, so neither needs the other mounted.
export const JOB_STARTED = "file-access:job-started";
export const JOB_FINISHED = "file-access:job-finished";

export const announceJobStarted = () => window.dispatchEvent(new Event(JOB_STARTED));
export const announceJobFinished = (job: JobDto) => window.dispatchEvent(new CustomEvent<JobDto>(JOB_FINISHED, { detail: job }));

// Subscribes to finished jobs; returns the unsubscribe function for useEffect.
export const onJobFinished = (handler: (job: JobDto) => void) => {
    const listener = (e: Event) => handler((e as CustomEvent<JobDto>).detail);
    window.addEventListener(JOB_FINISHED, listener);
    return () => window.removeEventListener(JOB_FINISHED, listener);
};
