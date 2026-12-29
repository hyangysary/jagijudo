// functions/api/baseball/[[path]].js — jagijudo.com/baseball 2인 실시간 숫자야구 API (Cloudflare Pages Functions + D1)
// · 방 코드 4자리(1000~9999) 하나가 한 판. 로그인·개인정보 없음.
// · 라우트: POST /api/baseball/create · POST /api/baseball/join · GET /api/baseball/state · POST /api/baseball/action · GET /api/baseball/stats
// · 통계: 끝난 판마다 jgj_bb_games 에 익명 요약 1행(개인정보·토큰·애칭·방 코드 없음). GET /api/baseball/stats 공개 조회.
// · action op: set_rules · set_secret · set_name · draw_card · guess · rematch (body.action도 op 별칭으로 허용)
// · 상태: waiting(1명) → setup(2명) → [draw] → playing → finished → (rematch) setup
// · 모든 변경은 ver 낙관적 동시성(UPDATE ... WHERE code=? AND ver=?)으로 처리.
//   단 set_name(애칭)은 게임 상태와 무관하므로 ver 를 올리지 않고 어느 상태에서도 허용.
// · 상대의 비밀 숫자는 finished 전까지 응답에 절대 포함하지 않는다.
// · 애칭(nickname)은 공개 정보(1~12자, 제어문자 금지). 비밀 숫자·추리는 첫 자리에 0을 쓸 수 없다.
// · 시계(시간 규칙 3단계, 방마다 jgj_bb_rooms.time_mode): 고수(pro)=한 사람당 10분·남은 3분 이하부터 턴당 10초,
//   중수(mid, 기본)=15분·남은 5분 이하부터 턴당 15초, 하수(beg)=30분·남은 10분 이하부터 턴당 20초.
//   자기 차례(turn_seat)일 때만 흐르고, 초읽기 구간에서 턴 제한을 넘기면 투구 없이 턴 넘김. 시간이 0이 된 사람은
//   차례가 되면 자동으로 상대에게 넘어가고, 둘 다 0이면 time_up + 점수 판정(S×3+B, 동점 시
//   S합계 → 높은 자리 스트라이크 → 높은 자리 볼 → 무승부). time_mode 가 NULL/미지정인 기존 방은 중수(mid).
// · 후공 말공격 보장: 선공(first_seat)이 홈런을 기록해도 후공의 남은 시간이 있으면 게임을 끝내지 않고
//   차례를 후공에게 넘긴다(진행 중이면 buildState 가 lastChance=true 로 내려 준다 — 별도 컬럼 없이
//   guesses_json + first_seat 만으로 파생). 후공의 마지막 반격 투구로 승부가 끝난다: 둘 다 홈런이면
//   computeVerdict(자릿수 판정 원칙)로 승자를 가리고(finish_reason='home_run' + verdict_json, 완전 동점이면
//   winner_seat=null), 후공이 못 맞히면 선공 승리. 선공 홈런 전 후공 홈런은 끝내기 승리.
//   선공 홈런 뒤 후공이 초읽기 턴 제한 초과·시간 0 으로 투구 없이 넘어가면 반격 기회를 놓친 것 → 선공 승리.
// · Pages Functions 에는 타이머가 없으므로 lazy 정산: state 조회·모든 action 앞에서 settleClock 이
//   turn_started_at 부터 지난 시간을 정산한다. 턴이 바뀌거나 끝날 때만 UPDATE + ver 증가.

const ROOM_TTL_MS = 2 * 60 * 60 * 1000; // 마지막 성공 변경/생성 후 2시간. state 조회는 연장하지 않음.
const CODE_MIN = 1000;
const CODE_SPAN = 9000; // 1000~9999
const NICK_MAX = 12;
const NICK_ERR = '애칭은 1~12자로 입력해 주세요.';
const LEADING_ZERO_MSG = '첫 자리에는 0이 올 수 없어요. 0은 둘째 자리부터 쓸 수 있어요.';
// 시간 규칙 3단계(고수·중수·하수). 방마다 jgj_bb_rooms.time_mode 로 기억하며, NULL/미지정(기존 방)은 중수(mid).
const TIME_MODES = {
  pro: { key: 'pro', label: '고수', clockMs: 10 * 60 * 1000, countdownMs: 3 * 60 * 1000, turnMs: 10 * 1000 },
  mid: { key: 'mid', label: '중수', clockMs: 15 * 60 * 1000, countdownMs: 5 * 60 * 1000, turnMs: 15 * 1000 },
  beg: { key: 'beg', label: '하수', clockMs: 30 * 60 * 1000, countdownMs: 10 * 60 * 1000, turnMs: 20 * 1000 }
};
const DEFAULT_TIME_MODE = 'mid';

function normalizeTimeMode(v) {
  const s = String(v == null ? '' : v).trim();
  return TIME_MODES[s] ? s : '';
}

