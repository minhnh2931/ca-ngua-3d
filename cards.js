// The 60 cards and what they do. Pure like rules.js: no DOM, no three.js (tested by test_cards.mjs).
// A card becomes a list of options. One option is played at once, several are offered to the
// player, none means the card is wasted. Every device builds the same list, so online only the
// chosen index travels.
import {
  YARD, TIP, LAST, RING_SIZE, START, COLORS, NAMES, tipCell, cellOf, squareAt, isCorner, isGate,
  occupant, effectOn, moveFor, retreatFor, legalMoves, applyMove,
} from './rules.js';

const R = (name, text) => ({ good: true, name, text });
const P = (name, text) => ({ good: false, name, text });

// index 0 is card 1; 1-30 are rewards, 31-60 penalties
export const CARDS = [
  R('Thần Mã Xuất Trận', 'Đưa ngay 1 quân từ chuồng ra ô xuất phát, không cần đổ 6.'),
  R('Song Mã Xuất Kích', 'Còn ít nhất 2 quân trong chuồng: đưa cùng lúc 2 quân ra, một quân ở ô xuất phát, một quân ở ô kế tiếp.'),
  R('Vó Ngựa Thần Tốc', 'Chọn 1 quân trên đường đua tiến thêm 6 bước ngay.'),
  R('Đại Lộ Thông Thoáng', 'Chọn 1 quân trên đường đua tiến thêm 4 bước ngay.'),
  R('Gió Cuốn Vó Phi', 'Chọn 1 quân trên đường đua tiến thêm 3 bước ngay.'),
  R('Tốc Độ Tối Đa', 'Quân đi đầu tiên sau lá này được đi gấp đôi số bước.'),
  R('Thần Mã Nhảy Vọt', 'Chọn 1 quân đang bị chặn ngay trước mặt, nhảy vượt qua 2 bước.'),
  R('Đường Tắt Kỳ Diệu', 'Chọn 1 quân tiến thẳng tới góc rẽ tiếp theo.'),
  R('Chiến Mã Tiên Phong', 'Quân đang dẫn đầu của bạn tiến thêm 5 bước ngay.'),
  R('Hồi Sức Thần Tốc', 'Quân xa đích nhất của bạn tiến thêm 6 bước.'),
  R('Song Mã Tấn Tốc', 'Được đổ xúc xắc và đi thêm 1 lượt.'),
  R('Xúc Xắc May Mắn', 'Được đổ lại xúc xắc nếu kết quả vừa đổ không như ý.'),
  R('Xúc Xắc Nhân Đôi', 'Đổ thêm một lần nữa và cộng dồn vào từng viên.'),
  R('Lệnh Triệu Hồi Số 6', 'Lượt sau của bạn, một viên xúc xắc mặc định ra 6.'),
  R('Vòng Quay May Mắn', 'Chọn tùy ý từ 1 đến 6 để thêm một nước đi trong lượt này.'),
  R('Khiên Thần Hộ Thể', 'Chọn 1 quân: không bị đá trong 1 vòng đấu.'),
  R('Thần Mã Hộ Vệ', 'Mọi quân của bạn trên đường đua không bị đá trong 1 vòng đấu.'),
  R('Lối Đi Đặc Cách', 'Quân của bạn được đi xuyên qua quân khác trong lượt này.'),
  R('Huy Hiệu Hoàng Tộc', '1 quân của bạn miễn nhiễm với 1 lá Thẻ Phạt.'),
  R('Bảo Vật Hoàng Gia', 'Giữ lá này: tự động chặn 1 cú đá của đối phương.'),
  R('Thừa Thắng Xông Lên', 'Nếu đá được quân trong lượt này, bạn thêm 1 lượt đổ.'),
  R('Móng Ngựa Vàng', 'Chọn 1 quân tiến 2 bước, trúng quân địch thì đá về chuồng.'),
  R('Ngựa Bay Qua Trạm', 'Chọn 1 quân bay tới ngay sau lưng quân đối phương gần nhất.'),
  R('Ánh Sáng Thần Linh', 'Đổi chỗ 1 quân của bạn với 1 quân đối phương trên đường đua.'),
  R('Đại Tiệc Chuồng Ngựa', 'Mọi người chơi khác lùi quân dẫn đầu của họ 2 bước.'),
  R('Vượt Ải An Toàn', 'Quân đứng trước cửa chuồng được vào thẳng ô số 1.'),
  R('Cờ Đến Tay', 'Chọn 1 quân trong chuồng đích tiến lên 1 bậc.'),
  R('Vó Ngựa Phát Tài', 'Nếu lượt này đổ được số 6, rút thêm 1 Thẻ Thưởng.'),
  R('Vũ Điệu Chiến Thắng', 'Đưa 1 quân đang ở ô số 5 lên thẳng ô số 6.'),
  R('Về Đích Thần Tốc', 'Chọn 1 quân trong chuồng đích tiến lên 2 bậc.'),
  P('Ngựa Mệt Nghỉ Ngơi', 'Chọn 1 quân đang đi phải quay về chuồng.'),
  P('Bị Đá Về Chuồng', 'Quân dẫn đầu của bạn bị đá về chuồng.'),
  P('Quay Về Vạch Xuất Phát', 'Chọn 1 quân quay lại ô xuất phát.'),
  P('Vấp Đá Sẩy Chân', 'Chọn 1 quân của bạn lùi 3 bước.'),
  P('Lùi Lại 3 Bước', 'Quân đi đầu tiên sau lá này phải lùi lại 3 bước.'),
  P('Lùi 5 Bước', 'Quân gần đích nhất của bạn lùi 5 bước.'),
  P('Gió Ngược Cản Bước', 'Mọi quân của bạn trên đường đua lùi 2 bước.'),
  P('Vấp Rễ Cổ Thụ', 'Chọn 1 quân đang đi lùi 4 bước.'),
  P('Dây Cương Bị Đứt', 'Chọn 1 quân lùi thẳng về góc rẽ phía sau gần nhất.'),
  P('Phạt Về Chuồng', 'Nếu có từ 3 quân trên bàn, 1 quân phải về chuồng.'),
  P('Kẹt Trong Bão Cát', 'Bạn mất lượt đổ ở vòng kế tiếp.'),
  P('Mất Lượt Đổ', 'Bỏ lượt đang chơi, chuyển cho người kế tiếp.'),
  P('Ngựa Đuối Sức', 'Chọn 1 quân bị khóa tại chỗ trong 2 vòng đấu.'),
  P('Hết Sức Dừng Chân', 'Quân đi đầu tiên sau lá này không được đi ở lượt sau.'),
  P('Ngựa Lười Di Chuyển', 'Lượt sau chỉ đi được một nửa số xúc xắc (làm tròn xuống).'),
  P('Chiến Mã Đóng Băng', 'Mọi quân của bạn bị đóng băng trong 1 vòng đấu.'),
  P('Trở Ngại Đường Đua', 'Không được xuất quân cho tới khi có người khác bị đá.'),
  P('Đứng Yên Chờ Lượt', 'Cấm xuất quân trong 2 vòng đấu.'),
  P('Bẫy Đầm Lầy', 'Quân dẫn đầu sa lầy: phải đổ số chẵn mới đi tiếp được.'),
  P('Lạc Vào Mê Cung', 'Quân dẫn đầu lạc đường: phải đổ 1 hoặc 6 mới đi tiếp được.'),
  P('Sương Mù Che Lối', 'Bạn không được đá quân đối phương trong 1 vòng đấu.'),
  P('Vó Ngựa Lạc Đường', 'Lượt sau, xúc xắc của bạn là số bước đi lùi.'),
  P('Đường Đua Trơn Trượt', 'Lượt sau, viên nào ra 6 thì bị trượt ngã, mất nước đi đó.'),
  P('Ngựa Trúng Gió', 'Mất hết hiệu ứng bảo vệ và tăng tốc trên quân của bạn.'),
  P('Bão Cát Chặn Lối', 'Chọn 1 quân bị đẩy lùi về sau quân đối phương gần nhất.'),
  P('Vấp Đá Tròn', 'Quân đứng trước cửa chuồng phải lùi 3 bước.'),
  P('Kẹt Hố Sâu', 'Quân trong chuồng đích tụt xuống 1 bậc.'),
  P('Nhường Bước Đối Thủ', 'Người chơi kế bên phải bạn được thêm 1 lượt đổ.'),
  P('Nhường Lượt Đối Phương', 'Chọn 1 người chơi khác tiến quân dẫn đầu của họ 3 bước.'),
  P('Chia Sẻ Lợi Thế', 'Mọi người chơi khác tiến quân dẫn đầu của họ 2 bước.'),
];

