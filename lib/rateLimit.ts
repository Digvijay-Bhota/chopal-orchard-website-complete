import { redis } from "@/lib/redis";

const memory = new Map<string, { count: number; resetAt: number }>();

export function clientIp(request: Request) {
  return (
    request.headers.get("x-real-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0].trim() ||
    "unknown"
  );
}

/**
 * Fixed window limit. Uses Upstash when configured; otherwise counts in this
 * server instance only, which slows abuse down but is not a hard limit.
 */
export async function allow(key: string, limit: number, windowSeconds: number) {
  if (redis) {
    try {
      const full = `rl:${key}`;
      const count = await redis.incr(full);
      if (count === 1) await redis.expire(full, windowSeconds);
      return count <= limit;
    } catch (error) {
      console.error("[RATE_LIMIT_REDIS_ERROR]", error);
    }
  }

  const now = Date.now();
  if (memory.size > 5000) {
    for (const [k, v] of memory) if (v.resetAt <= now) memory.delete(k);
  }
  const entry = memory.get(key);
  if (!entry || entry.resetAt <= now) {
    memory.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    return true;
  }
  entry.count += 1;
  return entry.count <= limit;
}
