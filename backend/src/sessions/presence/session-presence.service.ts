import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from '../../redis/redis.service';

export interface ActiveSessionInfo {
  sessionId: string;
  startedAt: string;
}

const ACTIVE_SET_KEY = 'sessions:active';
const activeKey = (sessionId: string) => `session:active:${sessionId}`;

// How long a session is considered "live" in Redis without a heartbeat
// (touch() below, called on every audio chunk). This is deliberately NOT
// "max session length" - it's "how long can audio go quiet before we
// presume the process/connection died without a clean session:end". A
// crashed server or a dropped call leaves Postgres's `status` stuck at
// IN_PROGRESS forever (nothing ever calls .end()); this key expiring is
// what lets `listActive()` tell "genuinely still live" apart from "DB says
// in-progress but is actually dead" without needing a separate cron job.
const LIVE_TTL_SECONDS = 120;

@Injectable()
export class SessionPresenceService {
  private readonly logger = new Logger(SessionPresenceService.name);

  constructor(private readonly redis: RedisService) {}

  async markLive(sessionId: string, startedAt: Date) {
    await this.redis
      .pipeline()
      .set(activeKey(sessionId), startedAt.toISOString(), 'EX', LIVE_TTL_SECONDS)
      .sadd(ACTIVE_SET_KEY, sessionId)
      .exec();
  }

  async markEnded(sessionId: string) {
    await this.redis.pipeline().del(activeKey(sessionId)).srem(ACTIVE_SET_KEY, sessionId).exec();
  }

  /** Call on every audio chunk: resets the TTL so an active session doesn't expire mid-stream. */
  async touch(sessionId: string) {
    await this.redis.expire(activeKey(sessionId), LIVE_TTL_SECONDS);
  }

  async isLive(sessionId: string): Promise<boolean> {
    return (await this.redis.exists(activeKey(sessionId))) === 1;
  }

  async listActive(): Promise<ActiveSessionInfo[]> {
    const sessionIds = await this.redis.smembers(ACTIVE_SET_KEY);
    if (sessionIds.length === 0) return [];

    const results = await this.redis.pipeline(sessionIds.map((id) => ['get', activeKey(id)])).exec();

    const active: ActiveSessionInfo[] = [];
    const staleIds: string[] = [];
    results?.forEach(([err, value], index) => {
      const sessionId = sessionIds[index];
      if (!err && typeof value === 'string') {
        active.push({ sessionId, startedAt: value });
      } else {
        // The per-session key already expired (TTL) but the set entry
        // lingered - SET membership doesn't auto-expire with it. Self-heal
        // instead of returning a dangling sessionId with no startedAt.
        staleIds.push(sessionId);
      }
    });

    if (staleIds.length > 0) {
      await this.redis.srem(ACTIVE_SET_KEY, ...staleIds);
      this.logger.debug(`Pruned ${staleIds.length} stale active-session entries`);
    }

    return active;
  }
}
