// functions/api/baseball/[[path]].js — jagijudo.com/baseball 2인 실시간 숫자야구 API (Cloudflare Pages Functions + D1)
// · 방 코드 4자리(1000~9999) 하나가 한 판. 로그인·개인정보 없음.
// · 라우트: POST /api/baseball/create · POST /api/baseball/join · GET /api/baseball/state · POST /api/baseball/action
// · action op: set_rules · set_secret · set_name · draw_card · guess · rematch (body.action도 op 별칭으로 허용)
// · 상태: waiting(1명) → setup(2명) → [draw] → playing → finished → (rematch) setup
// · 모든 변경은 ver 낙관적 동시성(UPDATE ... WHERE code=? AND ver=?)으로 처리.
//   단 set_name(애칭)은 게임 상태와 무관하므로 ver 를 올리지 않고 어느 상태에서도 허용.
// · 상대의 비밀 숫자는 finished 전까지 응답에 절대 포함하지 않는다.
// · 애칭(nickname)은 공개 정보(1~12자, 제어문자 금지). 비밀 숫자·추리는 첫 자리에 0을 쓸 수 없다.

const ROOM_TTL_MS = 2 * 60 * 60 * 1000; // 마지막 성공 변경/생성 후 2시간. state 조회는 연장하지 않음.
const CODE_MIN = 1000;
const CODE_SPAN = 9000; // 1000~9999
const NICK_MAX = 12;
const NICK_ERR = '애칭은 1~12자로 입력해 주세요.';
const LEADING_ZERO_MSG = '첫 자리에는 0이 올 수 없어요. 0은 둘째 자리부터 쓸 수 있어요.';

let schemaReady = false;

function responseHeaders(extra) {
  const h = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  };
  if (extra) {
    const keys = Object.keys(extra);
    for (let i = 0; i < keys.length; i++) h[keys[i]] = extra[keys[i]];
  }
  return h;
}

function json(data, status, headers) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: responseHeaders(headers || null)
  });
}

function fail(status, code, error, headers) {
  return json({ ok: false, code: code, error: error }, status || 400, headers || null);
}

async function ensureSchema(db) {
  if (schemaReady) return;
  try {
    await db.batch([
      db.prepare(`CREATE TABLE IF NOT EXISTS jgj_bb_rooms (
        code TEXT PRIMARY KEY,
        digits INTEGER DEFAULT 3,
        status TEXT DEFAULT 'waiting',
        first_mode TEXT DEFAULT 'random',
        first_seat INTEGER,
        turn_seat INTEGER,
        winner_seat INTEGER,
        cards_json TEXT,
        picked_card INTEGER,
        picked_seat INTEGER,
        guesses_json TEXT DEFAULT '[]',
        ver INTEGER DEFAULT 1,
        created_at INTEGER,
        updated_at INTEGER,
        expires_at INTEGER
      )`),
      db.prepare(`CREATE TABLE IF NOT EXISTS jgj_bb_players (
        code TEXT,
        seat INTEGER,
        token TEXT UNIQUE,
        secret TEXT,
        nickname TEXT,
        joined_at INTEGER,
        last_seen INTEGER,
        PRIMARY KEY (code, seat)
      )`),
      db.prepare('CREATE INDEX IF NOT EXISTS idx_jgj_bb_players_token ON jgj_bb_players(token)'),
      db.prepare('CREATE INDEX IF NOT EXISTS idx_jgj_bb_rooms_expires ON jgj_bb_rooms(expires_at)')
    ]);
    // 기존 D1(닉네임 컬럼이 없던 jgj_bb_players) 마이그레이션.
    // 이미 컬럼이 있으면 'duplicate column name' 예외 → 무시한다. (CREATE TABLE IF NOT EXISTS 는 기존 테이블을 바꾸지 않음)
    try {
      await db.prepare('ALTER TABLE jgj_bb_players ADD COLUMN nickname TEXT').run();
    } catch (e2) {}
    schemaReady = true;
  } catch (e) {
    schemaReady = false;
    throw e;
  }
}

function getDb(env) {
  if (!env) return null;
  return env.BASEBALL_DB || env.jgj_db || env.DB || null;
}

