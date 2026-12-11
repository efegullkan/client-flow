import "server-only";

/** Server-side logging. Never log secrets; error details stay in server logs only. */
export function logError(scope: string, error: unknown, context?: Record<string, unknown>) {
  const e = error instanceof Error ? { name: error.name, message: error.message } : { message: String(error) };
  console.error(`[clientflow:${scope}]`, JSON.stringify({ ...e, ...context }));
}

export function logInfo(scope: string, message: string, context?: Record<string, unknown>) {
  console.info(`[clientflow:${scope}]`, message, context ? JSON.stringify(context) : "");
}