export const card = (id) => CARDS[id - 1];

/** Fresh pile. `random` is only used on the host: guests are told which card came up. */
export function shuffled(random = Math.random) {
  const deck = CARDS.map((_, i) => i + 1);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

/** What a turn still owes: filled by cards, used up as the turn goes on. */
export const turnFlags = () => ({ again: 0, onKick: false, double: false, back: false, tired: false, stop: false });

const clone = (state) => ({ pos: state.pos.map((horses) => [...horses]), effects: state.effects.map((e) => ({ ...e })) });

/**
 * Options of card `id` for `color`. ctx: dice (values left to use), active (colours in the game),
 * extra (two spare throws decided with the roll).
 * An option: {moves, add, remove, flags, dice, pick (horses to click), label (button text)}.
 */
export function cardOptions(state, color, id, { dice = [], active = [0, 1, 2, 3], extra = [1, 1] } = {}) {
  const pos = state.pos[color];
  const all = [0, 1, 2, 3];
  const ring = all.filter((h) => pos[h] !== YARD && pos[h] < TIP);      // still on the way round
  const out = all.filter((h) => pos[h] !== YARD && pos[h] <= TIP);      // on the track, tip cell included
  const lane = all.filter((h) => pos[h] > TIP);
  const board = all.filter((h) => pos[h] !== YARD);
  const front = (list) => [...list].sort((a, b) => pos[b] - pos[a]);
  const others = active.filter((c) => c !== color);
  const leader = (c, board_ = state) => [0, 1, 2, 3]
    .filter((h) => board_.pos[c][h] !== YARD && board_.pos[c][h] < TIP)
    .sort((a, b) => board_.pos[c][b] - board_.pos[c][a]);

  const advance = (h, n, c = color, board_ = state) => (board_.pos[c][h] === YARD || board_.pos[c][h] >= TIP ? null : moveFor(board_, c, h, n, { card: true }));
  const jumpTo = (c, h, to, path = [to]) => ({ color: c, horse: h, from: state.pos[c][h], to, path, die: 0, kick: null, jump: true });
  const home = (h) => jumpTo(color, h, YARD);
  const single = (h, moves) => ({ moves, pick: [{ color, horse: h }] });
  const each = (list, make) => list.map((h) => [h, make(h)]).filter(([, m]) => m).map(([h, m]) => single(h, [m]));
  const first = (list, make) => each(list, make).slice(0, 1);
  const effect = (type, fields = {}) => ({ type, color, horse: null, turns: Infinity, fresh: true, card: id, ...fields });
  const own = (type, fields) => [{ add: [effect(type, fields)] }];
  const perHorse = (list, type, fields) => list.map((h) => ({ add: [effect(type, { horse: h, ...fields })], pick: [{ color, horse: h }] }));
  const flag = (flags) => [{ flags }];

  // several horses, possibly of several colours, one after the other on a trial board
  const chain = (steps) => {
    const trial = clone(state);
    const moves = [];
    for (const step of steps) {
      const move = step(trial);
      if (move) { applyMove(trial, move); moves.push(move); }
    }
    return moves.length ? [{ moves }] : [];
  };

  const exit = (h) => (pos[h] === YARD ? moveFor(state, color, h, 6, { card: true }) : null);
  const waiting = all.filter((h) => pos[h] === YARD);

  // nearest enemy `dir` (+1 ahead, -1 behind) of horse h on the ring, as own progress
  const enemyAt = (h, dir) => {
    for (let p = pos[h] + dir; p > 0 && p <= TIP; p += dir) {
      const who = occupant(state, cellOf(color, p));
      if (who && who.color !== color) return p;
    }
    return null;
  };
  // the counted cell just behind progress p
  const behind = (p) => { let q = p - 1; while (q > 0 && isGate(cellOf(color, q))) q--; return q; };
  const free = (p) => !occupant(state, cellOf(color, p));
  const corner = (h, dir) => {
    for (let p = pos[h] + dir; p > 0 && p <= TIP; p += dir) {
      const cell = cellOf(color, p);
      if (isCorner(cell) && !isGate(cell)) return p;
    }
    return null;
  };
  const steps = (a, b) => { let n = 0; for (let p = a + 1; p <= b; p++) if (!isGate(cellOf(color, p))) n++; return n; };
  const climb = (h, n) => {
    const to = pos[h] + n;
    if (pos[h] <= TIP || to > LAST) return null;
    const path = [];
    for (let p = pos[h] + 1; p <= to; p++) { if (!free(p)) return null; path.push(p); }
    return { color, horse: h, from: pos[h], to, path, die: n, kick: null };
  };

  switch (id) {
    case 1: return waiting.length ? first(waiting, exit) : [];
    case 2: {
      if (waiting.length < 2) return [];
      return chain([
        (trial) => moveFor(trial, color, waiting[0], 6, { card: true }),
        (trial) => {
          const h = waiting[1];
          const hit = occupant(trial, cellOf(color, 1));
          if (effectOn(trial, 'noexit', color) || (hit && (hit.color === color || effectOn(trial, 'shield', hit.color, hit.horse)))) return null;
          return { color, horse: h, from: YARD, to: 1, path: [0, 1], die: 6, kick: hit };
        },
      ]);
    }
    case 3: return each(ring, (h) => advance(h, 6));
    case 4: return each(ring, (h) => advance(h, 4));
    case 5: return each(ring, (h) => advance(h, 3));
    case 6: return flag({ double: true });
    case 7: return each(ring, (h) => {
      const next = moveFor(state, color, h, 1, { card: true });
      const blocked = !next || occupant(state, cellOf(color, next.path[0]));
      return blocked ? moveFor(state, color, h, 2, { card: true, pass: true }) : null;
    });
    case 8: return each(ring, (h) => { const p = corner(h, 1); return p === null ? null : advance(h, steps(pos[h], p)); });
    case 9: return first(front(ring), (h) => advance(h, 5));
    case 10: return first(front(ring).reverse(), (h) => advance(h, 6));
    case 11: return flag({ again: 1 });
    case 12: return [{ label: 'Đổ lại', dice: [...extra] }, { label: 'Giữ nguyên' }];
    case 13: return [{ dice: dice.map((v, i) => v + extra[i % 2]) }];
    case 14: return own('forced6', { turns: 1 });
    case 15: return [1, 2, 3, 4, 5, 6].map((v) => ({ label: String(v), dice: [...dice, v] }));
    case 16: return perHorse(out, 'shield');
    case 17: return own('shield');
    case 18: return own('pass', { turns: 0 });
    case 19: return perHorse(board, 'immune');
    case 20: return own('royal');
    case 21: return flag({ onKick: true });
    case 22: return each(ring, (h) => advance(h, 2));
    case 23: return each(ring, (h) => {
      const enemy = enemyAt(h, 1);
      if (enemy === null) return null;
      const to = behind(enemy);
      return to > pos[h] && free(to) && moveFor(state, color, h, 1, { card: true, pass: true }) ? jumpTo(color, h, to) : null;
    });
    case 24: {
      const options = [];
      for (const h of out.filter((i) => pos[i] > 0)) {
        for (const c of others) {
          for (let k = 0; k < 4; k++) {
            const theirs = state.pos[c][k];
            if (theirs === YARD || theirs <= 0 || theirs > TIP || effectOn(state, 'shield', c, k) || effectOn(state, 'frozen', color, h) || effectOn(state, 'locked', color, h)) continue;
            const mineThere = (cellOf(c, theirs) - tipCell(color) - START + 2 * RING_SIZE) % RING_SIZE;
            const theirsThere = (cellOf(color, pos[h]) - tipCell(c) - START + 2 * RING_SIZE) % RING_SIZE;
            if (mineThere < 1 || mineThere > TIP || theirsThere < 1 || theirsThere > TIP) continue;
            options.push({ moves: [jumpTo(color, h, mineThere), jumpTo(c, k, theirsThere)], pick: [{ color, horse: h }, { color: c, horse: k }] });
          }
        }
      }
      return options;
    }
    case 25: return chain(others.map((c) => (trial) => {
      const h = leader(c, trial)[0];
      return h === undefined ? null : retreatFor(trial, c, h, 2);
    }));
    case 26: {
      const h = out.find((i) => pos[i] === TIP);
      return h !== undefined && free(TIP + 1) ? [single(h, [{ color, horse: h, from: TIP, to: TIP + 1, path: [TIP + 1], die: 0, kick: null }])] : [];
    }
    case 27: return each(lane, (h) => climb(h, 1));
    case 28: return [{}]; // the extra card is drawn with the roll
    case 29: return first(lane.filter((h) => pos[h] === squareAt(5)), (h) => climb(h, 1));
    case 30: return each(lane, (h) => climb(h, 2));
  }

  // penalties: an immune horse shrugs off what would move or pin it, and the badge is spent
  const guard = (options) => options.map((option) => {
    const spent = [];
    const moves = (option.moves ?? []).filter((m) => {
      const badge = effectOn(state, 'immune', m.color, m.horse);
      if (badge) spent.push(badge);
      return !badge;
    });
    const add = (option.add ?? []).filter((e) => {
      const badge = e.horse === null ? null : effectOn(state, 'immune', e.color, e.horse);
      if (badge) spent.push(badge);
      return !badge;
    });
    return { ...option, moves, add, remove: [...(option.remove ?? []), ...spent] };
  });
  const back = (h, n) => retreatFor(state, color, h, n);

  switch (id) {
    case 31: return guard(each(out, home));
    case 32: return guard(first(front(out), home));
    case 33: return guard(each(out.filter((h) => pos[h] > 0), (h) => (free(0) ? jumpTo(color, h, 0) : null)));
    case 34: return guard(each(out, (h) => back(h, 3)));
    case 35: return flag({ back: true });
    case 36: return guard(first(front(out), (h) => back(h, 5)));
    case 37: return guard(chain(front(out).reverse().map((h) => (trial) => retreatFor(trial, color, h, 2))));
    case 38: return guard(each(out, (h) => back(h, 4)));
    case 39: return guard(each(out, (h) => {
      const p = corner(h, -1);
      return p === null ? null : back(h, steps(p, pos[h]));
    }));
    case 40: return board.length >= 3 ? guard(each(out, home)) : [];
    case 41: return own('skip', { turns: 1 });
    case 42: return flag({ stop: true });
    case 43: return guard(perHorse(board, 'locked', { turns: 2 }));
    case 44: return flag({ tired: true });
    case 45: return own('half', { turns: 1 });
    case 46: return own('frozen', { turns: 1 });
    case 47: return own('noexit', { untilKick: true });
    case 48: return own('noexit', { turns: 2 });
    case 49: return guard(perHorse(front(ring).slice(0, 1), 'swamp'));
    case 50: return guard(perHorse(front(ring).slice(0, 1), 'maze'));
    case 51: return own('nokick', { turns: 1 });
    case 52: return own('backward', { turns: 1 });
    case 53: return own('slip', { turns: 1 });
    case 54: {
      const lost = state.effects.filter((e) => e.color === color && ['shield', 'immune', 'pass'].includes(e.type));
      return lost.length ? [{ remove: lost }] : [];
    }
    case 55: return guard(each(ring, (h) => {
      const enemy = enemyAt(h, -1);
      if (enemy === null) return null;
      const to = behind(enemy);
      return to > 0 && free(to) ? jumpTo(color, h, to) : null;
    }));
    case 56: return guard(first(out.filter((h) => pos[h] === TIP), (h) => back(h, 3)));
    case 57: return guard(each(lane, (h) => (free(pos[h] - 1) ? { color, horse: h, from: pos[h], to: pos[h] - 1, path: [pos[h] - 1], die: 1, kick: null } : null)));
    case 58: {
      let next = (color + 3) % 4;
      while (!active.includes(next)) next = (next + 3) % 4;
      return next === color ? [] : [{ add: [effect('bonus', { color: next, fresh: false })] }];
    }
    case 59: return others.map((c) => {
      const h = leader(c)[0];
      const move = h === undefined ? null : advance(h, 3, c);
      return move ? { moves: [move], pick: [{ color: c, horse: h }], label: NAMES[COLORS[c]].split(' - ')[0] } : null;
    }).filter(Boolean);
    case 60: return chain(others.map((c) => (trial) => {
      const h = leader(c, trial)[0];
      return h === undefined ? null : advance(h, 2, c, trial);
    }));
    default: return [];
  }
}

/** Effects and turn flags of a chosen option. Its moves are applied by the caller, one by one. */
export function applyOption(state, option, flags) {
  if (option.remove?.length) state.effects = state.effects.filter((e) => !option.remove.includes(e));
  for (const e of option.add ?? []) state.effects.push({ ...e, uid: state.uid = (state.uid ?? 0) + 1 });
  for (const [key, value] of Object.entries(option.flags ?? {})) flags[key] = key === 'again' ? flags.again + value : value;
}

/** After a horse of the playing colour moved: what the pending cards add. Returns follow-up moves to play. */
export function afterMove(state, color, move, flags) {
  if (move.color !== color) return [];
  const follow = [];
  const { horse } = move;
  if (move.kick && !move.blocked && flags.onKick) { flags.onKick = false; flags.again++; }
  if (move.blocked) return follow;
  if (flags.double) {
    flags.double = false;
    const again = state.pos[color][horse] < TIP ? moveFor(state, color, horse, move.die, { card: true }) : null;
    if (again) return [again]; // the caller comes back after playing it
  }
  if (flags.back) {
    flags.back = false;
    const retreat = retreatFor(state, color, horse, 3);
    if (retreat) follow.push(retreat);
  }
  if (flags.tired) {
    flags.tired = false;
    applyOption(state, { add: [{ type: 'locked', color, horse, turns: 1, fresh: true, card: 44 }] }, flags);
  }
  return follow;
}

/** A new turn of `color` (not an extra throw inside one). Returns {skip, again}. */
export function beginTurn(state, color) {
  state.effects = state.effects.filter((e) => !(e.color === color && e.type === 'shield' && !e.fresh));
  const skip = effectOn(state, 'skip', color, null, true);
  const bonus = effectOn(state, 'bonus', color);
  if (bonus) state.effects = state.effects.filter((e) => e !== bonus);
  return { skip: !!skip, again: bonus ? 1 : 0 };
}

/** The turn of `color` is over: count its effects down. */
export function endTurn(state, color) {
  state.effects = state.effects.filter((e) => {
    if (e.color !== color) return true;
    if (e.turns === 0) return false;
    if (e.fresh) { e.fresh = false; return true; }
    return --e.turns > 0;
  });
}

/** How the dice of a throw are changed by effects drawn earlier. */
export function bendDice(state, color, values) {
  let dice = [...values];
  if (effectOn(state, 'slip', color, null, true)) dice = dice.filter((v) => v !== 6);
  if (effectOn(state, 'half', color, null, true)) dice = dice.map((v) => Math.floor(v / 2)).filter(Boolean);
  return dice;
}

/** The computer's pick among several options. */
export function chooseOption(state, color, options, dice) {
  const worth = (option) => {
    let value = 0;
    for (const m of option.moves ?? []) {
      const gain = m.to === YARD ? -(m.from + 30) : m.from === YARD ? 30 : m.to - m.from;
      value += m.color === color ? gain : -gain;
      if (m.kick) value += m.kick.color === color ? -60 : 60;
    }
    for (const e of option.add ?? []) {
      // protect the horse that has come furthest, pin the one that matters least
      if (e.horse !== null && e.horse !== undefined) value += (e.type === 'locked' ? -1 : 1) * state.pos[color][e.horse];
    }
    if (option.dice) {
      const best = legalMoves(state, color, option.dice).map((m) => (m.kick ? 100 : 0) + (m.from === YARD ? 50 : 0) + m.to);
      value += best.length ? 100 + Math.max(...best) : 0;
    } else if (option.label === 'Giữ nguyên' && legalMoves(state, color, dice).length) value += 200;
    return value;
  };
  const scores = options.map(worth);
  return scores.indexOf(Math.max(...scores));
}