function randInt(n) {
  // crypto 기반 0~n-1 (모듈로 편향을 줄이기 위해 거부 샘플링)
  const limit = Math.floor(0x100000000 / n) * n;
  const arr = new Uint32Array(1);
  let v = 0;
  do {
    crypto.getRandomValues(arr);
    v = arr[0];
  } while (v >= limit);
  return v % n;
}

function newToken() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
  }
  return out;
}

function randomSecret(digits) {
  // 첫 자리는 1~9 중에서, 나머지 자리는 남은 숫자(0 포함) 중 중복 없이
  const firstPool = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
  let out = firstPool.splice(randInt(firstPool.length), 1)[0];
  const restPool = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'].filter(function (c) { return out.indexOf(c) === -1; });
  for (let i = 1; i < digits; i++) {
    const idx = randInt(restPool.length);
    out += restPool.splice(idx, 1)[0];
  }
  return out;
}

function shuffledRoles() {
  // 0번 카드가 '선공'일지 '후공'일지 무작위
  return randInt(2) === 0 ? ['선공', '후공'] : ['후공', '선공'];
}

function digitsPatternOk(s, digits) {
  return typeof s === 'string' && s.length === digits && /^[0-9]+$/.test(s);
}

function hasDuplicateDigits(s) {
  for (let i = 0; i < s.length; i++) {
    for (let j = i + 1; j < s.length; j++) {
      if (s.charAt(i) === s.charAt(j)) return true;
    }
  }
  return false;
}

function isValidDigitsString(s, digits) {
  if (!digitsPatternOk(s, digits)) return false;
  if (hasDuplicateDigits(s)) return false;
  if (s.charAt(0) === '0') return false; // 첫 자리 0 금지 (0은 둘째 자리부터)
  return true;
}

// 형식은 맞는데 첫 자리만 0인 경우 → 전용 안내 문구
function isLeadingZeroDigits(s, digits) {
  return digitsPatternOk(s, digits) && !hasDuplicateDigits(s) && s.charAt(0) === '0';
}

function normalizeNickname(v) {
  const s = String(v == null ? '' : v).trim();
  if (s.length < 1 || s.length > NICK_MAX) return '';
  if (/[\u0000-\u001F\u007F]/.test(s)) return ''; // 제어문자 금지
  return s;
}

function normalizeCode(v) {
  const s = String(v == null ? '' : v).trim();
  return /^[0-9]{4}$/.test(s) ? s : '';
}

function parseJson(text, fallback) {
  if (!text) return fallback;
  try {
    const v = JSON.parse(text);
    return v == null ? fallback : v;
  } catch (e) {
    return fallback;
  }
}

function otherSeat(seat) {
  return Number(seat) === 1 ? 2 : 1;
}

function tokenFrom(request) {
  if (!request || !request.headers) return '';
  const h = request.headers;
  let v = '';
  if (typeof h.get === 'function') v = h.get('X-Baseball-Token');
  else v = h['X-Baseball-Token'] || h['x-baseball-token'] || '';
  return String(v == null ? '' : v).trim();
}

function getSegments(context) {
  const p = context && context.params ? context.params.path : null;
  let seg = [];
  if (Array.isArray(p)) seg = p.slice();
  else if (typeof p === 'string' && p) seg = p.split('/');
  seg = seg.filter(function (x) { return Boolean(x); });
  if (!seg.length) {
    try {
      const pathname = new URL(context.request.url).pathname;
      const rest = pathname.replace(/^\/api\/baseball\/?/, '');
      if (rest && rest !== pathname) seg = rest.split('/').filter(Boolean);
    } catch (e) {}
  }
  const out = [];
  for (let i = 0; i < seg.length; i++) {
    try { out.push(decodeURIComponent(String(seg[i]))); }
    catch (e) { out.push(String(seg[i])); }
  }
  return out;
}

async function readBody(request) {
  try {
    const b = await request.json();
    return b && typeof b === 'object' ? b : {};
  } catch (e) {
    return {};
  }
}

async function loadRoom(db, code) {
  return await db.prepare('SELECT * FROM jgj_bb_rooms WHERE code = ?').bind(code).first();
}

async function loadPlayers(db, code) {
  const res = await db.prepare('SELECT * FROM jgj_bb_players WHERE code = ? ORDER BY seat').bind(code).all();
  return (res && res.results) || [];
}