// 방의 시간 규칙(모르는 값·NULL 이면 중수). settleClock·simulateClock·actionGuess·buildState 등이 공통으로 쓴다.
function getTimeMode(room) {
  const key = room && room.time_mode != null ? normalizeTimeMode(room.time_mode) : '';
  return TIME_MODES[key || DEFAULT_TIME_MODE];
}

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
        first_mode TEXT DEFAULT 'p1',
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
        expires_at INTEGER,
        seat1_ms INTEGER,
        seat2_ms INTEGER,
        turn_started_at INTEGER,
        seat1_timeouts INTEGER DEFAULT 0,
        seat2_timeouts INTEGER DEFAULT 0,
        finish_reason TEXT,
        verdict_json TEXT,
        time_mode TEXT DEFAULT 'mid'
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
      db.prepare('CREATE INDEX IF NOT EXISTS idx_jgj_bb_rooms_expires ON jgj_bb_rooms(expires_at)'),
      // 익명 게임 요약 통계(끝난 판 1행). 토큰·애칭·방 코드·IP 등 개인 식별 정보는 저장하지 않는다.
      db.prepare(`CREATE TABLE IF NOT EXISTS jgj_bb_games (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        finished_at INTEGER NOT NULL,
        digits INTEGER NOT NULL,
        finish_reason TEXT NOT NULL,
        winner_seat INTEGER,
        guess_count INTEGER NOT NULL,
        seat1_guesses INTEGER,
        seat2_guesses INTEGER,
        duration_ms INTEGER,
        first_seat INTEGER,
        seat1_ms_left INTEGER,
        seat2_ms_left INTEGER,
        verdict_json TEXT
      )`),
      db.prepare('CREATE INDEX IF NOT EXISTS idx_jgj_bb_games_finished ON jgj_bb_games(finished_at)')
    ]);
    // 기존 D1(닉네임 컬럼이 없던 jgj_bb_players) 마이그레이션.
    // 이미 컬럼이 있으면 'duplicate column name' 예외 → 무시한다. (CREATE TABLE IF NOT EXISTS 는 기존 테이블을 바꾸지 않음)
    try {
      await db.prepare('ALTER TABLE jgj_bb_players ADD COLUMN nickname TEXT').run();
    } catch (e2) {}
    // 기존 jgj_bb_rooms(시계·판정 컬럼이 없던 테이블) 마이그레이션. 이미 있으면 duplicate 예외 → 무시.
    const roomCols = [
      'ALTER TABLE jgj_bb_rooms ADD COLUMN seat1_ms INTEGER',
      'ALTER TABLE jgj_bb_rooms ADD COLUMN seat2_ms INTEGER',
      'ALTER TABLE jgj_bb_rooms ADD COLUMN turn_started_at INTEGER',
      'ALTER TABLE jgj_bb_rooms ADD COLUMN seat1_timeouts INTEGER',
      'ALTER TABLE jgj_bb_rooms ADD COLUMN seat2_timeouts INTEGER',
      'ALTER TABLE jgj_bb_rooms ADD COLUMN finish_reason TEXT',
      'ALTER TABLE jgj_bb_rooms ADD COLUMN verdict_json TEXT',
      'ALTER TABLE jgj_bb_rooms ADD COLUMN started_at INTEGER',
      'ALTER TABLE jgj_bb_rooms ADD COLUMN time_mode TEXT DEFAULT \'mid\''
    ];
    for (let i = 0; i < roomCols.length; i++) {
      try { await db.prepare(roomCols[i]).run(); } catch (e3) {}
    }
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

function posLabels(digits) {
  return Number(digits) === 4
    ? ['천의 자리', '백의 자리', '십의 자리', '일의 자리']
    : ['백의 자리', '십의 자리', '일의 자리'];
}

// 시간 종료(time_up) 및 둘 다 홈런 후 자릿수 판정(home_run_verdict)에 공통으로 쓰는 판정 원칙:
// 점수 = Σ(S×3) + Σ(B×1).
// 동점이면 ① S 총합 ② 높은 자리부터 그 자리에 스트라이크가 있었던 쪽 ③ 높은 자리부터 볼이 났던 쪽 ④ 무승부.
// type 을 주지 않으면 기존처럼 'time_up'.
function computeVerdict(digits, guesses, secretBySeat, type) {
  const seats = {
    1: { score: 0, totalS: 0, totalB: 0, pitches: 0, strikePos: [], ballPos: [] },
    2: { score: 0, totalS: 0, totalB: 0, pitches: 0, strikePos: [], ballPos: [] }
  };
  for (let s = 1; s <= 2; s++) {
    for (let i = 0; i < digits; i++) {
      seats[s].strikePos.push(false);
      seats[s].ballPos.push(false);
    }
  }
  for (let g = 0; g < guesses.length; g++) {
    const item = guesses[g] || {};
    const seat = Number(item.seat);
    if (seat !== 1 && seat !== 2) continue;
    const st = seats[seat];
    const sN = Number(item.s) || 0;
    const bN = Number(item.b) || 0;
    st.totalS += sN;
    st.totalB += bN;
    st.score += sN * 3 + bN;
    st.pitches++;
    const guess = String(item.guess == null ? '' : item.guess);
    const sec = String(secretBySeat[otherSeat(seat)] == null ? '' : secretBySeat[otherSeat(seat)]);
    if (sec.length === digits && guess.length === digits) {
      for (let i = 0; i < digits; i++) {
        const ch = guess.charAt(i);
        if (ch === sec.charAt(i)) st.strikePos[i] = true;
        else if (sec.indexOf(ch) !== -1) st.ballPos[i] = true;
      }
    }
  }
  const a = seats[1];
  const b = seats[2];
  const labels = posLabels(digits);
  let winnerSeat = null;
  let tiebreak = 'draw';
  let decidedPos = null;
  let tiebreakLabel = '무승부 (모두 같음)';
  if (a.score !== b.score) {
    winnerSeat = a.score > b.score ? 1 : 2;
    tiebreak = 'score';
    tiebreakLabel = '점수 우세';
  } else if (a.totalS !== b.totalS) {
    winnerSeat = a.totalS > b.totalS ? 1 : 2;
    tiebreak = 'totalS';
    tiebreakLabel = 'S 합계 우세';
  } else {
    for (let i = 0; i < digits; i++) {
      if (a.strikePos[i] !== b.strikePos[i]) {
        winnerSeat = a.strikePos[i] ? 1 : 2;
        tiebreak = 'position';
        decidedPos = i;
        tiebreakLabel = labels[i] + ' 스트라이크 우세';
        break;
      }
    }
    if (winnerSeat == null) {
      for (let i = 0; i < digits; i++) {
        if (a.ballPos[i] !== b.ballPos[i]) {
          winnerSeat = a.ballPos[i] ? 1 : 2;
          tiebreak = 'ball';
          decidedPos = i;
          tiebreakLabel = labels[i] + ' 볼 우세';
          break;
        }
      }
    }
  }
  return {
    type: type || 'time_up',
    digits: digits,
    winnerSeat: winnerSeat,
    draw: winnerSeat == null,
    tiebreak: tiebreak,
    tiebreakLabel: tiebreakLabel,
    decidedPos: decidedPos,
    seats: { '1': seats[1], '2': seats[2] }
  };
}

