export function readConfig(env: NodeJS.ProcessEnv) {
  const port = Number(env.PORT);
  if (!env.PORT || !/^\d+$/.test(env.PORT) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Set PORT to an integer from 1 to 65535.");
  }

  const origin = env.FRONTEND_ORIGIN;
  if (!origin || !URL.canParse(origin) || !/^https?:\/\//.test(origin) || new URL(origin).origin !== origin) {
    throw new Error("Set FRONTEND_ORIGIN to an HTTP(S) origin without a path or trailing slash.");
  }

  return { port, origin };
}