async function loadPlayerByToken(db, code, token) {
  if (!token) return null;
  return await db.prepare('SELECT * FROM jgj_bb_players WHERE code = ? AND token = ?').bind(code, token).first();
}

async function countPlayers(db, code) {
  const row = await db.prepare('SELECT COUNT(*) AS n FROM jgj_bb_players WHERE code = ?').bind(code).first();
  return Number(row && row.n ? row.n : 0);
}

function buildState(room, players, meSeat) {
  const parsedGuesses = parseJson(room.guesses_json, []);
  const guessList = Array.isArray(parsedGuesses) ? parsedGuesses : [];
  const bySeat = {};
  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    bySeat[Number(p.seat)] = p;
  }
  const seats = [1, 2].map(function (seat) {
    const p = bySeat[seat];
    if (!p) {
      return { seat: seat, joined: false, ready: false, isMe: false, secret: null, guessCount: 0, nickname: null };
    }
    const isMe = seat === meSeat;
    const ready = Boolean(p.secret);
    let secret = null;
    if (p.secret != null && (isMe || room.status === 'finished')) secret = String(p.secret);
    let guessCount = 0;
    for (let i = 0; i < guessList.length; i++) {
      if (Number(guessList[i] && guessList[i].seat) === seat) guessCount++;
    }
    // nickname 은 공개 정보(비밀 숫자 아님)
    const nickname = p.nickname == null || p.nickname === '' ? null : String(p.nickname);
    return { seat: seat, joined: true, ready: ready, isMe: isMe, secret: secret, guessCount: guessCount, nickname: nickname };
  });

  let draw = null;
  if (room.first_mode === 'random') {
    if (room.picked_card != null && room.cards_json) {
      const cards = parseJson(room.cards_json, []);
      draw = {
        picked: true,
        cards: Array.isArray(cards) ? cards : [],
        pickedCard: Number(room.picked_card),
        pickedSeat: room.picked_seat == null ? null : Number(room.picked_seat)
      };
    } else {
      draw = { picked: false };
    }
  }

  const mePlayer = bySeat[meSeat];
  const mySecret = mePlayer && mePlayer.secret != null ? String(mePlayer.secret) : null;

  return {
    code: String(room.code),
    digits: Number(room.digits),
    status: room.status,
    firstMode: room.first_mode,
    firstSeat: room.first_seat == null ? null : Number(room.first_seat),
    turnSeat: room.turn_seat == null ? null : Number(room.turn_seat),
    winnerSeat: room.winner_seat == null ? null : Number(room.winner_seat),
    meSeat: meSeat,
    mySecret: mySecret,
    seats: seats,
    draw: draw,
    guesses: guessList,
    totalGuesses: guessList.length,
    updatedAt: Number(room.updated_at)
  };
}

async function getStateFor(db, code, meSeat) {
  const room = await loadRoom(db, code);
  const players = await loadPlayers(db, code);
  return buildState(room, players, meSeat);
}

function changedOne(res) {
  return Boolean(res && res.meta && res.meta.changes === 1);
}

async function handleCreate(request, env) {
  const db = getDb(env);
  if (!db) return fail(503, 'no_db', '서버 준비 중이에요.(D1 연결 필요)');
  await ensureSchema(db);

  const body = await readBody(request);
  const digits = body.digits === undefined ? 3 : Number(body.digits);
  if (digits !== 3 && digits !== 4) {
    return fail(400, 'bad_digits', '자릿수는 3자리 또는 4자리만 고를 수 있어요.');
  }

  // 만료된 방 정리
  const now = Date.now();
  try {
    await db.batch([
      db.prepare('DELETE FROM jgj_bb_players WHERE code IN (SELECT code FROM jgj_bb_rooms WHERE expires_at < ?)').bind(now),
      db.prepare('DELETE FROM jgj_bb_rooms WHERE expires_at < ?').bind(now)
    ]);
  } catch (e) {}

  for (let attempt = 0; attempt < 20; attempt++) {
    const code = String(CODE_MIN + randInt(CODE_SPAN));
    const exists = await db.prepare('SELECT code FROM jgj_bb_rooms WHERE code = ?').bind(code).first();
    if (exists) continue;

    const token = newToken();
    const t = Date.now();
    try {
      await db.batch([
        db.prepare("INSERT INTO jgj_bb_rooms (code, digits, status, first_mode, guesses_json, ver, created_at, updated_at, expires_at) VALUES (?, ?, 'waiting', 'random', '[]', 1, ?, ?, ?)")
          .bind(code, digits, t, t, t + ROOM_TTL_MS),
        db.prepare('INSERT INTO jgj_bb_players (code, seat, token, secret, joined_at, last_seen) VALUES (?, 1, ?, NULL, ?, ?)')
          .bind(code, token, t, t)
      ]);
    } catch (e) {
      continue; // 코드 충돌 등 → 다른 코드로 재시도
    }

    const state = await getStateFor(db, code, 1);
    return json({ ok: true, code: code, seat: 1, token: token, state: state }, 201);
  }

  return fail(500, 'create_failed', '방을 만들지 못했어요. 잠시 후 다시 시도해 주세요.');
}