// 선공(firstSeat)이 이미 홈런(자리와 숫자를 모두 맞힘)을 기록했는지 — 진행 중인 방의 guesses_json 으로 파생.
// 값이 있으면(선공 좌석 반환) 후공의 마지막 반격 차례(lastChance)가 진행 중이다.
function firstHomerunSeat(firstSeat, digits, guesses) {
  const first = Number(firstSeat) === 2 ? 2 : 1;
  const d = Number(digits);
  if (!Array.isArray(guesses)) return null;
  for (let i = guesses.length - 1; i >= 0; i--) {
    const g = guesses[i] || {};
    if (Number(g.seat) === first && (Number(g.s) || 0) === d) return first;
  }
  return null;
}

// 시계 정산(순수 계산). playing 일 때만 의미가 있고, 바뀐 게 없으면 null.
// 불변식: turn_started_at = 현재 차례가 시작된 시각, 현재 차례 seat 의 seat*_ms = 그 턴 시작 시점의 남은 ms.
// (턴 도중 경과분은 저장하지 않고 읽을 때 seat*_ms - (now - turn_started_at) 로 계산 → 폴링마다 쓰기 없음)
// 초읽기 구간(turn 시작 시 남은 ms <= 그 방의 countdownMs)이면 이번 턴 제한은 그 방의 turnMs(고수 10초·중수 15초·하수 20초).
// 선공 홈런 뒤 후공의 마지막 반격 차례(lastChance)에서는 후공이 시간 0/초읽기 10초 초과로 투구 없이
// 넘어가면 반격 기회를 놓친 것이므로 곧바로 finished (settleClock 이 선공 승리 home_run 으로 정산).
function simulateClock(room, now) {
  if (!room || room.status !== 'playing') return null;
  let s1 = room.seat1_ms == null ? null : Number(room.seat1_ms);
  let s2 = room.seat2_ms == null ? null : Number(room.seat2_ms);
  let tsa = room.turn_started_at == null ? null : Number(room.turn_started_at);
  let turn = room.turn_seat == null ? null : Number(room.turn_seat);
  const timeouts = {
    1: room.seat1_timeouts == null ? 0 : Number(room.seat1_timeouts),
    2: room.seat2_timeouts == null ? 0 : Number(room.seat2_timeouts)
  };
  let changed = false;
  let finished = false;
  const cfg = getTimeMode(room);
  const firstSeat = Number(room.first_seat) === 2 ? 2 : 1;
  const parsedGuesses = parseJson(room.guesses_json, []);
  const lastChanceSeat = firstHomerunSeat(room.first_seat, room.digits, Array.isArray(parsedGuesses) ? parsedGuesses : []);
  if (s1 == null || s2 == null || tsa == null) {
    // 구버전 방: 다음 정산 시점에 그 방의 시간 규칙(기본 중수 15:00)으로 초기화하고 그 시점부터 잰다.
    s1 = cfg.clockMs;
    s2 = cfg.clockMs;
    tsa = now;
    changed = true;
  }
  if (turn !== 1 && turn !== 2) turn = firstSeat;
  let t = tsa;
  for (let iter = 0; iter < 128; iter++) {
    const rTurn = turn === 1 ? s1 : s2;
    const rOther = turn === 1 ? s2 : s1;
    if (lastChanceSeat != null && turn === otherSeat(lastChanceSeat)) {
      // 후공의 마지막 반격 차례: 시간이 0이면 반격 기회 상실 → 선공 승리로 종료.
      if (rTurn <= 0) { finished = true; changed = true; break; }
      const cdTurn = rTurn <= cfg.countdownMs;
      const cdAllowed = cdTurn ? Math.min(cfg.turnMs, rTurn) : rTurn;
      if (now - t >= cdAllowed) {
        // 초읽기 턴 제한 초과(또는 남은 시간 소진) → 투구 없이 반격 기회 상실 → 선공 승리로 종료.
        if (turn === 1) s1 = rTurn - cdAllowed; else s2 = rTurn - cdAllowed;
        if (cdTurn && rTurn > cfg.turnMs) timeouts[turn] = timeouts[turn] + 1;
        t = t + cdAllowed;
        finished = true;
        changed = true;
        break;
      }
      // 아직 반격 차례 도중 → 저장할 변경 없음
      break;
    }
    if (rTurn <= 0 && rOther <= 0) { finished = true; changed = true; break; }
    if (rTurn <= 0) {
      // 시간을 다 쓴 사람의 차례 → 투구 없이 자동으로 상대에게 넘어감 (시간 소비 없음)
      turn = otherSeat(turn);
      changed = true;
      continue;
    }
    const inCd = rTurn <= cfg.countdownMs;
    const allowed = inCd ? Math.min(cfg.turnMs, rTurn) : rTurn;
    const elapsed = now - t;
    if (elapsed >= allowed) {
      // 이 턴은 t + allowed 시점에 끝난다 (초읽기 턴 제한 초과 또는 시간 소진)
      if (turn === 1) s1 = rTurn - allowed; else s2 = rTurn - allowed;
      if (inCd && rTurn > cfg.turnMs) timeouts[turn] = timeouts[turn] + 1;
      t = t + allowed;
      turn = otherSeat(turn);
      changed = true;
      continue;
    }
    // 아직 이 턴 도중 → 저장할 변경 없음
    break;
  }
  if (!changed) return null;
  return { changed: true, finished: finished, s1: s1, s2: s2, tsa: t, turn: turn, t1: timeouts[1], t2: timeouts[2], lastChanceSeat: lastChanceSeat };
}

