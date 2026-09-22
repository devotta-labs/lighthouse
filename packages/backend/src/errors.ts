export const HARNESS_DISABLED = "harness_disabled";

export type AppErrorCode = typeof HARNESS_DISABLED;

export class AppError extends Error {
  readonly code: AppErrorCode;

  constructor(code: AppErrorCode, message: string) {
    super(message);
    this.name = "AppError";
    this.code = code;
  }
}
