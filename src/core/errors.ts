export type ErrorCode =
  | 'CONFIG_PARSE_ERROR'
  | 'CONFIG_VALIDATION_ERROR'
  | 'CONFIG_DRIFT_ERROR'
  | 'CONFIG_PERMISSION_ERROR'
  | 'CONFIG_WRITE_ERROR'
  | 'CONFIG_VERIFY_ERROR'
  | 'CONFIG_BACKUP_ERROR'
  | 'CONFIG_NOT_FOUND'
  | 'OPENCODE_UNAVAILABLE'
  | 'UNSUPPORTED'
  | 'INTERNAL';

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly suggestion?: string;
  readonly details?: unknown;

  constructor(code: ErrorCode, message: string, options: { suggestion?: string; details?: unknown } = {}) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.suggestion = options.suggestion;
    this.details = options.details;
  }

  toJSON(): Record<string, unknown> {
    return { code: this.code, message: this.message, suggestion: this.suggestion, details: this.details };
  }
}

export type Result<T> = { ok: true; value: T } | { ok: false; error: AppError };

export function ok<T>(value: T): Result<T> {
  return { ok: true, value };
}

export function fail<T>(error: AppError): Result<T> {
  return { ok: false, error };
}

export function errorMessage(error: unknown): string {
  if (error instanceof AppError) return error.message;
  if (error instanceof Error) return error.message;
  return String(error);
}