async function handleJoin(request, env) {
  const db = getDb(env);
  if (!db) return fail(503, 'no_db', '서버 준비 중이에요.(D1 연결 필요)');
  await ensureSchema(db);

  const body = await readBody(request);
  const code = normalizeCode(body.code);
  if (!code) return fail(400, 'bad_code', '4자리 방 코드를 입력해 주세요.');

  const now = Date.now();
  const room = await loadRoom(db, code);
  if (!room) return fail(404, 'no_room', '없는 방이에요. 코드를 다시 확인해 주세요.');
  if (Number(room.expires_at) < now) return fail(410, 'expired', '방이 만료됐어요. 새 방을 만들어 주세요.');

  const joinedCount = await countPlayers(db, code);
  if (joinedCount >= 2) return fail(409, 'full', '이미 두 명이 입장했어요.');
  if (room.status !== 'waiting') return fail(409, 'full', '이미 두 명이 입장했어요.');

  const token = newToken();
  const upd = await db.prepare("UPDATE jgj_bb_rooms SET status = 'setup', ver = ver + 1, updated_at = ?, expires_at = ? WHERE code = ? AND ver = ? AND status = 'waiting'")
    .bind(now, now + ROOM_TTL_MS, code, room.ver).run();
  if (!changedOne(upd)) return fail(409, 'conflict', '다른 화면에서 먼저 처리됐어요.');

  try {
    await db.prepare('INSERT INTO jgj_bb_players (code, seat, token, secret, joined_at, last_seen) VALUES (?, 2, ?, NULL, ?, ?)')
      .bind(code, token, now, now).run();
  } catch (e) {
    // 좌석 2를 넣지 못하면 방 상태를 되돌리려고 시도
    try {
      await db.prepare("UPDATE jgj_bb_rooms SET status = 'waiting', ver = ver + 1 WHERE code = ? AND ver = ?")
        .bind(code, Number(room.ver) + 1).run();
    } catch (e2) {}
    return fail(500, 'join_failed', '입장하지 못했어요. 다시 시도해 주세요.');
  }

  const state = await getStateFor(db, code, 2);
  return json({ ok: true, code: code, seat: 2, token: token, state: state }, 200);
}

async function handleState(request, env) {
  const db = getDb(env);
  if (!db) return fail(503, 'no_db', '서버 준비 중이에요.(D1 연결 필요)');
  await ensureSchema(db);

  let code = '';
  try {
    const url = new URL(request.url);
    code = normalizeCode(url.searchParams.get('code'));
  } catch (e) {
    code = '';
  }
  if (!code) return fail(400, 'bad_code', '4자리 방 코드를 확인해 주세요.');

  const now = Date.now();
  const room = await loadRoom(db, code);
  if (!room) return fail(404, 'no_room', '없는 방이에요. 코드를 다시 확인해 주세요.');
  if (Number(room.expires_at) < now) return fail(410, 'expired', '방이 만료됐어요. 새 방을 만들어 주세요.');

  const me = await loadPlayerByToken(db, code, tokenFrom(request));
  if (!me) return fail(401, 'auth', '방 정보를 확인할 수 없어요. 다시 입장해 주세요.');

  const players = await loadPlayers(db, code);
  const state = buildState(room, players, Number(me.seat));
  return json({ ok: true, state: state }, 200);
}

