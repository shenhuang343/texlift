// WORKER_SOURCE is bundled at build time. A file:// page needs no server.
const url = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' }));
let active;
let nextId = 0;
const pending = new Map();

export function stop() {
  active?.terminate();
  active = null;
  for (const { timer, reject } of pending.values()) {
    clearTimeout(timer);
    reject(new Error('WORKER_STOP'));
  }
  pending.clear();
}

function start() {
  active = new Worker(url);
  active.onmessage = ({ data: { id, error, result } }) => {
    const item = pending.get(id);
    if (!item) return;
    pending.delete(id);
    clearTimeout(item.timer);
    if (error) item.reject(new Error(error));
    else item.resolve(result);
  };
  active.onerror = stop;
}

export function request(type, args) {
  if (!active) start();
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(stop, 30000);
    pending.set(id, { resolve, reject, timer });
    active.postMessage({ type, id, ...args });
  });
}
