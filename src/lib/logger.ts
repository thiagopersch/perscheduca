type Level = "info" | "warn" | "error";
type Fields = Record<string, unknown>;

/* Só identificadores e códigos entram no log. Qualquer outro campo é ocultado. */
const SAFE_KEYS = new Set([
  "action",
  "code",
  "digest",
  "entity",
  "entityId",
  "errorName",
  "tenantId",
  "userId",
  "durationMs",
  "status",
]);

export function sanitize(fields: Fields): Fields {
  return Object.fromEntries(
    Object.entries(fields).map(([key, value]) => {
      const primitive = ["string", "number", "boolean"].includes(typeof value);
      return [key, SAFE_KEYS.has(key) && primitive ? value : "[oculto]"];
    }),
  );
}

/* Mensagens de erro podem conter dados pessoais; só o tipo e o código são registrados. */
export function describeError(error: unknown): Fields {
  if (!(error instanceof Error)) return { errorName: typeof error };
  const code = "code" in error && typeof error.code === "string" ? error.code : undefined;
  return code ? { errorName: error.name, code } : { errorName: error.name };
}

function write(level: Level, event: string, fields: Fields = {}) {
  const line = JSON.stringify({
    time: new Date().toISOString(),
    level,
    event,
    ...sanitize(fields),
  });
  if (level === "error") console.error(line);
  else console.log(line);
}

export const logger = {
  info: (event: string, fields?: Fields) => write("info", event, fields),
  warn: (event: string, fields?: Fields) => write("warn", event, fields),
  error: (event: string, fields?: Fields) => write("error", event, fields),
};