// lazy 정산: 시계가 바뀌었을 때만 조건부 UPDATE(ver+1). 다른 요청이 먼저 바꾸면 최신 행으로 재시도.
async function settleClock(db, room, now) {
  if (!room || room.status !== 'playing') return room;
  let cur = room;
  for (let attempt = 0; attempt < 5; attempt++) {
    if (!cur || cur.status !== 'playing') return cur;
    const sim = simulateClock(cur, now);
    if (!sim) return cur;
    let status = 'playing';
    let turnSeat = sim.turn == null ? null : Number(sim.turn);
    let winnerSeat = cur.winner_seat == null ? null : Number(cur.winner_seat);
    let finishReason = null;
    let verdictJson = null;
    let finishGuesses = null;
    if (sim.finished) {
      const players = await loadPlayers(db, cur.code);
      const secretBySeat = {};
      for (let i = 0; i < players.length; i++) {
        const p = players[i];
        if (p.secret != null) secretBySeat[Number(p.seat)] = String(p.secret);
      }
      const parsedGuesses = parseJson(cur.guesses_json, []);
      const guessList = Array.isArray(parsedGuesses) ? parsedGuesses : [];
      if (sim.lastChanceSeat != null) {
        // 선공 홈런 뒤 후공의 마지막 반격 차례에 시간 0/초읽기 10초 초과 → 반격 기회 상실 → 선공 승리.
        // (홈런이 이미 나와 있어 점수 판정은 하지 않는다 — finish_reason 'home_run' + verdict 없음)
        status = 'finished';
        finishReason = 'home_run';
        verdictJson = null;
        winnerSeat = sim.lastChanceSeat;
      } else {
        const verdict = computeVerdict(Number(cur.digits), guessList, secretBySeat);
        status = 'finished';
        finishReason = 'time_up';
        verdictJson = JSON.stringify(verdict);
        winnerSeat = verdict.winnerSeat;
      }
      turnSeat = null;
      finishGuesses = guessList;
    }
    const res = await db.prepare("UPDATE jgj_bb_rooms SET seat1_ms = ?, seat2_ms = ?, turn_started_at = ?, seat1_timeouts = ?, seat2_timeouts = ?, turn_seat = ?, status = ?, winner_seat = ?, finish_reason = ?, verdict_json = ?, ver = ver + 1, updated_at = ? WHERE code = ? AND ver = ?")
      .bind(sim.s1, sim.s2, sim.tsa, sim.t1, sim.t2, turnSeat, status, winnerSeat, finishReason, verdictJson, now, cur.code, cur.ver).run();
    if (changedOne(res)) {
      if (sim.finished) {
        // 이 UPDATE 가 성공한 한 번만 통계 1행 기록(중복 없음). 실패해도 응답은 그대로.
        // (시간 종료 'time_up' · 홈런 'home_run' · 둘 다 홈런 판정 'home_run' 모두 여기를 거친다)
        await safeRecordFinishedGame(db, cur, {
          finishReason: finishReason,
          winnerSeat: winnerSeat,
          guesses: finishGuesses,
          now: now,
          seat1MsLeft: sim.s1,
          seat2MsLeft: sim.s2,
          verdictJson: verdictJson
        });
      }
      return Object.assign({}, cur, {
        seat1_ms: sim.s1,
        seat2_ms: sim.s2,
        turn_started_at: sim.tsa,
        seat1_timeouts: sim.t1,
        seat2_timeouts: sim.t2,
        turn_seat: turnSeat,
        status: status,
        winner_seat: winnerSeat,
        finish_reason: finishReason,
        verdict_json: verdictJson,
        ver: Number(cur.ver) + 1,
        updated_at: now
      });
    }
    cur = await loadRoom(db, cur.code);
  }
  return cur || room;
}

