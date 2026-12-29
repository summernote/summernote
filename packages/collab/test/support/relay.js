import { converter, DocStatus, OpSource } from '@yorkie-js/sdk';

/**
 * Connects Yorkie documents of one page with each other, as a server would, for
 * tests and for the example. Connect them before a store opens them, since what a
 * document creates before it has an actor would have the same ids in each of them.
 *
 * It uses internal API of the SDK, such as `applyWatchInit()`, `applyChangePack()`
 * and `subscribeLocalChangesInternal()`. A new version of the SDK can break it.
 */
export function connect(...documents) {
  // all changes in one order, as a server stores them
  const log = [];
  const clients = documents.map((document, idx) => ({ document, actor: String(idx + 1).padStart(24, '0'), received: 0, isOnline: true }));
  let isPaused = false;
  let isQueued = false;
  let isConnected = true;

  const push = (client) => {
    if (!client.document.hasLocalChanges()) {
      return;
    }
    // through the format of the network, or else the documents would share objects
    const message = converter.toChangePack(client.document.createChangePack());
    log.push({ client, message });
  };

  const pull = (client) => {
    while (client.received < log.length) {
      const { client: sender, message } = log[client.received++];
      if (sender !== client) {
        client.document.applyChanges(converter.fromChangePack(message).getChanges(), OpSource.Remote);
      }
    }
  };

  /** Takes the changes out of the queue, and removes for good what everybody knows is deleted. */
  const acknowledge = (client, message, known) => {
    const pack = converter.fromChangePack({ ...message, changes: [] });
    const vector = pack.getVersionVector();
    [...vector].forEach(([actor]) => vector.unset(actor));
    known.forEach((lamport, actor) => vector.set(actor, lamport));
    client.document.applyChangePack(pack);
  };

  const sync = () => {
    while (isConnected) {
      const start = log.length;
      const online = clients.filter(({ isOnline }) => isOnline);
      online.forEach(push);
      if (log.length === start) {
        return;
      }
      const sent = log.slice(start);
      // before the others are told, as a listener can make the next change
      sent.forEach(({ client, message }) => acknowledge(client, message, new Map()));
      online.forEach(pull);
      if (clients.some(({ document }) => document.hasLocalChanges())) {
        // somebody is offline, or a listener has made a change. It can be about text
        // that the others would remove now.
        continue;
      }

      const vectors = clients.map(({ document }) => document.getVersionVector());
      const known = new Map([...vectors[0]].map(([actor]) => [
        actor,
        vectors.map((vector) => vector.get(actor) ?? 0n).reduce((a, b) => a < b ? a : b),
      ]));
      const { message } = sent[0];
      online.forEach((client) => acknowledge(client, { ...message, checkpoint: { ...message.checkpoint, clientSeq: 0 } }, known));
    }
  };

  const schedule = () => {
    if (!isPaused && !isQueued && isConnected) {
      isQueued = true;
      queueMicrotask(() => {
        isQueued = false;
        if (!isPaused) {
          sync();
        }
      });
    }
  };

  clients.forEach(({ document, actor }) => {
    document.setActor(actor);
    // a document shows its own presence and the ones of others only when it is attached
    document.applyStatus(DocStatus.Attached);
    document.applyWatchInit(clients.map((client) => client.actor));
  });
  const unsubscribes = documents.map((document) => document.subscribeLocalChangesInternal(schedule));

  return {
    /** Delivers everything now, also when it is paused. */
    sync,
    pause() {
      isPaused = true;
    },
    resume() {
      isPaused = false;
      schedule();
    },
    /** What this document changes is kept until it is online again. */
    goOffline(document) {
      clients.find((client) => client.document === document).isOnline = false;
    },
    /**
     * A server sends the whole content to somebody who has missed a lot. Here that
     * is the one of another document, which must be up to date.
     */
    goOnline(document, snapshotOf) {
      const client = clients.find((each) => each.document === document);
      client.isOnline = true;
      if (snapshotOf) {
        client.received = log.length;
        document.applySnapshot(1n, snapshotOf.getVersionVector(), converter.snapshotToBytes(snapshotOf.getRootObject(), snapshotOf.presences));
      }
      schedule();
    },
    /** For good. The others do not see each other anymore. */
    disconnect() {
      isConnected = false;
      unsubscribes.forEach((unsubscribe) => unsubscribe());
      documents.forEach((document) => document.applyWatchInit([]));
    },
  };
}