async function actionSetRules(db, room, meSeat, body, now) {
  if (meSeat !== 1) return fail(403, 'host_only', '방장만 바꿀 수 있어요.');
  if (room.status !== 'setup') return fail(409, 'bad_state', '준비 단계에서만 바꿀 수 있어요.');

  let digits = Number(room.digits);
  if (body.digits !== undefined) {
    digits = Number(body.digits);
    if (digits !== 3 && digits !== 4) return fail(400, 'bad_digits', '자릿수는 3자리 또는 4자리만 고를 수 있어요.');
  }

  let firstMode = room.first_mode;
  if (body.firstMode !== undefined) {
    firstMode = String(body.firstMode);
    if (firstMode !== 'random' && firstMode !== 'p1' && firstMode !== 'p2') {
      return fail(400, 'bad_first_mode', '선공 방식이 올바르지 않아요.');
    }
  }

  const digitsChanged = digits !== Number(room.digits);
  const res = await db.prepare("UPDATE jgj_bb_rooms SET digits = ?, first_mode = ?, cards_json = NULL, picked_card = NULL, picked_seat = NULL, first_seat = NULL, turn_seat = NULL, winner_seat = NULL, ver = ver + 1, updated_at = ?, expires_at = ? WHERE code = ? AND ver = ?")
    .bind(digits, firstMode, now, now + ROOM_TTL_MS, room.code, room.ver).run();
  if (!changedOne(res)) return fail(409, 'conflict', '다른 화면에서 먼저 처리됐어요.');

  if (digitsChanged) {
    // 자릿수가 바뀌면 양쪽 비밀 숫자 초기화
    await db.prepare('UPDATE jgj_bb_players SET secret = NULL WHERE code = ?').bind(room.code).run();
  }

  const state = await getStateFor(db, room.code, meSeat);
  return json({ ok: true, state: state }, 200);
}