// 끝난 판 1건을 jgj_bb_games 에 익명 요약으로 기록한다. 개인정보(토큰·애칭·방 코드·IP)는 저장하지 않는다.
// duration_ms = 경기 시작(started_at, playing 진입 시각) → 종료. started_at 이 없는 구버전 방은 NULL.
async function recordFinishedGame(db, room, info) {
  const guesses = Array.isArray(info.guesses) ? info.guesses : [];
  let seat1 = 0;
  let seat2 = 0;
  for (let i = 0; i < guesses.length; i++) {
    const seat = Number(guesses[i] && guesses[i].seat);
    if (seat === 1) seat1++;
    else if (seat === 2) seat2++;
  }
  const startedAt = room && room.started_at != null ? Number(room.started_at) : null;
  const durationMs = startedAt == null ? null : Math.max(0, Number(info.now) - startedAt);
  await db.prepare('INSERT INTO jgj_bb_games (finished_at, digits, finish_reason, winner_seat, guess_count, seat1_guesses, seat2_guesses, duration_ms, first_seat, seat1_ms_left, seat2_ms_left, verdict_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(
      Number(info.now),
      Number(room.digits),
      String(info.finishReason),
      info.winnerSeat == null ? null : Number(info.winnerSeat),
      guesses.length,
      seat1,
      seat2,
      durationMs,
      room.first_seat == null ? null : Number(room.first_seat),
      info.seat1MsLeft == null ? null : Number(info.seat1MsLeft),
      info.seat2MsLeft == null ? null : Number(info.seat2MsLeft),
      info.verdictJson == null ? null : String(info.verdictJson)
    ).run();
}

// 통계는 부가 기능 — 기록 실패가 게임 응답·상태 전환에 영향을 주지 않도록 감싼다.
async function safeRecordFinishedGame(db, room, info) {
  try {
    await recordFinishedGame(db, room, info);
  } catch (e) {
    try { console.error('[baseball] stats record failed', e && e.message ? e.message : e); } catch (e2) {}
  }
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

function buildState(room, players, meSeat, now) {
  const nowMs = now == null ? Date.now() : Number(now);
  const parsedGuesses = parseJson(room.guesses_json, []);
  const guessList = Array.isArray(parsedGuesses) ? parsedGuesses : [];
  const bySeat = {};
  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    bySeat[Number(p.seat)] = p;
  }
  // 후공 말공격 보장(파생값): 선공이 이미 홈런을 기록해 후공의 마지막 반격 차례가 진행 중이면 true.
  // 별도 D1 컬럼 없이 guesses_json + first_seat 만으로 계산한다.
  const firstSeatNum = room.first_seat == null ? null : Number(room.first_seat);
  const lastChance = room.status === 'playing' && firstSeatNum != null && firstHomerunSeat(firstSeatNum, room.digits, guessList) != null;
  const cfg = getTimeMode(room);
  // 남은 시간(ms): 현재 차례 seat 은 턴 시작 시점 값에서 경과분을 빼서 라이브로 보여 준다.
  const turnSeatNum = room.turn_seat == null ? null : Number(room.turn_seat);
  const tsaNum = room.turn_started_at == null ? null : Number(room.turn_started_at);
  let live1 = room.seat1_ms == null ? null : Number(room.seat1_ms);
  let live2 = room.seat2_ms == null ? null : Number(room.seat2_ms);
  let turnStartRem = null;
  let turnElapsed = 0;
  if (room.status === 'playing' && live1 != null && live2 != null && tsaNum != null) {
    turnElapsed = Math.max(0, nowMs - tsaNum);
    turnStartRem = turnSeatNum === 1 ? live1 : (turnSeatNum === 2 ? live2 : null);
    if (turnSeatNum === 1) live1 = Math.max(0, live1 - turnElapsed);
    else if (turnSeatNum === 2) live2 = Math.max(0, live2 - turnElapsed);
  }
  const to1 = room.seat1_timeouts == null ? 0 : Number(room.seat1_timeouts);
  const to2 = room.seat2_timeouts == null ? 0 : Number(room.seat2_timeouts);
  const seats = [1, 2].map(function (seat) {
    const p = bySeat[seat];
    if (!p) {
      return { seat: seat, joined: false, ready: false, isMe: false, secret: null, guessCount: 0, nickname: null, msLeft: null, timeouts: 0, inCountdown: false };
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
    const msLeft = seat === 1 ? live1 : live2;
    const timeouts = seat === 1 ? to1 : to2;
    return { seat: seat, joined: true, ready: ready, isMe: isMe, secret: secret, guessCount: guessCount, nickname: nickname, msLeft: msLeft, timeouts: timeouts, inCountdown: msLeft != null && msLeft <= cfg.countdownMs };
  });

  // 이번 턴에 초읽기(모드별 턴 제한: 고수 10초·중수 15초·하수 20초)가 걸려 있으면 제한·남은 제한 시간을 알려 준다.
  const clock = {
    totalMs: cfg.clockMs,
    countdownMs: cfg.countdownMs,
    countdownTurnMs: cfg.turnMs,
    turnStartedAt: tsaNum,
    turnLimitMs: null,
    turnTimeLeftMs: null
  };
  if (room.status === 'playing' && turnStartRem != null && turnStartRem <= cfg.countdownMs) {
    clock.turnLimitMs = Math.min(cfg.turnMs, turnStartRem);
    clock.turnTimeLeftMs = Math.max(0, clock.turnLimitMs - turnElapsed);
  }
  const verdict = room.verdict_json ? parseJson(room.verdict_json, null) : null;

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
    lastChance: lastChance,
    timeMode: cfg.key,
    timeLabel: cfg.label,
    clockMs: cfg.clockMs,
    countdownMs: cfg.countdownMs,
    turnMs: cfg.turnMs,
    meSeat: meSeat,
    mySecret: mySecret,
    seats: seats,
    draw: draw,
    guesses: guessList,
    totalGuesses: guessList.length,
    updatedAt: Number(room.updated_at),
    serverNow: nowMs,
    turnStartedAt: tsaNum,
    finishReason: room.finish_reason == null ? null : String(room.finish_reason),
    verdict: verdict,
    clock: clock
  };
}

