import { Room, defineRoom } from "colyseus";
import { MongoClient } from "mongodb";

const TRACK_METERS = 1800;
const MAX_PLAYERS = 4;

class RaceRoom extends Room {
  maxClients = MAX_PLAYERS;
  async onCreate() {
    this.players = new Map();
    this.status = "waiting";
    this.mongo = new MongoClient(process.env.PLAYDROP_MONGO_URL);
    await this.mongo.connect();
    this.db = this.mongo.db();
    this.races = this.db.collection("uq_races");
    await this.races.createIndex({ roomId: 1 }, { unique: true });
    this.onMessage("snapshot", (client, message) => {
      client.send("reply", { requestId: message?.requestId, data: this.snapshot(client.auth.userId) });
    });
    this.onMessage("advance", async (client, message) => {
      const player = this.players.get(client.auth.userId);
      if (!player || this.status !== "running") return;
      const now = Date.now();
      if (player.lastAdvanceAt && now - player.lastAdvanceAt < 500) return;
      player.lastAdvanceAt = now;
      const meters = Math.max(0, Math.min(TRACK_METERS, Math.floor(Number(message?.meters) || 0)));
      player.meters = Math.max(player.meters, Math.min(meters, player.meters + 360));
      if (player.meters >= TRACK_METERS) player.finishedAt = Date.now();
      const racers = [...this.players.values()];
      if (racers.some((p) => p.meters >= TRACK_METERS)) this.status = "finished";
      await this.persist();
      const data = this.snapshot(client.auth.userId);
      client.send("reply", { requestId: message?.requestId, data });
      this.broadcast("state", data);
    });
    this.onMessage("leave", async (client) => {
      this.players.delete(client.auth.userId);
      if (this.players.size < 2 && this.status === "running") this.status = "waiting";
      await this.persist();
      this.sendStates();
    });
  }
  async onJoin(client) {
    const player = {
      id: String(client.auth.userId),
      name: String(client.auth.username || "Player").slice(0, 24),
      meters: 0,
      joinedAt: Date.now(),
      finishedAt: null
    };
    this.players.set(player.id, player);
    if (this.players.size >= 2) this.status = "running";
    await this.persist();
    this.broadcast("state", this.snapshot(null));
    client.send("state", this.snapshot(player.id));
  }
  async onLeave(client) {
    this.players.delete(String(client.auth.userId));
    if (this.players.size < 2 && this.status === "running") this.status = "waiting";
    await this.persist();
    this.broadcast("state", this.snapshot(null));
  }
  sendStates() {
    for (const client of this.clients) client.send("state", this.snapshot(client.auth.userId));
  }
  snapshot(userId) {
    return {
      match: { id: this.roomId, status: this.status },
      players: [...this.players.values()].sort((a,b) => b.meters-a.meters).map(p => ({
        id: p.id, name: p.name, country: "", meters: p.meters,
        finished: !!p.finishedAt, you: userId !== null && p.id === String(userId)
      })),
      trackMeters: TRACK_METERS, minimumPlayers: 2, maximumPlayers: MAX_PLAYERS
    };
  }
  async persist() {
    await this.races.updateOne(
      { roomId: this.roomId },
      { $set: { roomId: this.roomId, status: this.status, players: [...this.players.values()], updatedAt: new Date() }, $setOnInsert: { createdAt: new Date() } },
      { upsert: true }
    );
  }
  async onDispose() {
    await this.mongo?.close();
  }
}

export const rooms = { race: defineRoom(RaceRoom) };
