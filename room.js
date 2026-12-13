// Online room: who sits on which colour, and what travels between the devices.
// The host decides everything; guests only ask to roll or to move and replay what the host sends back.
import { COLORS, NAMES } from './rules.js';
import { hostRoom, joinRoom } from './net.js';
import { openLobby } from './menu.js';

const $ = (id) => document.getElementById(id);
const name = (color) => NAMES[COLORS[color]];

/** `game` is what main.js offers: variant, enterLobby, start, push, botTakeover, closed. */
export function createRoom(game) {
  let net = null, host = false, playing = false, refused = false, code = '', seats = [], you = null;

  const status = (text) => { $('room-status').textContent = text; };
  const link = () => {
    const url = new URL(location.href.split('?')[0]);
    url.search = new URLSearchParams({ ban: game.variant, room: code });
    return url.href;
  };
  const seatOf = (peer) => seats.findIndex((s) => s.peer === peer);

  function show() {
    $('room-entry').hidden = true;
    $('room-lobby').hidden = false;
    $('options').classList.add('in-room');
    $('variant').disabled = true;
    $('cards-mode').disabled = !host;
    $('level').disabled = !host; // the host runs the computer players
    $('room-id').textContent = code;
    $('room-start').hidden = !host;
    $('new').disabled = true;
    $('room-seats').replaceChildren(...seats.map((seat, color) => {
      const row = document.createElement('div');
      row.className = 'seat';
      row.dataset.color = COLORS[color];
      const who = color === you ? 'Bạn' : seat.peer === 'host' ? 'Chủ phòng' : seat.peer ? 'Người chơi' : seat.kind === 'ai' ? 'Máy' : 'Nghỉ';
      row.append(Object.assign(document.createElement('b'), { textContent: name(color).split(' - ')[0] }), who);
      const button = (text, action) => row.append(Object.assign(document.createElement('button'), { textContent: text, onclick: action }));
      if (!playing && !seat.peer) {
        button('Ngồi', () => (host ? sit('host', color) : net.send({ t: 'sit', color })));
        if (host) button(seat.kind === 'ai' ? 'Cho nghỉ' : 'Cho Máy', () => { seat.kind = seat.kind === 'ai' ? 'off' : 'ai'; publish(); });
      }
      return row;
    }));
  }

  // host: send the seats to everyone and redraw
  function publish() {
    seats.forEach((seat) => {
      if (seat.peer && seat.peer !== 'host') net.send(seat.peer, { t: 'lobby', code, variant: game.variant, seats, you: seatOf(seat.peer) });
    });
    you = seatOf('host');
    show();
  }

  function sit(peer, color) {
    if (playing || !Number.isInteger(color) || !seats[color] || seats[color].peer) return;
    const old = seatOf(peer);
    if (old >= 0) seats[old] = { kind: 'ai', peer: null };
    seats[color] = { kind: 'human', peer };
    publish();
  }

  const handlers = {
    onJoin(peer) {
      const color = seats.findIndex((s) => !s.peer);
      if (playing || color < 0) {
        net.send(peer, { t: 'refused', why: playing ? 'Ván đang chơi, chờ ván sau.' : 'Phòng đã đủ người.' });
        net.drop(peer);
        return;
      }
      sit(peer, color);
    },
    onMessage(peer, message) {
      const color = seatOf(peer);
      if (color < 0) return;
      if (message.t === 'sit') sit(peer, message.color);
      else if (['roll', 'move', 'choose'].includes(message.t)) game.push({ ...message, color });
    },
    onLeave(peer) {
      const color = seatOf(peer);
      if (color < 0) return;
      seats[color] = { kind: 'ai', peer: null };
      publish();
      if (playing) game.botTakeover(color);
    },
  };

  const guestHandlers = {
    onMessage(message) {
      if (message.t === 'lobby') {
        // the other board is another page load
        if (message.variant !== game.variant) return void (location.search = new URLSearchParams({ ban: message.variant, room: message.code }));
        ({ code, seats, you } = message);
        show();
        status('Chờ chủ phòng bắt đầu.');
      } else if (message.t === 'start') {
        playing = true;
        show();
        status('');
        $('cards-mode').checked = !!message.cards;
        game.start(message.kinds, { host: false, color: you, send: net.send }, !!message.cards);
      } else if (message.t === 'refused') {
        refused = true;
        status(message.why);
      } else game.push(message);
    },
    onLeave() {
      if (refused) return;
      status('Mất kết nối với chủ phòng.');
      game.closed('Chủ phòng đã thoát. Bấm Rời phòng để chơi tiếp.');
      openLobby(true); // where that button is
    },
  };

  function start() {
    if (seats.filter((s) => s.kind !== 'off').length < 2) return status('Cần ít nhất 2 màu tham gia.');
    playing = true;
    const kinds = seats.map((s) => s.kind);
    const cards = game.cardsWanted();
    net.broadcast({ t: 'start', kinds, cards });
    show();
    status('');
    $('room-start').textContent = 'Chơi ván mới';
    game.start(kinds, { host: true, color: you, send: net.broadcast }, cards);
  }

  async function enter(asHost, wanted) {
    $('room-create').disabled = $('room-join').disabled = true;
    status('Đang kết nối…');
    try {
      host = asHost;
      if (asHost) {
        net = await hostRoom(handlers);
        code = net.code;
        seats = COLORS.map((_, i) => ({ kind: i && $(`p-${COLORS[i]}`).value === 'off' ? 'off' : 'ai', peer: null }));
        seats[0] = { kind: 'human', peer: 'host' };
        game.enterLobby();
        publish();
        status('Gửi mã hoặc link cho bạn bè, đủ người thì bấm Bắt đầu.');
      } else {
        game.enterLobby();
        net = await joinRoom(wanted, guestHandlers);
      }
    } catch (error) {
      net = null;
      status(error.message || 'Không kết nối được.');
    }
    $('room-create').disabled = $('room-join').disabled = false;
  }

  $('room-create').onclick = () => enter(true);
  $('room-join').onclick = () => {
    const wanted = $('room-code').value.trim().toUpperCase();
    if (wanted.length === 4) enter(false, wanted);
    else status('Mã phòng gồm 4 ký tự.');
  };
  $('room-start').onclick = start;
  $('room-copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(link());
      status('Đã chép link mời.');
    } catch {
      status(link()); // no clipboard access: show it to copy by hand
    }
  };
  $('room-leave').onclick = () => { location.search = new URLSearchParams({ ban: game.variant }); };

  const api = {
    over() { // a finished game opens the seats again
      if (!net || !playing) return;
      playing = false;
      if (host) publish();
      else show();
    },
  };

  const invited = new URLSearchParams(location.search).get('room');
  if (invited) {
    openLobby(false);
    $('room-code').value = invited.toUpperCase();
    enter(false, invited.toUpperCase());
  }
  return api;
}