async function actionSetSecret(db, room, meSeat, body, now) {
  if (room.status !== 'setup') return fail(409, 'bad_state', '지금은 숫자를 정할 수 없어요.');
  const digits = Number(room.digits);

  let secret;
  if (body.random === true || body.random === 'true' || body.random === 1) {
    secret = randomSecret(digits);
  } else {
    secret = body.secret == null ? '' : String(body.secret).trim();
    if (isLeadingZeroDigits(secret, digits)) return fail(400, 'bad_secret', LEADING_ZERO_MSG);
    if (!isValidDigitsString(secret, digits)) {
      return fail(400, 'bad_secret', '중복 없는 ' + digits + '자리 숫자를 정해 주세요.');
    }
  }

  // 두 사람이 동시에 정해도 안전하도록: 방 ver 를 먼저 잡고(claim) → 내 secret 저장 → 둘 다 됐으면 전환.
  // ver 를 잡는 순간부터 다른 요청은 이 변경을 기다리므로, 게임이 이미 시작된 뒤에 내 secret 을 덮어쓰지 않는다.
  let saved = false;
  for (let attempt = 0; attempt < 6; attempt++) {
    const curRoom = await loadRoom(db, room.code);
    if (!curRoom) return fail(404, 'no_room', '없는 방이에요. 코드를 다시 확인해 주세요.');
    const t = Date.now();
    if (Number(curRoom.expires_at) < t) return fail(410, 'expired', '방이 만료됐어요. 새 방을 만들어 주세요.');

    if (curRoom.status !== 'setup') {
      // 이 요청이 이미 내 숫자를 저장했다면 다른 사람이 전환을 마친 것이므로 성공으로 최신 상태 반환
      if (saved) {
        const state = await getStateFor(db, room.code, meSeat);
        return json({ ok: true, state: state }, 200);
      }
      return fail(409, 'bad_state', '지금은 숫자를 정할 수 없어요.');
    }

    // 1) 방 ver 를 먼저 올려 이 변경을 직렬화 (setup 유지)
    const claim = await db.prepare('UPDATE jgj_bb_rooms SET ver = ver + 1, updated_at = ?, expires_at = ? WHERE code = ? AND ver = ?')
      .bind(t, t + ROOM_TTL_MS, room.code, curRoom.ver).run();
    if (!changedOne(claim)) continue;

    // 2) 내 좌석 비밀 숫자 저장 (setup 상태에서만 도달)
    await db.prepare('UPDATE jgj_bb_players SET secret = ? WHERE code = ? AND seat = ?')
      .bind(secret, room.code, meSeat).run();
    saved = true;

    // 3) 최신 방·플레이어로 전환 여부 결정
    const freshRoom = await loadRoom(db, room.code);
    if (!freshRoom) return fail(404, 'no_room', '없는 방이에요. 코드를 다시 확인해 주세요.');
    if (freshRoom.status !== 'setup') {
      const state = await getStateFor(db, room.code, meSeat);
      return json({ ok: true, state: state }, 200);
    }
    const players = await loadPlayers(db, room.code);
    let s1 = null, s2 = null;
    for (let i = 0; i < players.length; i++) {
      if (Number(players[i].seat) === 1) s1 = players[i];
      if (Number(players[i].seat) === 2) s2 = players[i];
    }
    const bothReady = Boolean(s1 && s1.secret && s2 && s2.secret);
    if (!bothReady) {
      // 한 명만 정했음 → setup 유지 (claim 에서 이미 ver·시각 갱신)
      const state = await getStateFor(db, room.code, meSeat);
      return json({ ok: true, state: state }, 200);
    }

    const t2 = Date.now();
    let res;
    if (freshRoom.first_mode === 'p1' || freshRoom.first_mode === 'p2') {
      const firstSeat = freshRoom.first_mode === 'p2' ? 2 : 1;
      res = await db.prepare("UPDATE jgj_bb_rooms SET status = 'playing', first_seat = ?, turn_seat = ?, winner_seat = NULL, cards_json = NULL, picked_card = NULL, picked_seat = NULL, ver = ver + 1, updated_at = ?, expires_at = ? WHERE code = ? AND ver = ?")
        .bind(firstSeat, firstSeat, t2, t2 + ROOM_TTL_MS, room.code, freshRoom.ver).run();
    } else {
      const roles = shuffledRoles();
      res = await db.prepare("UPDATE jgj_bb_rooms SET status = 'draw', first_seat = NULL, turn_seat = NULL, winner_seat = NULL, cards_json = ?, picked_card = NULL, picked_seat = NULL, ver = ver + 1, updated_at = ?, expires_at = ? WHERE code = ? AND ver = ?")
        .bind(JSON.stringify(roles), t2, t2 + ROOM_TTL_MS, room.code, freshRoom.ver).run();
    }

    if (changedOne(res)) {
      const state = await getStateFor(db, room.code, meSeat);
      return json({ ok: true, state: state }, 200);
    }
    // 그 사이 누가 바꿈 → 다시 읽어서 재시도 (이미 saved=true 이므로 전환만 확인)
  }

  return fail(409, 'conflict', '다른 화면에서 먼저 처리됐어요.');
}

async function actionDrawCard(db, room, meSeat, body, now) {
  if (room.status !== 'draw') {
    if (room.status === 'playing' && room.first_mode === 'random') {
      return fail(409, 'bad_state', '이미 카드를 뽑았어요.');
    }
    return fail(409, 'bad_state', '지금은 카드를 뽑을 수 없어요.');
  }

  const card = Number(body.card);
  if (!(card === 0 || card === 1)) return fail(400, 'bad_card', '뽑을 카드를 다시 골라 주세요.');

  const cards = parseJson(room.cards_json, []);
  if (!Array.isArray(cards) || cards.length !== 2) {
    return fail(409, 'bad_state', '카드 정보를 찾을 수 없어요. 다시 시도해 주세요.');
  }

  const role = cards[card];
  const firstSeat = role === '선공' ? meSeat : otherSeat(meSeat);
  const res = await db.prepare("UPDATE jgj_bb_rooms SET status = 'playing', first_seat = ?, turn_seat = ?, picked_card = ?, picked_seat = ?, winner_seat = NULL, ver = ver + 1, updated_at = ?, expires_at = ? WHERE code = ? AND ver = ?")
    .bind(firstSeat, firstSeat, card, meSeat, now, now + ROOM_TTL_MS, room.code, room.ver).run();
  if (!changedOne(res)) return fail(409, 'conflict', '다른 화면에서 먼저 처리됐어요.');

  const state = await getStateFor(db, room.code, meSeat);
  return json({ ok: true, state: state }, 200);
}

