import type { AuditEvent, Identity } from "./types.js";

export class AuditStore {
  private readonly buffer: AuditEvent[] = [];
  private readonly maxEntries: number;

  constructor(maxEntries = 200) {
    this.maxEntries = Math.max(10, maxEntries);
  }

  record(event: AuditEvent): void {
    this.buffer.unshift(event);
    if (this.buffer.length > this.maxEntries) {
      this.buffer.length = this.maxEntries;
    }
  }

  queryForIdentity(
    identity: Identity,
    options?: { statusCode?: number; limit?: number }
  ): { scope: "organization" | "self"; events: AuditEvent[] } {
    const isAdmin = identity.roles.includes("admin");
    let events = isAdmin
      ? [...this.buffer]
      : this.buffer.filter((e) => e.sub === identity.sub);

    if (options?.statusCode !== undefined) {
      events = events.filter((e) => e.statusCode === options.statusCode);
    }

    if (options?.limit !== undefined && options.limit > 0) {
      events = events.slice(0, options.limit);
    }

    return {
      scope: isAdmin ? "organization" : "self",
      events
    };
  }

  getAll(): AuditEvent[] {
    return [...this.buffer];
  }

  clear(): void {
    this.buffer.length = 0;
  }
}
