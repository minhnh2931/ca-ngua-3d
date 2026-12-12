// PeerJS transport (window.Peer): the host keeps one connection per guest, a guest keeps one to the host.
const PREFIX = 'cangua-';
const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 4 }, () => CHARS[Math.floor(Math.random() * CHARS.length)]).join('');

function openPeer(id) {
  return new Promise((resolve, reject) => {
    if (!window.Peer) return reject(new Error('Không tải được thư viện kết nối.'));
    const peer = id ? new window.Peer(id) : new window.Peer();
    const fail = setTimeout(() => { peer.destroy(); reject(new Error('Không nối được máy chủ tìm phòng.')); }, 10000);
    peer.on('open', () => { clearTimeout(fail); resolve(peer); });
    peer.on('error', (error) => { clearTimeout(fail); reject(error); });
    // the broker drops idle sockets; without this nobody new could find the room
    peer.on('disconnected', () => { if (!peer.destroyed) peer.reconnect(); });
  });
}

const BEAT = 5000;
const SILENT = 30000; // no sign of life for this long: the other end is gone

// calls check every few seconds; `frozen` is true when this device itself was asleep
function heartbeat(check) {
  let last = Date.now();
  return setInterval(() => {
    const now = Date.now();
    check(now, now - last > SILENT / 2);
    last = now;
  }, BEAT);
}

export async function hostRoom({ onJoin, onMessage, onLeave }) {
  const code = newCode();
  const peer = await openPeer(PREFIX + code);
  const guests = new Map(), seen = new Map();
  const gone = (id) => {
    const conn = guests.get(id);
    if (!guests.delete(id)) return;
    conn.close();
    onLeave(id);
  };
  peer.on('connection', (conn) => {
    conn.on('open', () => { guests.set(conn.peer, conn); seen.set(conn.peer, Date.now()); onJoin(conn.peer); });
    conn.on('data', (message) => {
      seen.set(conn.peer, Date.now());
      if (!message || typeof message !== 'object') return;
      if (message.t === 'bye') gone(conn.peer);
      else if (message.t !== 'ping') onMessage(conn.peer, message);
    });
    conn.on('close', () => gone(conn.peer));
  });
  heartbeat((now, frozen) => guests.forEach((conn, id) => {
    if (frozen) seen.set(id, now);
    else if (now - seen.get(id) > SILENT) return gone(id);
    conn.send({ t: 'ping' });
  }));
  window.addEventListener('pagehide', () => peer.destroy());
  return {
    code,
    send: (id, message) => guests.get(id)?.send(message),
    broadcast: (message) => guests.forEach((conn) => conn.send(message)),
    drop: (id) => { const conn = guests.get(id); guests.delete(id); setTimeout(() => conn?.close(), 500); },
  };
}

export async function joinRoom(code, { onMessage, onLeave }) {
  const peer = await openPeer();
  return new Promise((resolve, reject) => {
    const conn = peer.connect(PREFIX + code, { reliable: true });
    const fail = setTimeout(() => { peer.destroy(); reject(new Error('Không vào được phòng. Kiểm tra mã, hoặc thử mạng khác.')); }, 10000);
    let seen = 0, timer = null, left = false;
    const gone = () => {
      if (left) return;
      left = true;
      clearInterval(timer);
      peer.destroy();
      onLeave();
    };
    peer.on('error', (error) => {
      clearTimeout(fail);
      reject(error.type === 'peer-unavailable' ? new Error('Không có phòng nào mang mã này.') : error);
    });
    window.addEventListener('pagehide', () => {
      if (conn.open) conn.send({ t: 'bye' });
      peer.destroy();
    });
    conn.on('open', () => {
      clearTimeout(fail);
      seen = Date.now();
      timer = heartbeat((now, frozen) => {
        if (frozen) seen = now;
        else if (now - seen > SILENT) return gone();
        conn.send({ t: 'ping' });
      });
      resolve({ send: (message) => conn.send(message) });
    });
    conn.on('data', (message) => {
      seen = Date.now();
      if (message.t !== 'ping') onMessage(message);
    });
    conn.on('close', gone);
  });
}
