import { MemoryStore } from '@summernote/collab/MemoryStore';
import { applyOps } from '@summernote/collab/doc';
import { repair } from '@summernote/collab/repair';

/** A store with another user, whose changes and selection a spec makes up. */
export class RemoteStore extends MemoryStore {
  constructor(schema, doc) {
    super(schema, doc);
    this.peers = [];
    this.peerListeners = new Set();
    this.applied = 0;
  }

  apply(ops) {
    this.applied++;
    super.apply(ops);
  }

  applyRemote(ops) {
    this.doc = repair(this.schema, applyOps(this.doc, ops));
    this.listeners.forEach((listener) => listener({ source: 'remote' }));
  }

  getPeers() {
    return this.peers;
  }

  setPeers(peers) {
    this.peers = peers;
    this.peerListeners.forEach((listener) => listener());
  }

  subscribePeers(listener) {
    this.peerListeners.add(listener);
    return () => this.peerListeners.delete(listener);
  }
}
