type LogLevel = 'debug' | 'info' | 'warn' | 'error';

type SafeValue = string | number | boolean | null;

interface LogEntry {
  level: LogLevel;
  event: string;
  timestamp: string;
  requestId?: string;
  code?: string;
  context?: Record<string, SafeValue>;
}

const ALLOWED_CONTEXT_KEYS = new Set([
  'requestId',
  'tool',
  'operation',
  'providerStatus',
  'textLength',
  'batchSize',
  'durationMs',
  'rowCount',
]);

function safeContext(context?: Record<string, unknown>): Record<string, SafeValue> | undefined {
  if (!context) return undefined;
  const result: Record<string, SafeValue> = {};
  for (const [key, value] of Object.entries(context)) {
    if (!ALLOWED_CONTEXT_KEYS.has(key)) continue;
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || value === null) {
      result[key] = value;
    }
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

function safeCode(error?: unknown): string | undefined {
  if (!error || typeof error !== 'object' || !('code' in error)) return undefined;
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' && /^[A-Z0-9_]{1,40}$/.test(code) ? code : undefined;
}

function write(level: LogLevel, event: string, error?: unknown, context?: Record<string, unknown>): void {
  const entry: LogEntry = {
    level,
    event: event.replace(/[^a-zA-Z0-9_.-]/g, '_').slice(0, 100),
    timestamp: new Date().toISOString(),
    context: safeContext(context),
    code: safeCode(error),
  };
  if (context?.requestId && typeof context.requestId === 'string') entry.requestId = context.requestId;

  const serialized = JSON.stringify(entry);
  if (level === 'error') console.error(serialized);
  else if (level === 'warn') console.warn(serialized);
  else console.info(serialized);
}

export const logger = {
  debug(event: string, context?: Record<string, unknown>) {
    if (process.env.NODE_ENV === 'development') write('debug', event, undefined, context);
  },
  info(event: string, context?: Record<string, unknown>) {
    write('info', event, undefined, context);
  },
  warn(event: string, context?: Record<string, unknown>) {
    write('warn', event, undefined, context);
  },
  error(event: string, error?: unknown, context?: Record<string, unknown>) {
    write('error', event, error, context);
  },
};

