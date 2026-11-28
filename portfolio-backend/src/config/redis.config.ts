
import { registerAs } from '@nestjs/config';

export function getRedisConnectionOptions() {
  const redisUrl = process.env.REDIS_URL;

  if (redisUrl) {
    const parsed = new URL(redisUrl);

    if (!['redis:', 'rediss:'].includes(parsed.protocol)) {
      throw new Error('REDIS_URL must use redis:// or rediss://');
    }

    const database = parsed.pathname.replace('/', '');

    return {
      host: parsed.hostname,
      port: Number(parsed.port || 6379),
      ...(parsed.username
        ? { username: decodeURIComponent(parsed.username) }
        : {}),
      ...(parsed.password
        ? { password: decodeURIComponent(parsed.password) }
        : {}),
      ...(database ? { db: Number(database) } : {}),
      ...(parsed.protocol === 'rediss:' ? { tls: {} } : {}),
    };
  }

  return {
    host: process.env.REDIS_HOST || 'localhost',
    port: Number(process.env.REDIS_PORT || 6379),
    ...(process.env.REDIS_PASSWORD
      ? { password: process.env.REDIS_PASSWORD }
      : {}),
    ...(process.env.REDIS_TLS === 'true' ? { tls: {} } : {}),
  };
}

export default registerAs('redis', () => ({
  ...getRedisConnectionOptions(),
}));