async function actionGuess(db, room, meSeat, body, now) {
  if (room.status !== 'playing') return fail(409, 'bad_state', '지금은 투구할 수 없어요.');
  if (Number(room.turn_seat) !== meSeat) return fail(409, 'not_turn', '내 차례가 아니에요.');

  const digits = Number(room.digits);
  const guess = body.guess == null ? '' : String(body.guess).trim();
  if (isLeadingZeroDigits(guess, digits)) return fail(400, 'bad_guess', LEADING_ZERO_MSG);
  if (!isValidDigitsString(guess, digits)) {
    return fail(400, 'bad_guess', '중복 없는 ' + digits + '자리 숫자를 투구해 주세요.');
  }

  const players = await loadPlayers(db, room.code);
  const oppSeat = otherSeat(meSeat);
  let opp = null;
  for (let i = 0; i < players.length; i++) {
    if (Number(players[i].seat) === oppSeat) opp = players[i];
  }
  const secret = opp && opp.secret != null ? String(opp.secret) : '';
  if (!secret) return fail(409, 'bad_state', '상대 숫자를 확인할 수 없어요. 다시 시도해 주세요.');

  let strikes = 0;
  let balls = 0;
  for (let i = 0; i < digits; i++) {
    if (guess.charAt(i) === secret.charAt(i)) strikes++;
    else if (secret.indexOf(guess.charAt(i)) !== -1) balls++;
  }
  const out = strikes === 0 && balls === 0;
  const homeRun = strikes === digits;

  const parsed = parseJson(room.guesses_json, []);
  const list = Array.isArray(parsed) ? parsed : [];
  list.push({ seat: meSeat, guess: guess, s: strikes, b: balls, out: out });

  const nextStatus = homeRun ? 'finished' : 'playing';
  const nextWinner = homeRun ? meSeat : null;
  const nextTurn = homeRun ? null : oppSeat;

  const res = await db.prepare('UPDATE jgj_bb_rooms SET guesses_json = ?, status = ?, winner_seat = ?, turn_seat = ?, ver = ver + 1, updated_at = ?, expires_at = ? WHERE code = ? AND ver = ?')
    .bind(JSON.stringify(list), nextStatus, nextWinner, nextTurn, now, now + ROOM_TTL_MS, room.code, room.ver).run();
  if (!changedOne(res)) return fail(409, 'conflict', '다른 화면에서 먼저 처리됐어요.');

  const state = await getStateFor(db, room.code, meSeat);
  return json({ ok: true, state: state }, 200);
}

// 애칭 변경: 게임 상태와 무관해 어느 단계에서도 허용, 방 ver 는 올리지 않는다.
async function actionSetName(db, room, meSeat, body, token) {
  const nickname = normalizeNickname(body.nickname);
  if (!nickname) return fail(400, 'bad_nickname', NICK_ERR);

  await db.prepare('UPDATE jgj_bb_players SET nickname = ? WHERE code = ? AND token = ?')
    .bind(nickname, room.code, token).run();

  const state = await getStateFor(db, room.code, meSeat);
  return json({ ok: true, state: state }, 200);
}

async function actionRematch(db, room, meSeat, now) {
  if (room.status !== 'finished') return fail(409, 'bad_state', '한 판이 끝난 뒤에만 새로 시작할 수 있어요.');

  const res = await db.prepare("UPDATE jgj_bb_rooms SET status = 'setup', guesses_json = '[]', cards_json = NULL, picked_card = NULL, picked_seat = NULL, first_seat = NULL, turn_seat = NULL, winner_seat = NULL, ver = ver + 1, updated_at = ?, expires_at = ? WHERE code = ? AND ver = ?")
    .bind(now, now + ROOM_TTL_MS, room.code, room.ver).run();
  if (!changedOne(res)) return fail(409, 'conflict', '다른 화면에서 먼저 처리됐어요.');

  await db.prepare('UPDATE jgj_bb_players SET secret = NULL WHERE code = ?').bind(room.code).run();

  const state = await getStateFor(db, room.code, meSeat);
  return json({ ok: true, state: state }, 200);
}

