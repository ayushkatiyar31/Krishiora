export function readConfig(env: NodeJS.ProcessEnv) {
  const port = Number(env.PORT);
  if (
    !env.PORT ||
    !/^\d+$/.test(env.PORT) ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  ) {
    throw new Error("Set PORT to an integer from 1 to 65535.");
  }

  const origin = env.FRONTEND_ORIGIN;
  if (
    !origin ||
    origin.includes("*") ||
    !URL.canParse(origin) ||
    !/^https?:\/\//.test(origin) ||
    new URL(origin).origin !== origin
  ) {
    throw new Error(
      "Set FRONTEND_ORIGIN to an HTTP(S) origin without a path or trailing slash.",
    );
  }

  const mongoUri = env.MONGODB_URI;
  const database = mongoUri?.match(
    /^mongodb(?:\+srv)?:\/\/[^/?#\s]+\/([a-zA-Z0-9_-]{1,63})(?:\?[^#\s]*)?$/,
  )?.[1];
  if (
    !mongoUri ||
    !database ||
    ["admin", "local", "config"].includes(database.toLowerCase())
  ) {
    throw new Error(
      "Set MONGODB_URI to a MongoDB URI with an application database name.",
    );
  }
  return { port, origin, mongoUri };
}
