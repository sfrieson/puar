import { Redis } from "@upstash/redis";

// Lazily construct the Redis client only when both env vars are present, and
// cache the result (including `null`) so we don't re-check the env every call.
// Mirrors the FLORA_API_KEY guard in agent/tools/generate_puar_image.ts:
// features built on Redis must degrade gracefully when it isn't configured,
// so Puar keeps working without it.
let client: Redis | null | undefined;

export function getRedis(): Redis | null {
  if (client !== undefined) return client;

  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  client = url && token ? Redis.fromEnv() : null;
  return client;
}