async function getStateFor(db, code, meSeat, now) {
  const room = await loadRoom(db, code);
  const players = await loadPlayers(db, code);
  return buildState(room, players, meSeat, now == null ? Date.now() : now);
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
  // 시간 규칙(고수 pro / 중수 mid / 하수 beg). 안 보내면 기본 중수(mid).
  let timeMode = DEFAULT_TIME_MODE;
  if (body.timeMode !== undefined && body.timeMode !== null && body.timeMode !== '') {
    timeMode = normalizeTimeMode(body.timeMode);
    if (!timeMode) return fail(400, 'bad_time_mode', '시간 규칙을 다시 골라 주세요.');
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
        db.prepare("INSERT INTO jgj_bb_rooms (code, digits, status, first_mode, time_mode, guesses_json, ver, created_at, updated_at, expires_at) VALUES (?, ?, 'waiting', 'p1', ?, '[]', 1, ?, ?, ?)")
          .bind(code, digits, timeMode, t, t, t + ROOM_TTL_MS),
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
  let room = await loadRoom(db, code);
  if (!room) return fail(404, 'no_room', '없는 방이에요. 코드를 다시 확인해 주세요.');
  if (Number(room.expires_at) < now) return fail(410, 'expired', '방이 만료됐어요. 새 방을 만들어 주세요.');

  const me = await loadPlayerByToken(db, code, tokenFrom(request));
  if (!me) return fail(401, 'auth', '방 정보를 확인할 수 없어요. 다시 입장해 주세요.');

  // 시계 lazy 정산(턴 넘김·시간 소진·time_up 판정까지).
  room = await settleClock(db, room, now);
  const players = await loadPlayers(db, code);
  const state = buildState(room, players, Number(me.seat), now);
  return json({ ok: true, state: state }, 200);
}

async function actionSetRules(db, room, meSeat, body, now) {
  if (meSeat !== 1) return fail(403, 'host_only', '초대자만 바꿀 수 있어요.');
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

  // 시간 규칙(고수/중수/하수). 안 보내면 지금 방의 모드 유지(미지정 방은 중수).
  let timeMode = getTimeMode(room).key;
  if (body.timeMode !== undefined) {
    timeMode = normalizeTimeMode(body.timeMode);
    if (!timeMode) return fail(400, 'bad_time_mode', '시간 규칙을 다시 골라 주세요.');
  }
  const timeCfg = TIME_MODES[timeMode];

  const digitsChanged = digits !== Number(room.digits);
  const res = await db.prepare("UPDATE jgj_bb_rooms SET digits = ?, first_mode = ?, time_mode = ?, cards_json = NULL, picked_card = NULL, picked_seat = NULL, first_seat = NULL, turn_seat = NULL, winner_seat = NULL, seat1_ms = ?, seat2_ms = ?, turn_started_at = ?, seat1_timeouts = 0, seat2_timeouts = 0, ver = ver + 1, updated_at = ?, expires_at = ? WHERE code = ? AND ver = ?")
    .bind(digits, firstMode, timeMode, timeCfg.clockMs, timeCfg.clockMs, now, now, now + ROOM_TTL_MS, room.code, room.ver).run();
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
      const startCfg = getTimeMode(freshRoom);
      res = await db.prepare("UPDATE jgj_bb_rooms SET status = 'playing', first_seat = ?, turn_seat = ?, winner_seat = NULL, cards_json = NULL, picked_card = NULL, picked_seat = NULL, seat1_ms = ?, seat2_ms = ?, turn_started_at = ?, seat1_timeouts = 0, seat2_timeouts = 0, finish_reason = NULL, verdict_json = NULL, started_at = ?, ver = ver + 1, updated_at = ?, expires_at = ? WHERE code = ? AND ver = ?")
        .bind(firstSeat, firstSeat, startCfg.clockMs, startCfg.clockMs, t2, t2, t2, t2 + ROOM_TTL_MS, room.code, freshRoom.ver).run();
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
  const drawCfg = getTimeMode(room);
  const res = await db.prepare("UPDATE jgj_bb_rooms SET status = 'playing', first_seat = ?, turn_seat = ?, picked_card = ?, picked_seat = ?, winner_seat = NULL, seat1_ms = ?, seat2_ms = ?, turn_started_at = ?, seat1_timeouts = 0, seat2_timeouts = 0, finish_reason = NULL, verdict_json = NULL, started_at = ?, ver = ver + 1, updated_at = ?, expires_at = ? WHERE code = ? AND ver = ?")
    .bind(firstSeat, firstSeat, card, meSeat, drawCfg.clockMs, drawCfg.clockMs, now, now, now, now + ROOM_TTL_MS, room.code, room.ver).run();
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
  const firstSeat = Number(room.first_seat) === 2 ? 2 : 1;
  const isFirstPitcher = meSeat === firstSeat;

  const parsed = parseJson(room.guesses_json, []);
  const list = Array.isArray(parsed) ? parsed : [];
  // 이번 투구 전에 선공이 이미 홈런을 기록했는지(후공의 마지막 반격 차례 여부).
  const firstHomeredBefore = firstHomerunSeat(firstSeat, digits, list) != null;
  list.push({ seat: meSeat, guess: guess, s: strikes, b: balls, out: out });

  // 이번 턴에 흐른 시간을 내 남은 시간에서 빼고(턴 시작 값 - 경과), 차례를 넘긴다.
  const tsa = room.turn_started_at == null ? now : Number(room.turn_started_at);
  const guessCfg = getTimeMode(room);
  let s1 = room.seat1_ms == null ? guessCfg.clockMs : Number(room.seat1_ms);
  let s2 = room.seat2_ms == null ? guessCfg.clockMs : Number(room.seat2_ms);
  const elapsed = Math.max(0, now - tsa);
  if (meSeat === 1) s1 = Math.max(0, s1 - elapsed); else s2 = Math.max(0, s2 - elapsed);
  const oppMs = oppSeat === 1 ? s1 : s2;

  // 후공 말공격 보장 + 자릿수 판정 원칙:
  //  · 선공 홈런: 후공의 남은 시간이 있으면 끝내지 않고 후공에게 마지막 반격 차례를 넘긴다(lastChance).
  //    후공의 남은 시간이 이미 0이하이면 반격 기회가 없으므로 즉시 선공 승리.
  //  · 후공 홈런: 선공이 먼저 홈런을 쳤으면 둘 다 홈런 → computeVerdict(자릿수 판정 원칙), 아니면 끝내기 승리.
  //  · 후공이 홈런을 못 쳤는데 선공이 이미 홈런을 쳤으면 이닝 종료 → 선공 승리.
  //  · 그 외에는 기존처럼 다음 차례(상대 시간이 0이면 연속 투구)로 진행.
  let outcome = 'continue'; // 'continue' | 'last_chance' | 'finish'
  let finishWinner = null;
  let finishVerdict = null;
  if (homeRun) {
    if (isFirstPitcher) {
      if (oppMs > 0) {
        outcome = 'last_chance';
      } else {
        outcome = 'finish';
        finishWinner = meSeat;
      }
    } else if (firstHomeredBefore) {
      const secretBySeat = {};
      for (let i = 0; i < players.length; i++) {
        const p = players[i];
        if (p.secret != null) secretBySeat[Number(p.seat)] = String(p.secret);
      }
      const verdict = computeVerdict(digits, list, secretBySeat, 'home_run_verdict');
      outcome = 'finish';
      finishWinner = verdict.winnerSeat;
      finishVerdict = verdict;
    } else {
      outcome = 'finish';
      finishWinner = meSeat;
    }
  } else if (!isFirstPitcher && firstHomeredBefore) {
    // 후공의 마지막 반격이 끝났지만 못 맟춤 → 선공 승리.
    outcome = 'finish';
    finishWinner = firstSeat;
  }

  if (outcome === 'last_chance') {
    // 선공 홈런 → 게임은 계속(playing), 차례만 후공에게 넘김. winner_seat/verdict 는 비운다.
    const res = await db.prepare("UPDATE jgj_bb_rooms SET guesses_json = ?, status = 'playing', winner_seat = NULL, turn_seat = ?, seat1_ms = ?, seat2_ms = ?, turn_started_at = ?, finish_reason = NULL, verdict_json = NULL, ver = ver + 1, updated_at = ?, expires_at = ? WHERE code = ? AND ver = ?")
      .bind(JSON.stringify(list), oppSeat, s1, s2, now, now, now + ROOM_TTL_MS, room.code, room.ver).run();
    if (!changedOne(res)) return fail(409, 'conflict', '다른 화면에서 먼저 처리됐어요.');
  } else if (outcome === 'finish') {
    const verdictJson = finishVerdict ? JSON.stringify(finishVerdict) : null;
    const res = await db.prepare("UPDATE jgj_bb_rooms SET guesses_json = ?, status = 'finished', winner_seat = ?, turn_seat = NULL, seat1_ms = ?, seat2_ms = ?, turn_started_at = ?, finish_reason = 'home_run', verdict_json = ?, ver = ver + 1, updated_at = ?, expires_at = ? WHERE code = ? AND ver = ?")
      .bind(JSON.stringify(list), finishWinner, s1, s2, now, verdictJson, now, now + ROOM_TTL_MS, room.code, room.ver).run();
    if (!changedOne(res)) return fail(409, 'conflict', '다른 화면에서 먼저 처리됐어요.');
    // 방금 투구까지 포함한 list 기준으로 한 판 요약 1행 기록(실패해도 응답 영향 없음).
    // 둘 다 홈런 판정도 finish_reason 'home_run' + verdict_json 으로 저장한다(통계 호환).
    await safeRecordFinishedGame(db, room, {
      finishReason: 'home_run',
      winnerSeat: finishWinner,
      guesses: list,
      now: now,
      seat1MsLeft: s1,
      seat2MsLeft: s2,
      verdictJson: verdictJson
    });
  } else {
    // 상대 시간이 이미 0이면 자동으로 다시 내 차례(연속 투구).
    const nextTurn = oppMs <= 0 ? meSeat : oppSeat;
    const res = await db.prepare("UPDATE jgj_bb_rooms SET guesses_json = ?, status = 'playing', winner_seat = NULL, turn_seat = ?, seat1_ms = ?, seat2_ms = ?, turn_started_at = ?, ver = ver + 1, updated_at = ?, expires_at = ? WHERE code = ? AND ver = ?")
      .bind(JSON.stringify(list), nextTurn, s1, s2, now, now, now + ROOM_TTL_MS, room.code, room.ver).run();
    if (!changedOne(res)) return fail(409, 'conflict', '다른 화면에서 먼저 처리됐어요.');
  }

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

  // rematch 는 지금 방의 시간 규칙(time_mode)을 그대로 유지하고, 그 모드의 전체 시간으로 시계만 리셋한다.
  const rematchCfg = getTimeMode(room);
  const res = await db.prepare("UPDATE jgj_bb_rooms SET status = 'setup', guesses_json = '[]', cards_json = NULL, picked_card = NULL, picked_seat = NULL, first_seat = NULL, turn_seat = NULL, winner_seat = NULL, seat1_ms = ?, seat2_ms = ?, turn_started_at = ?, seat1_timeouts = 0, seat2_timeouts = 0, finish_reason = NULL, verdict_json = NULL, started_at = NULL, ver = ver + 1, updated_at = ?, expires_at = ? WHERE code = ? AND ver = ?")
    .bind(rematchCfg.clockMs, rematchCfg.clockMs, now, now, now + ROOM_TTL_MS, room.code, room.ver).run();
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
  let room = await loadRoom(db, code);
  if (!room) return fail(404, 'no_room', '없는 방이에요. 코드를 다시 확인해 주세요.');
  if (Number(room.expires_at) < now) return fail(410, 'expired', '방이 만료됐어요. 새 방을 만들어 주세요.');

  const token = tokenFrom(request);
  const me = await loadPlayerByToken(db, code, token);
  if (!me) return fail(401, 'auth', '방 정보를 확인할 수 없어요. 다시 입장해 주세요.');
  const meSeat = Number(me.seat);

  // 어떤 action 이든 처리 전에 시계를 now 시점까지 정산한다(턴이 이미 넘어갔을 수 있음).
  room = await settleClock(db, room, now);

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

// GET /api/baseball/stats — 공개·토큰 없음. 익명 요약 집계(개인정보 없음).
async function handleStats(request, env) {
  const db = getDb(env);
  if (!db) return fail(503, 'no_db', '서버 준비 중이에요.(D1 연결 필요)');
  await ensureSchema(db);

  const agg = await db.prepare("SELECT COUNT(*) AS total, AVG(guess_count) AS avg_guesses, AVG(duration_ms) AS avg_duration_ms, SUM(CASE WHEN finish_reason = 'home_run' THEN 1 ELSE 0 END) AS home_run, SUM(CASE WHEN finish_reason = 'time_up' THEN 1 ELSE 0 END) AS time_up, SUM(CASE WHEN digits = 3 THEN 1 ELSE 0 END) AS d3, SUM(CASE WHEN digits = 4 THEN 1 ELSE 0 END) AS d4, MAX(finished_at) AS updated_at FROM jgj_bb_games").first();
  const total = Number(agg && agg.total != null ? agg.total : 0);
  const toNumOrNull = function (v) {
    if (v == null) return null;
    const n = Number(v);
    return isNaN(n) ? null : n;
  };
  const avgGuesses = toNumOrNull(agg && agg.avg_guesses);
  const avgDurationMs = toNumOrNull(agg && agg.avg_duration_ms);
  const updatedAt = toNumOrNull(agg && agg.updated_at);

  const recentRes = await db.prepare('SELECT finished_at, digits, finish_reason, guess_count, duration_ms, winner_seat FROM jgj_bb_games ORDER BY finished_at DESC, id DESC LIMIT 20').all();
  const recentRows = (recentRes && recentRes.results) || [];
  const recent = [];
  for (let i = 0; i < recentRows.length; i++) {
    const row = recentRows[i] || {};
    recent.push({
      finishedAt: Number(row.finished_at),
      digits: Number(row.digits),
      finishReason: String(row.finish_reason),
      guessCount: Number(row.guess_count),
      durationSec: row.duration_ms == null ? null : Math.round(Number(row.duration_ms) / 1000),
      winnerSeat: row.winner_seat == null ? null : Number(row.winner_seat)
    });
  }

  return json({
    ok: true,
    total: total,
    avgGuesses: avgGuesses == null ? null : Math.round(avgGuesses * 10) / 10,
    avgDurationSec: avgDurationMs == null ? null : Math.round(avgDurationMs / 100) / 10,
    finish: {
      homeRun: total ? Number(agg.home_run || 0) : 0,
      timeUp: total ? Number(agg.time_up || 0) : 0
    },
    digits: {
      d3: total ? Number(agg.d3 || 0) : 0,
      d4: total ? Number(agg.d4 || 0) : 0
    },
    updatedAt: updatedAt,
    recent: recent
  }, 200);
}

async function dispatch(context, method) {
  const seg = getSegments(context);
  if (seg.length !== 1) return fail(404, 'not_found', '요청한 주소를 찾을 수 없어요.');
  const route = seg[0];

  if (method === 'GET') {
    if (route === 'state') return await handleState(context.request, context.env);
    if (route === 'stats') return await handleStats(context.request, context.env);
    if (route === 'create' || route === 'join' || route === 'action') {
      return fail(405, 'method_not_allowed', '이 요청은 POST로 보내 주세요.', { Allow: 'POST, OPTIONS' });
    }
    return fail(404, 'not_found', '요청한 주소를 찾을 수 없어요.');
  }

  if (method === 'POST') {
    if (route === 'create') return await handleCreate(context.request, context.env);
    if (route === 'join') return await handleJoin(context.request, context.env);
    if (route === 'action') return await handleAction(context.request, context.env);
    if (route === 'state' || route === 'stats') {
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
