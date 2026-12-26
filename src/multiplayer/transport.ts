import type { NetMessage } from './protocol';

/**
 * Oda mesajlarını taşıyan katman. Room yalnızca bu arayüzü bilir.
 * Çevrimiçi oyun için aynı arayüzle bir Supabase Realtime (broadcast) sürümü yazıp
 * createTransport içinde döndürmek yeterlidir.
 */
export interface Transport {
  send(msg: NetMessage): void;
  /** Bu istemcinin kendi gönderdikleri dışındaki mesajlar. */
  onMessage(fn: (msg: NetMessage) => void): void;
  close(): void;
}

/** Aynı tarayıcının sekmeleri arasında çalışır; sunucu gerektirmez. */
export class LocalTransport implements Transport {
  private channel: BroadcastChannel;

  constructor(roomCode: string) {
    this.channel = new BroadcastChannel(`bilge-sancak:${roomCode}`);
  }
  send(msg: NetMessage) {
    this.channel.postMessage(msg);
  }
  onMessage(fn: (msg: NetMessage) => void) {
    this.channel.onmessage = (e: MessageEvent<NetMessage>) => fn(e.data);
  }
  close() {
    this.channel.close();
  }
}

export const createTransport = (roomCode: string): Transport => new LocalTransport(roomCode);