async function handleAction(request, env) {
  const db = getDb(env);
  if (!db) return fail(503, 'no_db', '서버 준비 중이에요.(D1 연결 필요)');
  await ensureSchema(db);

  const body = await readBody(request);
  const code = normalizeCode(body.code);
  if (!code) return fail(400, 'bad_code', '4자리 방 코드를 확인해 주세요.');
  const op = String(body.op || body.action || '');

  const now = Date.now();
  const room = await loadRoom(db, code);
  if (!room) return fail(404, 'no_room', '없는 방이에요. 코드를 다시 확인해 주세요.');
  if (Number(room.expires_at) < now) return fail(410, 'expired', '방이 만료됐어요. 새 방을 만들어 주세요.');

  const token = tokenFrom(request);
  const me = await loadPlayerByToken(db, code, token);
  if (!me) return fail(401, 'auth', '방 정보를 확인할 수 없어요. 다시 입장해 주세요.');
  const meSeat = Number(me.seat);

  switch (op) {
    case 'set_rules':
      return await actionSetRules(db, room, meSeat, body, now);
    case 'set_secret':
      return await actionSetSecret(db, room, meSeat, body, now);
    case 'set_name':
      return await actionSetName(db, room, meSeat, body, token);
    case 'draw_card':
      return await actionDrawCard(db, room, meSeat, body, now);
    case 'guess':
      return await actionGuess(db, room, meSeat, body, now);
    case 'rematch':
      return await actionRematch(db, room, meSeat, now);
    default:
      return fail(400, 'bad_op', '알 수 없는 요청이에요.');
  }
}

async function dispatch(context, method) {
  const seg = getSegments(context);
  if (seg.length !== 1) return fail(404, 'not_found', '요청한 주소를 찾을 수 없어요.');
  const route = seg[0];

  if (method === 'GET') {
    if (route === 'state') return await handleState(context.request, context.env);
    if (route === 'create' || route === 'join' || route === 'action') {
      return fail(405, 'method_not_allowed', '이 요청은 POST로 보내 주세요.', { Allow: 'POST, OPTIONS' });
    }
    return fail(404, 'not_found', '요청한 주소를 찾을 수 없어요.');
  }

  if (method === 'POST') {
    if (route === 'create') return await handleCreate(context.request, context.env);
    if (route === 'join') return await handleJoin(context.request, context.env);
    if (route === 'action') return await handleAction(context.request, context.env);
    if (route === 'state') {
      return fail(405, 'method_not_allowed', '이 요청은 GET으로 보내 주세요.', { Allow: 'GET, OPTIONS' });
    }
    return fail(404, 'not_found', '요청한 주소를 찾을 수 없어요.');
  }

  return fail(405, 'method_not_allowed', '허용되지 않은 방식이에요.', { Allow: 'GET, POST, OPTIONS' });
}

async function guarded(fn) {
  try {
    return await fn();
  } catch (e) {
    try { console.error('[baseball]', e && e.stack ? e.stack : e); } catch (e2) {}
    return fail(500, 'server_error', '서버에 문제가 생겼어요. 잠시 후 다시 시도해 주세요.');
  }
}

export async function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: responseHeaders({ Allow: 'GET, POST, OPTIONS' })
  });
}

export async function onRequestGet(context) {
  return await guarded(function () { return dispatch(context, 'GET'); });
}

export async function onRequestPost(context) {
  return await guarded(function () { return dispatch(context, 'POST'); });
}

export async function onRequestPut(context) {
  return await guarded(function () { return dispatch(context, 'PUT'); });
}

export async function onRequestPatch(context) {
  return await guarded(function () { return dispatch(context, 'PATCH'); });
}

export async function onRequestDelete(context) {
  return await guarded(function () { return dispatch(context, 'DELETE'); });
}

export async function onRequest(context) {
  const method = String(context && context.request && context.request.method ? context.request.method : 'GET').toUpperCase();
  if (method === 'OPTIONS') return await onRequestOptions(context);
  return await guarded(function () { return dispatch(context, method); });
}
