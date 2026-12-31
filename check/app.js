// =====================================================================
// 착착체크 (Check) — 프런트엔드 앱
// check/app.js  ·  https://jagijudo.com/check
//
// 흐름: 강사 기록 → 원장 검수(승인/보류) → 학부모 리포트(승인분만 · 열람 전용 링크)
// · ?b=ark | kr-demo | generic   학원(테넌트) 선택 (없으면 ark, ark.ejgjd.com 호스트는 자동 ark)
// · ?p=<토큰>                    학부모 열람 전용 화면 (로그인 없음 · 승인 기록만)
// · ?lang=ko|ru|both             언어 (기본 ko)
// · ?tab=teacher|review|parent   탭 선택
// · /api/check/* 서버가 없으면(로컬·오프라인) seed.sql 과 같은 예시 데이터로 동작하며
//   화면에 "로컬 미리보기 모드" 를 분명히 표시한다.
// ※ 기울임 글씨(이탤릭)는 쓰지 않는다. 밝은 톤(#FBF8F2 · #1A3F30 · #E2C382)만 사용한다.
// =====================================================================

(function () {
  'use strict';

  var PACKS = window.CHECK_PACKS || {};
  var TAGS = window.CHECK_TAGS || [];
  var CHOICES = window.CHECK_TENANT_CHOICES || [];
  var MOCK = window.CHECK_MOCK || { tenants: {} };

  var LANG_KEY = 'check.lang';
  var KIND_ICON = { photo: 'camera', memo: 'note', voice: 'mic', mixed: 'spark' };
  var localSeq = 0;
  var toastTimer = null;

  // ------------------------------------------------------------------ 아이콘 (SVG · 선형)
  var I = {
    pencil: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4l10.6-10.6a2.1 2.1 0 0 0-2.9-2.9L5 17v3z"/><path d="M13.2 7.3l3.5 3.5"/></svg>',
    shield: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7 2.8v5.4c0 4.4-2.9 7.9-7 9.8-4.1-1.9-7-5.4-7-9.8V5.8L12 3z"/><path d="M8.6 12l2.4 2.4 4.4-4.8"/></svg>',
    book: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6.5C10 5 7.6 4.4 4 4.4v13.8c3.6 0 6 .6 8 2.1 2-1.5 4.4-2.1 8-2.1V4.4c-3.6 0-6 .6-8 2.1z"/><path d="M12 6.5v13.8"/></svg>',
    camera: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8.5h3l1.5-2.3h7L17 8.5h3v10H4z"/><circle cx="12" cy="13.3" r="3"/></svg>',
    note: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.8h9l3 3v13.4H6z"/><path d="M9 11h6M9 14.5h6M9 7.6h4"/></svg>',
    mic: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3.5" width="6" height="11" rx="3"/><path d="M5.8 11.5a6.2 6.2 0 0 0 12.4 0M12 17.7v2.8M9 20.5h6"/></svg>',
    check: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7"/></svg>',
    lock: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="5.5" y="10.5" width="13" height="9.5" rx="2.2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>',
    clock: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
    hold: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 6v12M15.5 6v12"/></svg>',
    eye: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M2.8 12S6.2 5.8 12 5.8 21.2 12 21.2 12 17.8 18.2 12 18.2 2.8 12 2.8 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    copy: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="8.5" width="11" height="11" rx="2.4"/><path d="M15.5 8.5V6.9A2.4 2.4 0 0 0 13.1 4.5H6.9A2.4 2.4 0 0 0 4.5 6.9v6.2a2.4 2.4 0 0 0 2.4 2.4h1.6"/></svg>',
    external: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 5H19v5.5"/><path d="M19 5l-8.5 8.5"/><path d="M18 14.5v4.2a1.3 1.3 0 0 1-1.3 1.3H6.3A1.3 1.3 0 0 1 5 18.7V8.3A1.3 1.3 0 0 1 6.3 7h4.2"/></svg>',
    link: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4.2 4.2 0 0 0 6 0l3-3a4.2 4.2 0 0 0-6-6l-1.2 1.2"/><path d="M14 10a4.2 4.2 0 0 0-6 0l-3 3a4.2 4.2 0 0 0 6 6l1.2-1.2"/></svg>',
    spark: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9L12 3.5z"/></svg>',
    info: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.6v.2"/></svg>'
  };

  // ------------------------------------------------------------------ 화면 문구 (한·러)
  var T = {
    loading: { ko: '불러오는 중…', ru: 'Загрузка…' },
    modeMock: { ko: '로컬 미리보기 모드', ru: 'Локальный предпросмотр' },
    modeLive: { ko: '서버 연결됨', ru: 'Сервер подключён' },
    academy: { ko: '학원', ru: 'Школа' },
    langLabel: { ko: '언어', ru: 'Язык' },
    langBoth: { ko: '나란히', ru: 'Оба' },
    tabNav: { ko: '화면 탭', ru: 'Разделы' },
    tabTeacher: { ko: '강사 기록', ru: 'Записи педагога' },
    tabReview: { ko: '원장 검수', ru: 'Проверка директором' },
    tabParent: { ko: '학부모 리포트', ru: 'Отчёт для родителей' },
    teacherHint: { ko: '수업 직후 기억할 순간을 남기면 원장 검수로 넘어갑니다. 한·러 어느 쪽으로도 쓸 수 있어요.', ru: 'Оставьте яркий момент после урока — запись уйдёт директору на проверку. Писать можно на любом языке.' },
    reviewHint: { ko: '원장이 승인한 기록만 학부모 리포트에 나타납니다.', ru: 'В отчёт родителям попадают только одобренные директором записи.' },
    parentHint: { ko: '학부모가 링크로 보는 화면을 미리 보고, 공유 링크를 복사합니다.', ru: 'Предпросмотр отчёта для родителя и копирование ссылки.' },
    parentPreviewNote: { ko: '아래는 학부모 링크로 보이는 화면 미리보기 · 승인된 기록만 표시', ru: 'Ниже — предпросмотр отчёта по ссылке · только одобренные записи' },
    mockNoticeTitle: { ko: '로컬 미리보기 모드', ru: 'Локальный предпросмотр' },
    mockNoticeBody: { ko: '/api/check/* 서버에 연결되지 않아 seed.sql 과 같은 예시 데이터로 표시합니다. 새로고침하면 미리보기에서 바꾼 내용은 초기화됩니다.', ru: 'Сервер /api/check/* не подключён — показаны примерные данные из seed.sql. Изменения предпросмотра сбросятся при обновлении.' },
    author: { ko: '작성 강사', ru: 'Педагог' },
    studentsUnit: { ko: '명', ru: 'учен.' },
    studentPick: { ko: '학생 선택', ru: 'Выбор ученика' },
    classDate: { ko: '수업 날짜', ru: 'Дата урока' },
    kind: { ko: '기록 종류', ru: 'Тип записи' },
    k_photo: { ko: '사진', ru: 'Фото' },
    k_memo: { ko: '메모', ru: 'Заметка' },
    k_voice: { ko: '음성', ru: 'Голос' },
    k_mixed: { ko: '혼합', ru: 'Смешанно' },
    noteKo: { ko: '내용 · 한국어', ru: 'Текст · корейский' },
    noteRu: { ko: '내용 · Русский', ru: 'Текст · русский' },
    noteKoPh: { ko: '오늘 수업에서 기억할 순간 (한국어)', ru: 'Яркий момент урока (корейский)' },
    noteRuPh: { ko: '러시아어로도 남겨 주세요 (선택)', ru: 'Запишите и на русском (необязательно)' },
    tags: { ko: 'P·E·R·S·ON 태그', ru: 'Теги P·E·R·S·ON' },
    attachPhoto: { ko: '사진 첨부', ru: 'Прикрепить фото' },
    faceBlur: { ko: '얼굴 블러', ru: 'Размытие лица' },
    blurLocked: { ko: '사진 동의 없음 · 얼굴 블러 고정 (해제 불가)', ru: 'Нет согласия на фото · размытие обязательно (не снимается)' },
    blurFree: { ko: '사진 동의 있음 · 얼굴 블러를 해제할 수 있어요', ru: 'Согласие на фото есть · размытие можно снять' },
    blurLockedShort: { ko: '동의 없음 · 블러 고정', ru: 'Нет согласия · размытие обязательно' },
    blurOn: { ko: '얼굴 블러 적용', ru: 'Лицо размыто' },
    blurOff: { ko: '블러 해제 (동의 O)', ru: 'Без размытия (согласие есть)' },
    consentYes: { ko: '사진 동의 O', ru: 'Согласие на фото: да' },
    consentNo: { ko: '사진 동의 X', ru: 'Согласия на фото нет' },
    save: { ko: '기록 저장', ru: 'Сохранить' },
    recentRecords: { ko: '최근 기록', ru: 'Последние записи' },
    reviewNotePh: { ko: '검수 메모 (보류 사유 등)', ru: 'Комментарий проверки (причина и т. п.)' },
    approve: { ko: '승인', ru: 'Одобрить' },
    reapprove: { ko: '다시 승인', ru: 'Одобрить снова' },
    hold: { ko: '보류', ru: 'Отложить' },
    holdBack: { ko: '보류로 되돌리기', ru: 'Вернуть на доработку' },
    f_all: { ko: '전체', ru: 'Все' },
    f_pending: { ko: '검수 대기', ru: 'Ожидают' },
    f_approved: { ko: '승인', ru: 'Одобрено' },
    f_held: { ko: '보류', ru: 'Отложено' },
    st_pending: { ko: '검수 대기', ru: 'Ожидает' },
    st_approved: { ko: '승인', ru: 'Одобрено' },
    st_held: { ko: '보류', ru: 'Отложено' },
    shareLink: { ko: '학부모 공유 링크', ru: 'Ссылка для родителей' },
    shareDemoTag: { ko: '시드 데모 토큰', ru: 'демо-токен сида' },
    shareLiveTag: { ko: '운영 링크', ru: 'рабочая ссылка' },
    shareEmpty: { ko: '발급된 학부모 토큰을 붙여 넣으면 링크가 만들어집니다.', ru: 'Вставьте выданный токен — ссылка появится здесь.' },
    tokenPh: { ko: '발급된 학부모 토큰 붙여넣기', ru: 'Вставьте токен для родителей' },
    copy: { ko: '복사', ru: 'Копировать' },
    open: { ko: '열기', ru: 'Открыть' },
    copied: { ko: '링크를 복사했습니다.', ru: 'Ссылка скопирована.' },
    copyFail: { ko: '복사가 되지 않았습니다. 링크를 길게 눌러 복사해 주세요.', ru: 'Не удалось скопировать. Скопируйте ссылку вручную.' },
    saved: { ko: '기록을 저장했습니다. 원장 검수로 넘어갑니다.', ru: 'Запись сохранена и передана директору.' },
    approvedToast: { ko: '승인했습니다. 학부모 리포트에 표시됩니다.', ru: 'Одобрено. Запись появится в отчёте для родителей.' },
    heldToast: { ko: '보류로 표시했습니다.', ru: 'Отмечено как отложенное.' },
    errEmptyNote: { ko: '한국어 또는 러시아어 내용을 입력해 주세요.', ru: 'Введите текст на корейском или русском.' },
    errPickStudent: { ko: '학생을 먼저 선택해 주세요.', ru: 'Сначала выберите ученика.' },
    errGeneric: { ko: '처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요.', ru: 'Не удалось выполнить. Попробуйте ещё раз.' },
    errBlurLocked: { ko: '사진 동의가 없어 얼굴 블러를 해제할 수 없습니다.', ru: 'Нет согласия на фото — размытие снять нельзя.' },
    errAlreadyReviewed: { ko: '이미 검수한 기록입니다.', ru: 'Запись уже проверена.' },
    errInvalidLink: { ko: '링크가 유효하지 않거나 만료되었습니다.', ru: 'Ссылка недействительна или истекла.' },
    deepLink: { ko: '자가진단 열기', ru: 'Открыть самооценку' },
    deepNone: { ko: '연결된 ejgjd.com 학생 링크(sd) 없음', ru: 'Нет привязанного sd (ejgjd.com)' },
    parentReportTag: { ko: '학부모 리포트 · 열람 전용', ru: 'Отчёт для родителей · только просмотр' },
    parentEmpty: { ko: '아직 승인된 기록이 없습니다.', ru: 'Пока нет одобренных записей.' },
    parentApprovedOnly: { ko: '원장이 승인한 기록만 표시됩니다.', ru: 'Показаны только записи, одобренные директором.' },
    invalidLink: { ko: '링크가 유효하지 않거나 만료되었습니다. 학원에 새 링크를 요청해 주세요.', ru: 'Ссылка недействительна или истекла. Попросите школу выслать новую ссылку.' },
    parentPageSub: { ko: '학부모 리포트 · 로그인 없이 열람', ru: 'Отчёт для родителей · без входа' },
    footNote: { ko: '착착체크 (Check) · jagijudo.com/check — ejgjd.com 본체는 수정하지 않고 링크만 연결합니다.', ru: 'ChackCheck · jagijudo.com/check — ejgjd.com не изменяется, только ссылки.' },
    unknownStage: { ko: '기타', ru: 'другое' },
    noRecords: { ko: '아직 기록이 없습니다.', ru: 'Записей пока нет.' },
    brandSub: { ko: '학원 수업 기록 → 원장 검수 → 학부모 리포트', ru: 'Запись урока → Проверка директора → Отчёт для родителей' }
  };

  // ------------------------------------------------------------------ 상태
  var state = {
    lang: 'ko',
    tenantCode: 'ark',
    tab: 'teacher',
    mode: 'loading',
    loading: true,
    error: null,
    tenant: null,
    pack: null,
    staff: [],
    students: [],
    records: [],
    teacherId: null,
    reviewerId: null,
    selectedStudentId: null,
    parentStudentId: null,
    reviewFilter: 'pending',
    reviewNotes: {},
    form: { kind: 'memo', note_ko: '', note_ru: '', tags: [], hasPhoto: false, blurRequired: true, classDate: '' },
    parentToken: null,
    parentView: null,
    parentTokenDraft: '',
    issuedTokens: {},
    parentLinks: null,
    toast: ''
  };

  // ------------------------------------------------------------------ 작은 도구
  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function todayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function nowLocal() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
  }

  function fmtDateTime(v) {
    if (!v) return '';
    return String(v).replace('T', ' ').slice(0, 16);
  }

  // 문구 (현재 언어 하나만 — 버튼·속성·짧은 라벨용)
  function tx(key) {
    var v = T[key];
    if (!v) return key;
    if (state.lang === 'ru') return v.ru;
    if (state.lang === 'both') return v.ko + ' · ' + v.ru;
    return v.ko;
  }

  // 문구 (HTML — 나란히 모드에서는 두 줄)
  function bi(key) {
    var v = T[key];
    if (!v) return esc(key);
    if (state.lang === 'ru') return esc(v.ru);
    if (state.lang === 'both') return esc(v.ko) + '<span class="bi-block">' + esc(v.ru) + '</span>';
    return esc(v.ko);
  }

  // {ko, ru} 라벨 → HTML
  function L(obj) {
    if (!obj) return '';
    if (typeof obj === 'string') return esc(obj);
    if (state.lang === 'ru') return esc(obj.ru || obj.ko || '');
    if (state.lang === 'both') {
      var ko = esc(obj.ko || obj.ru || '');
      var ru = obj.ru ? '<span class="bi-block">' + esc(obj.ru) + '</span>' : '';
      return ko + ru;
    }
    return esc(obj.ko || obj.ru || '');
  }

  // {ko, ru} 라벨 → 속성·칩용 한 줄
  function La(obj) {
    if (!obj) return '';
    if (typeof obj === 'string') return obj;
    if (state.lang === 'ru') return obj.ru || obj.ko || '';
    if (state.lang === 'both') return (obj.ko || obj.ru || '') + (obj.ru ? ' / ' + obj.ru : '');
    return obj.ko || obj.ru || '';
  }

  // 칩·배지처럼 좁은 자리용 (나란히 모드에서도 한 언어만)
  function Ls(obj) {
    if (!obj) return '';
    if (typeof obj === 'string') return obj;
    if (state.lang === 'ru') return obj.ru || obj.ko || '';
    return obj.ko || obj.ru || '';
  }

  function initials(name) {
    var s = String(name || '').trim();
    return s ? s.charAt(0).toUpperCase() : '·';
  }

  function findIn(list, id) {
    for (var i = 0; i < list.length; i++) { if (list[i].id === id) return list[i]; }
    return null;
  }
  function studentById(id) { return findIn(state.students, id); }
  function staffById(id) { return findIn(state.staff, id); }
  function recordById(id) { return findIn(state.records, id); }
  function tagById(id) { return findIn(TAGS, id); }
  function currentStudent() { return studentById(state.selectedStudentId); }
  function currentParentStudent() { return studentById(state.parentStudentId); }

  function stageOf(stageId, pack) {
    var p = pack || state.pack;
    var res = { stage: null, group: null };
    if (!p || !Array.isArray(p.stages)) return res;
    for (var i = 0; i < p.stages.length; i++) {
      if (p.stages[i].id === stageId) { res.stage = p.stages[i]; break; }
    }
    if (res.stage && Array.isArray(p.groups)) {
      for (var j = 0; j < p.groups.length; j++) {
        if (p.groups[j].id === res.stage.group) { res.group = p.groups[j]; break; }
      }
    }
    return res;
  }
  function groupColor(stageId, pack) {
    var r = stageOf(stageId, pack);
    return r.group && r.group.color ? r.group.color : '#1A3F30';
  }
  function stageLabelHtml(stageId, pack) {
    var r = stageOf(stageId, pack);
    if (!r.stage) return '<span class="unknown-stage">' + esc(tx('unknownStage')) + '</span>';
    return L(r.stage.label);
  }
  function stageLabelShort(stageId, pack) {
    var r = stageOf(stageId, pack);
    if (!r.stage) return tx('unknownStage');
    return Ls(r.stage.label);
  }

  function brandMark() {
    return '<svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="14" fill="#1A3F30"/><path d="M13 24.5l7.5 7.5L35 16.5" fill="none" stroke="#E2C382" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="35.5" cy="34.5" r="2.6" fill="#E2C382" opacity=".55"/></svg>';
  }

  function langButtons() {
    function b(code, text) {
      return '<button type="button" data-action="lang" data-lang="' + code + '" aria-pressed="' + (state.lang === code ? 'true' : 'false') + '">' + esc(text) + '</button>';
    }
    return b('ko', '한국어') + b('ru', 'Русский') + b('both', tx('langBoth'));
  }

  function mottoSub() {
    if (state.lang === 'ru') return 'Новый человек';
    if (state.lang === 'both') return '신인류 · Новый человек';
    return '신인류';
  }

  function modePill() {
    if (state.mode === 'loading') return '';
    var live = state.mode === 'live';
    return '<span class="mode-pill ' + (live ? 'is-live' : 'is-mock') + '"><span class="mode-dot"></span>' + bi(live ? 'modeLive' : 'modeMock') + '</span>';
  }

  // ------------------------------------------------------------------ URL
  function readLang() {
    var q = new URLSearchParams(location.search || '');
    var lang = q.get('lang');
    if (lang === 'ko' || lang === 'ru' || lang === 'both') { state.lang = lang; return; }
    try {
      var saved = localStorage.getItem(LANG_KEY);
      if (saved === 'ko' || saved === 'ru' || saved === 'both') state.lang = saved;
    } catch (e) {}
  }

  function saveLang() {
    try { localStorage.setItem(LANG_KEY, state.lang); } catch (e) {}
  }

  function updateUrl() {
    if (state.parentToken) return;
    try {
      var params = ['b=' + encodeURIComponent(state.tenantCode)];
      if (state.tab !== 'teacher') params.push('tab=' + state.tab);
      if (state.lang !== 'ko') params.push('lang=' + state.lang);
      history.replaceState(null, '', location.pathname + '?' + params.join('&'));
    } catch (e) {}
  }

  function baseUrl() {
    var proto = location.protocol || '';
    if (proto === 'file:' || !location.origin || location.origin === 'null') return 'https://jagijudo.com/check/';
    var path = location.pathname || '/check/';
    path = path.replace(/\/index\.html?$/i, '/');
    if (path.charAt(path.length - 1) !== '/') path += '/';
    return location.origin + path;
  }

  function buildLink(code, token) {
    return baseUrl() + '?b=' + encodeURIComponent(code) + '&p=' + encodeURIComponent(token);
  }

  // ------------------------------------------------------------------ 서버 연결 (없으면 로컬 미리보기)
  function fetchJson(path) {
    return new Promise(function (resolve) {
      var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctrl) { try { ctrl.abort(); } catch (e) {} } }, 3500);
      var opts = { headers: { accept: 'application/json' }, credentials: 'same-origin' };
      if (ctrl) opts.signal = ctrl.signal;
      fetch(path, opts).then(function (res) {
        return res.text().then(function (text) {
          clearTimeout(timer);
          var data = null;
          try { data = JSON.parse(text); } catch (e) { data = null; }
          if (data && data.ok === true) { resolve({ data: data }); return; }
          if (data && data.ok === false && data.error) { resolve({ apiError: data.error, status: res.status }); return; }
          resolve({ offline: true, status: res.status });
        });
      }).catch(function () {
        clearTimeout(timer);
        resolve({ offline: true, status: 0 });
      });
    });
  }

  function postJson(path, body) {
    return fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(body)
    }).then(function (res) {
      return res.text().then(function (t) {
        var d = null;
        try { d = JSON.parse(t); } catch (e) { d = null; }
        if (d && d.ok === true) return { data: d };
        if (d && d.error) return { error: messageFor(d.error) };
        return { error: tx('errGeneric') };
      });
    }).catch(function () { return { error: tx('errGeneric') }; });
  }

  function messageFor(err) {
    var map = { BLUR_REQUIRED_LOCKED: 'errBlurLocked', ALREADY_REVIEWED: 'errAlreadyReviewed', INVALID_LINK: 'errInvalidLink' };
    if (err && err.code && map[err.code]) return tx(map[err.code]);
    return (err && err.message) || tx('errGeneric');
  }

  // ------------------------------------------------------------------ 데이터 정리
  function normalizeStudents(list) {
    var order = {};
    if (state.pack && Array.isArray(state.pack.stages)) {
      state.pack.stages.forEach(function (st) { order[st.id] = st.order; });
    }
    var out = list.map(function (s) {
      return {
        id: s.id,
        student_code: s.student_code,
        display_name: s.display_name,
        stage_pack_id: s.stage_pack_id || (state.pack ? state.pack.id : ''),
        stage_id: s.stage_id,
        sd: s.sd || null,
        consent_photo: Number(s.consent_photo) ? 1 : 0,
        blur_required: Number(s.blur_required) ? 1 : 0,
        status: s.status || 'active',
        record_count: s.record_count,
        pending_count: s.pending_count,
        approved_count: s.approved_count
      };
    });
    out.sort(function (a, b) {
      var oa = order[a.stage_id] === undefined ? 999 : order[a.stage_id];
      var ob = order[b.stage_id] === undefined ? 999 : order[b.stage_id];
      if (oa !== ob) return oa - ob;
      return String(a.display_name).localeCompare(String(b.display_name));
    });
    return out;
  }

  function normalizeRecords(list) {
    var out = [];
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      var s = studentById(r.student_id);
      var a = staffById(r.author_id);
      var rv = r.reviewed_by ? staffById(r.reviewed_by) : null;
      out.push({
        id: r.id,
        tenant_id: r.tenant_id || '',
        student_id: r.student_id,
        student_code: r.student_code || (s ? s.student_code : ''),
        student_name: r.student_name || (s ? s.display_name : ''),
        stage_id: r.stage_id || (s ? s.stage_id : ''),
        consent_photo: (r.consent_photo !== undefined && r.consent_photo !== null) ? (Number(r.consent_photo) ? 1 : 0) : (s ? s.consent_photo : 0),
        sd: r.sd !== undefined ? r.sd : (s ? s.sd : null),
        author_id: r.author_id,
        author_name: r.author_name || (a ? a.display_name : ''),
        class_date: r.class_date,
        kind: r.kind || 'memo',
        note_ko: r.note_ko || '',
        note_ru: r.note_ru || '',
        tags: Array.isArray(r.tags) ? r.tags.slice() : [],
        has_photo: Number(r.has_photo) ? 1 : 0,
        blur_required: Number(r.blur_required) ? 1 : 0,
        status: r.status || 'pending',
        review_note: r.review_note || null,
        reviewed_by: r.reviewed_by || null,
        reviewed_by_name: r.reviewed_by_name || (rv ? rv.display_name : null),
        reviewed_at: r.reviewed_at || null,
        created_at: r.created_at || '',
        updated_at: r.updated_at || ''
      });
    }
    out.sort(sortRecords);
    return out;
  }

  function sortRecords(a, b) {
    if (a.class_date !== b.class_date) return a.class_date < b.class_date ? 1 : -1;
    if (a.created_at !== b.created_at) return a.created_at < b.created_at ? 1 : -1;
    return 0;
  }

  function attachCounts() {
    state.students.forEach(function (s) {
      var all = 0, pending = 0, approved = 0;
      state.records.forEach(function (r) {
        if (r.student_id === s.id) {
          all++;
          if (r.status === 'pending') pending++;
          if (r.status === 'approved') approved++;
        }
      });
      s.record_count = all;
      s.pending_count = pending;
      s.approved_count = approved;
    });
  }

  function defaultForm() {
    return { kind: 'memo', note_ko: '', note_ru: '', tags: [], hasPhoto: false, blurRequired: true, classDate: todayISO() };
  }

  // ------------------------------------------------------------------ 불러오기
  function loadAll(code) {
    state.loading = true;
    state.error = null;
    state.tenantCode = code;
    state.mode = 'loading';
    state.tenant = null;
    state.pack = null;
    state.staff = [];
    state.students = [];
    state.records = [];
    state.selectedStudentId = null;
    state.parentStudentId = null;
    state.teacherId = null;
    state.reviewerId = null;
    state.reviewFilter = 'pending';
    state.reviewNotes = {};
    state.issuedTokens = {};
    state.parentTokenDraft = '';
    state.parentLinks = null;
    state.form = defaultForm();
    render();

    return fetchJson('/api/check/tenant?code=' + encodeURIComponent(code)).then(function (r1) {
      if (r1.offline) { applyMock(code); return; }
      if (r1.apiError) {
        state.mode = 'live';
        state.loading = false;
        state.error = r1.apiError;
        render();
        return;
      }
      var t = r1.data;
      return Promise.all([
        fetchJson('/api/check/students?code=' + encodeURIComponent(code)),
        fetchJson('/api/check/records?code=' + encodeURIComponent(code))
      ]).then(function (arr) {
        if (arr[0].offline || arr[1].offline || arr[0].apiError || arr[1].apiError) {
          applyMock(code);
          return;
        }
        applyData(t.tenant, t.pack, t.staff, arr[0].data.students, arr[1].data.records, t.counts, null, 'live');
      });
    });
  }

  function applyMock(code) {
    var m = MOCK.tenants ? MOCK.tenants[code] : null;
    if (!m) {
      state.mode = 'mock';
      state.loading = false;
      state.error = { code: 'MOCK_NOT_FOUND', message: '미리보기 데이터에 없는 학원 코드입니다.' };
      render();
      return;
    }
    var pack = PACKS[m.tenant.stage_pack_id] || null;
    applyData(m.tenant, pack, m.staff, m.students, m.records, null, m.parent_links || {}, 'mock');
  }

  function applyData(tenant, pack, staff, students, records, counts, links, mode) {
    state.tenant = tenant;
    state.pack = pack;
    state.staff = staff || [];
    state.mode = mode;
    state.counts = counts || null;
    state.parentLinks = links || null;
    state.students = normalizeStudents(students || []);

    var teachers = state.staff.filter(function (u) { return u.role === 'teacher' && u.status !== 'disabled'; });
    state.teacherId = teachers.length ? teachers[0].id : (state.staff[0] ? state.staff[0].id : null);
    var dir = null;
    state.staff.forEach(function (u) { if (!dir && u.role === 'director') dir = u; });
    state.reviewerId = dir ? dir.id : null;

    if (!state.form.classDate) state.form.classDate = todayISO();
    state.records = normalizeRecords(records || []);
    attachCounts();

    if (!state.selectedStudentId || !studentById(state.selectedStudentId)) {
      state.selectedStudentId = state.students.length ? state.students[0].id : null;
      syncFormWithStudent();
    }
    if (!state.parentStudentId || !studentById(state.parentStudentId)) {
      state.parentStudentId = state.selectedStudentId;
    }
    state.loading = false;
    state.error = null;
    render();
  }

  function syncFormWithStudent() {
    var s = currentStudent();
    state.form.blurRequired = s ? (s.consent_photo === 0 ? true : s.blur_required === 1) : true;
  }

  function refreshRecords() {
    return fetchJson('/api/check/records?code=' + encodeURIComponent(state.tenantCode)).then(function (r) {
      if (r.data && r.data.records) {
        state.records = normalizeRecords(r.data.records);
        attachCounts();
      }
    });
  }

  // ---- 학부모 열람 전용 (?p=토큰)
  function loadParent(token) {
    state.loading = true;
    state.parentView = null;
    state.error = null;
    state.mode = 'loading';
    render();
    return fetchJson('/api/check/report?token=' + encodeURIComponent(token)).then(function (r) {
      if (r.data && r.data.report) {
        state.mode = 'live';
        state.parentView = r.data.report;
        state.loading = false;
        render();
        return;
      }
      if (r.apiError) {
        state.mode = 'live';
        state.loading = false;
        state.error = r.apiError;
        render();
        return;
      }
      state.mode = 'mock';
      var found = findMockParent(token);
      state.parentView = found ? found.report : null;
      state.loading = false;
      state.error = found ? null : { code: 'INVALID_LINK', message: tx('invalidLink') };
      render();
    });
  }

  function findMockParent(token) {
    var tenants = MOCK.tenants || {};
    var codes = Object.keys(tenants);
    for (var i = 0; i < codes.length; i++) {
      var m = tenants[codes[i]];
      var links = m.parent_links || {};
      if (Object.prototype.hasOwnProperty.call(links, token)) {
        var sid = links[token];
        var student = null;
        (m.students || []).forEach(function (s) { if (s.id === sid) student = s; });
        if (!student) return null;
        var pack = PACKS[m.tenant.stage_pack_id] || null;
        var recs = (m.records || []).filter(function (r) { return r.student_id === sid && r.status === 'approved'; })
          .map(function (r) {
            return { id: r.id, class_date: r.class_date, kind: r.kind, note_ko: r.note_ko, note_ru: r.note_ru, tags: r.tags || [], has_photo: r.has_photo, blur_required: r.blur_required };
          });
        recs.sort(function (a, b) { return a.class_date < b.class_date ? 1 : (a.class_date > b.class_date ? -1 : 0); });
        return {
          report: {
            tenant: m.tenant,
            pack: pack,
            student: { display_name: student.display_name, stage_id: student.stage_id },
            records: recs,
            generated_at: nowLocal()
          }
        };
      }
    }
    return null;
  }

  // ------------------------------------------------------------------ 렌더링 : 공통 조각
  function noteHtml(r) {
    var ko = r.note_ko || '';
    var ru = r.note_ru || '';
    if (state.lang === 'ru') return '<p class="note">' + esc(ru || ko) + '</p>';
    if (state.lang === 'both') {
      var out = '';
      if (ko) out += '<p class="note"><span class="lang-tag">KO</span>' + esc(ko) + '</p>';
      if (ru) out += '<p class="note ru"><span class="lang-tag">RU</span>' + esc(ru) + '</p>';
      return out || '<p class="note"></p>';
    }
    return '<p class="note">' + esc(ko || ru) + '</p>';
  }

  function tagChips(tags, small) {
    var list = tags || [];
    var html = '';
    for (var i = 0; i < list.length; i++) {
      var t = tagById(list[i]);
      if (!t) continue;
      html += '<span class="tag-chip is-static' + (small ? ' sm' : '') + '" title="' + esc(La(t.label)) + '"><b class="tag-letter">' + esc(t.letter) + '</b><span>' + esc(Ls(t.label)) + '</span></span>';
    }
    return html;
  }

  function photoThumb(rec) {
    var blurred = Number(rec.blur_required) === 1;
    return '<div class="photo ' + (blurred ? 'is-blurred' : 'is-clear') + '">' +
      '<svg viewBox="0 0 120 76" role="img" aria-label="' + esc(tx(blurred ? 'blurOn' : 'blurOff')) + '">' +
        '<rect x="0" y="0" width="120" height="76" rx="10" fill="#EAF2EC"/>' +
        '<circle cx="94" cy="15" r="9" fill="#E2C382" opacity=".5"/>' +
        '<circle cx="60" cy="30" r="14" class="face" fill="#E2C382"/>' +
        '<path d="M30 74c4-16 16-24 30-24s26 8 30 24" class="face" fill="#3A7CA5"/>' +
      '</svg>' +
      '<span class="photo-flag">' + I[blurred ? 'lock' : 'eye'] + '<span>' + bi(blurred ? 'blurOn' : 'blurOff') + '</span></span>' +
    '</div>';
  }

  function statusPill(status) {
    var ic = status === 'approved' ? I.check : (status === 'held' ? I.hold : I.clock);
    return '<span class="status-pill is-' + esc(status) + '">' + ic + '<span>' + bi('st_' + status) + '</span></span>';
  }

  function avatar(name, color, size) {
    return '<span class="avatar' + (size ? ' ' + size : '') + '" style="background:' + esc(color || '#1A3F30') + '">' + esc(initials(name)) + '</span>';
  }

  // ------------------------------------------------------------------ 렌더링 : 머리·탭·발
  function renderHeader() {
    var tenant = state.tenant || {};
    var pack = state.pack || {};
    var tenantName = L({ ko: tenant.name_ko || '', ru: tenant.name_ru || '' });
    var packName = pack.name ? L(pack.name) : '';
    return '<header class="top"><div class="top-in">' +
      '<div class="brand-row">' +
        '<div class="brand-mark">' + brandMark() + '</div>' +
        '<div class="brand-text">' +
          '<h1>착착체크<span class="brand-en">Check</span></h1>' +
          '<p>' + tenantName + (packName ? '<span class="sep">·</span>' + packName : '') + '</p>' +
        '</div>' +
        modePill() +
      '</div>' +
      '<div class="ctrl-row">' +
        '<div class="seg lang-seg" role="group" aria-label="' + esc(tx('langLabel')) + '">' + langButtons() + '</div>' +
        '<div class="pack-box">' +
          '<label class="pack-lab" for="tenantSel">' + bi('academy') + '</label>' +
          '<div class="select-wrap"><select id="tenantSel" class="sel" data-action="tenant" aria-label="' + esc(tx('academy')) + '">' + tenantOptions() + '</select></div>' +
        '</div>' +
      '</div>' +
      '<div class="motto"><b>Not Person, but P·E·R·S·ON</b><span>' + esc(mottoSub()) + '</span></div>' +
    '</div></header>';
  }

  function tenantOptions() {
    return CHOICES.map(function (c) {
      return '<option value="' + esc(c.code) + '"' + (c.code === state.tenantCode ? ' selected' : '') + '>' + esc(La(c.label)) + '</option>';
    }).join('');
  }

  function renderTabs() {
    var pending = state.records.filter(function (r) { return r.status === 'pending'; }).length;
    function tabBtn(id, icon, key, badge) {
      var on = state.tab === id;
      return '<button type="button" role="tab" class="tab' + (on ? ' is-on' : '') + '" data-action="tab" data-tab="' + id + '" aria-selected="' + (on ? 'true' : 'false') + '">' +
        '<span class="tab-ic">' + icon + '</span><span class="tab-tx">' + bi(key) + '</span>' +
        (badge ? '<span class="tab-badge" aria-label="' + esc(tx('f_pending')) + '">' + badge + '</span>' : '') +
      '</button>';
    }
    return '<nav class="tabs" role="tablist" aria-label="' + esc(tx('tabNav')) + '">' +
      tabBtn('teacher', I.pencil, 'tabTeacher', 0) +
      tabBtn('review', I.shield, 'tabReview', pending) +
      tabBtn('parent', I.book, 'tabParent', 0) +
    '</nav>';
  }

  function renderFooter() {
    return '<footer class="foot"><div class="foot-in">' +
      '<span>' + bi('footNote') + '</span>' +
      '<b>Not Person, but P·E·R·S·ON</b>' +
    '</div></footer>';
  }

  function mockNotice() {
    return '<div class="notice" role="note">' +
      '<span class="notice-ic">' + I.info + '</span>' +
      '<div><strong>' + bi('mockNoticeTitle') + '</strong><p>' + bi('mockNoticeBody') + '</p></div>' +
    '</div>';
  }

  function errorBanner() {
    if (!state.error) return '';
    return '<div class="banner-error" role="alert">' + I.info + '<span>' + esc(state.error.message || tx('errGeneric')) + '</span></div>';
  }

  // ------------------------------------------------------------------ 렌더링 : 강사 기록
  function renderTeacherTab() {
    var s = currentStudent();
    var locked = !!(s && s.consent_photo === 0);
    var blurOn = locked ? true : !!state.form.blurRequired;

    var teachers = state.staff.filter(function (u) { return u.role === 'teacher'; });
    if (!teachers.length) teachers = state.staff;
    var teacherOpts = teachers.map(function (u) {
      return '<option value="' + esc(u.id) + '"' + (u.id === state.teacherId ? ' selected' : '') + '>' + esc(u.display_name) + '</option>';
    }).join('');

    var composer =
      '<div class="card composer-card">' +
        '<div class="row between">' +
          '<div class="who"><label class="lab" for="teacherSel">' + bi('author') + '</label>' +
            '<div class="select-wrap small"><select id="teacherSel" class="sel" data-action="teacher" aria-label="' + esc(tx('author')) + '">' + teacherOpts + '</select></div>' +
          '</div>' +
          '<span class="cap">' + esc(studentCountText()) + '</span>' +
        '</div>' +
        '<div class="student-strip" role="group" aria-label="' + esc(tx('studentPick')) + '">' + state.students.map(studentChip).join('') + '</div>' +
        deepLinkRow(s) +
        '<div class="composer">' +
          '<div class="field-grid">' +
            '<div class="field"><label class="lab" for="classDate">' + bi('classDate') + '</label>' +
              '<input id="classDate" class="inp" type="date" data-field="class_date" value="' + esc(state.form.classDate) + '"></div>' +
            '<div class="field"><span class="lab">' + bi('kind') + '</span>' +
              '<div class="seg kind-seg" role="group" aria-label="' + esc(tx('kind')) + '">' + kindBtn('photo') + kindBtn('memo') + kindBtn('voice') + '</div></div>' +
          '</div>' +
          '<div class="field"><label class="lab" for="noteKo">' + bi('noteKo') + '</label>' +
            '<textarea id="noteKo" class="inp ta" data-field="note_ko" rows="3" placeholder="' + esc(tx('noteKoPh')) + '">' + esc(state.form.note_ko) + '</textarea></div>' +
          '<div class="field"><label class="lab" for="noteRu">' + bi('noteRu') + '</label>' +
            '<textarea id="noteRu" class="inp ta" data-field="note_ru" rows="3" placeholder="' + esc(tx('noteRuPh')) + '">' + esc(state.form.note_ru) + '</textarea></div>' +
          '<div class="field"><span class="lab">' + bi('tags') + '</span>' +
            '<div class="tag-row" role="group" aria-label="' + esc(tx('tags')) + '">' + formTagChips() + '</div>' + tagHint() + '</div>' +
          '<div class="safety' + (locked ? ' is-locked' : '') + '">' +
            '<label class="switch"><input type="checkbox" data-action="has-photo"' + (state.form.hasPhoto ? ' checked' : '') + '><span class="switch-ui"></span>' +
              '<span class="switch-tx">' + I.camera + '<span>' + bi('attachPhoto') + '</span></span></label>' +
            '<label class="switch' + (locked ? ' is-disabled' : '') + '" title="' + esc(tx(locked ? 'blurLocked' : 'blurFree')) + '">' +
              '<input type="checkbox" data-action="blur"' + (blurOn ? ' checked' : '') + (locked ? ' disabled' : '') + '><span class="switch-ui"></span>' +
              '<span class="switch-tx">' + I[locked ? 'lock' : 'shield'] + '<span>' + bi('faceBlur') + '</span></span></label>' +
          '</div>' +
          (s ? '<p class="lock-note ' + (locked ? 'is-locked' : 'is-free') + '">' + I[locked ? 'lock' : 'shield'] + '<span>' + bi(locked ? 'blurLocked' : 'blurFree') + '</span></p>' : '') +
          '<div class="actions"><button type="button" class="btn primary" data-action="save-record">' + I.check + '<span>' + bi('save') + '</span></button></div>' +
        '</div>' +
      '</div>';

    var recents = state.records.slice(0, 12).map(teacherRecordRow).join('');
    return '<section class="view">' +
      '<div class="page-head"><h2>' + bi('tabTeacher') + '</h2><p>' + bi('teacherHint') + '</p></div>' +
      composer +
      '<div class="sec-head"><h3>' + bi('recentRecords') + '</h3><span class="cap">' + state.records.length + '</span></div>' +
      '<div class="rec-list">' + (recents || '<div class="card empty"><p>' + bi('noRecords') + '</p></div>') + '</div>' +
    '</section>';
  }

  function studentCountText() {
    var n = state.students.length;
    return state.lang === 'ru' ? (n + ' ' + tx('studentsUnit')) : (n + tx('studentsUnit'));
  }

  function studentChip(s) {
    var on = s.id === state.selectedStudentId;
    var ok = s.consent_photo === 1;
    var title = tx(ok ? 'consentYes' : 'consentNo');
    return '<button type="button" class="stu-chip' + (on ? ' is-on' : '') + '" data-action="pick-student" data-id="' + esc(s.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
      avatar(s.display_name, groupColor(s.stage_id), 'sm') +
      '<span class="stu-tx"><b>' + esc(s.display_name) + '</b><span class="stu-sub">' + esc(stageLabelShort(s.stage_id)) + '</span></span>' +
      '<span class="consent-dot ' + (ok ? 'is-ok' : 'is-no') + '" title="' + esc(title) + '">' + I[ok ? 'camera' : 'lock'] + '</span>' +
    '</button>';
  }

  function deepLinkRow(s) {
    if (!s) return '';
    if (s.sd) {
      var url = 'https://ejgjd.com/?sd=' + encodeURIComponent(s.sd);
      return '<div class="deep"><a class="deep-link" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' +
        I.external + '<span>ejgjd.com · ' + bi('deepLink') + '</span><code>/?sd=' + esc(s.sd) + '</code></a>' +
        '<span class="cap">' + esc(s.display_name) + '</span></div>';
    }
    return '<div class="deep is-empty"><span class="deep-none">' + I.link + '<span>' + bi('deepNone') + '</span></span></div>';
  }

  function kindBtn(k) {
    var on = state.form.kind === k;
    return '<button type="button" class="kind-btn' + (on ? ' is-on' : '') + '" data-action="kind" data-kind="' + k + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
      I[KIND_ICON[k]] + '<span>' + esc(tx('k_' + k)) + '</span></button>';
  }

  function formTagChips() {
    return TAGS.map(function (t) {
      var on = state.form.tags.indexOf(t.id) !== -1;
      return '<button type="button" class="tag-chip' + (on ? ' is-on' : '') + '" data-action="tag" data-tag="' + esc(t.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '" title="' + esc(La(t.label)) + '">' +
        '<b class="tag-letter">' + esc(t.letter) + '</b><span>' + esc(Ls(t.label)) + '</span></button>';
    }).join('');
  }

  function tagHint() {
    if (!state.form.tags.length) return '';
    var first = null;
    for (var i = 0; i < TAGS.length; i++) {
      if (state.form.tags.indexOf(TAGS[i].id) !== -1) { first = TAGS[i]; break; }
    }
    if (!first) return '';
    return '<p class="tag-hint">' + I.spark + '<span>' + L(first.sentence) + '</span></p>';
  }

  function teacherRecordRow(r) {
    return '<article class="rec-row">' +
      '<div class="rec-top">' +
        '<div class="rec-who">' + avatar(r.student_name, groupColor(r.stage_id), 'sm') +
          '<b>' + esc(r.student_name) + '</b><span class="stage-badge">' + esc(stageLabelShort(r.stage_id)) + '</span></div>' +
        statusPill(r.status) +
      '</div>' +
      '<div class="rec-meta"><span>' + esc(r.class_date) + '</span><span class="dot">·</span><span>' + esc(r.author_name) + '</span>' +
        '<span class="dot">·</span><span class="rec-kind">' + I[KIND_ICON[r.kind] || 'note'] + esc(tx('k_' + r.kind)) + '</span></div>' +
      '<div class="rec-note">' + noteHtml(r) + '</div>' +
      (r.has_photo ? photoThumb(r) : '') +
      '<div class="rec-foot"><div class="tag-row sm">' + tagChips(r.tags, true) + '</div>' +
        (r.consent_photo === 0 ? '<span class="lock-pill is-locked">' + I.lock + '<span>' + bi('blurLockedShort') + '</span></span>' : '') +
      '</div>' +
      (r.review_note ? '<p class="review-note">' + I.note + '<span>' + esc(r.review_note) + '</span></p>' : '') +
    '</article>';
  }

  // ------------------------------------------------------------------ 렌더링 : 원장 검수
  function reviewCounts() {
    var c = { all: state.records.length, pending: 0, approved: 0, held: 0 };
    state.records.forEach(function (r) { if (c[r.status] !== undefined) c[r.status]++; });
    return c;
  }

  function statTile(key, n) {
    return '<div class="stat is-' + key + '"><strong>' + n + '</strong><span>' + bi('f_' + key) + '</span></div>';
  }

  function renderReviewTab() {
    var c = reviewCounts();
    var filters = ['all', 'pending', 'approved', 'held'];
    var filterHtml = filters.map(function (f) {
      return '<button type="button" class="fchip' + (state.reviewFilter === f ? ' is-on' : '') + '" data-action="filter" data-filter="' + f + '" aria-pressed="' + (state.reviewFilter === f ? 'true' : 'false') + '">' +
        bi('f_' + f) + '<span class="fcount">' + c[f] + '</span></button>';
    }).join('');

    var list = state.records.filter(function (r) { return state.reviewFilter === 'all' || r.status === state.reviewFilter; });
    var cards = list.map(reviewCard).join('');

    return '<section class="view">' +
      '<div class="page-head"><h2>' + bi('tabReview') + '</h2><p>' + bi('reviewHint') + '</p></div>' +
      '<div class="stats">' + statTile('all', c.all) + statTile('pending', c.pending) + statTile('approved', c.approved) + statTile('held', c.held) + '</div>' +
      '<div class="filter-row" role="group" aria-label="' + esc(tx('f_all')) + '">' + filterHtml + '</div>' +
      '<div class="review-list">' + (cards || '<div class="card empty"><p>' + bi('noRecords') + '</p></div>') + '</div>' +
    '</section>';
  }

  function reviewCard(r) {
    var locked = r.consent_photo === 0;
    var canApprove = r.status !== 'approved';
    var canHold = r.status !== 'held';
    var noteVal = state.reviewNotes[r.id] !== undefined ? state.reviewNotes[r.id] : '';
    return '<article class="card review-card">' +
      '<div class="rev-top">' +
        '<div class="rev-who">' + avatar(r.student_name, groupColor(r.stage_id)) +
          '<div><b>' + esc(r.student_name) + '</b><div class="rev-sub">' + stageLabelHtml(r.stage_id) +
            '<span class="dot">·</span>' + esc(r.class_date) + '<span class="dot">·</span>' + esc(r.author_name) + '</div></div>' +
        '</div>' +
        statusPill(r.status) +
      '</div>' +
      '<div class="rev-body">' + noteHtml(r) + '</div>' +
      (r.has_photo ? photoThumb(r) : '') +
      '<div class="rev-tags"><div class="tag-row sm">' + tagChips(r.tags, true) + '</div></div>' +
      '<div class="rev-safety">' +
        (r.has_photo ? (locked
          ? '<span class="lock-pill is-locked">' + I.lock + '<span>' + bi('blurLockedShort') + '</span></span>'
          : '<span class="lock-pill ' + (r.blur_required ? 'is-ok' : 'is-off') + '">' + I[r.blur_required ? 'shield' : 'eye'] + '<span>' + bi(r.blur_required ? 'blurOn' : 'blurOff') + '</span></span>') : '') +
        '<span class="lock-pill ' + (locked ? 'is-consent-no' : 'is-consent-ok') + '">' + I.camera + '<span>' + bi(locked ? 'consentNo' : 'consentYes') + '</span></span>' +
      '</div>' +
      (r.review_note ? '<p class="review-note">' + I.note + '<span>' + esc(r.review_note) + '</span></p>' : '') +
      (r.reviewed_by_name || r.reviewed_at ? '<p class="rev-by">' + I.check + '<span>' + esc(r.reviewed_by_name || '') + (r.reviewed_at ? ' · ' + esc(fmtDateTime(r.reviewed_at)) : '') + '</span></p>' : '') +
      '<div class="rev-actions">' +
        '<textarea class="inp ta sm" data-field="review_note" data-record-id="' + esc(r.id) + '" rows="2" placeholder="' + esc(tx('reviewNotePh')) + '" aria-label="' + esc(tx('reviewNotePh')) + '">' + esc(noteVal) + '</textarea>' +
        '<div class="rev-btns">' +
          (canApprove ? '<button type="button" class="btn primary sm" data-action="review" data-decision="approve" data-record="' + esc(r.id) + '">' + I.check + '<span>' + bi(r.status === 'held' ? 'reapprove' : 'approve') + '</span></button>' : '') +
          (canHold ? '<button type="button" class="btn ghost sm" data-action="review" data-decision="hold" data-record="' + esc(r.id) + '">' + I.hold + '<span>' + bi(r.status === 'approved' ? 'holdBack' : 'hold') + '</span></button>' : '') +
        '</div>' +
      '</div>' +
    '</article>';
  }

  // ------------------------------------------------------------------ 렌더링 : 학부모 리포트
  function currentShareToken(s) {
    if (!s) return '';
    if (state.mode === 'mock') return 'demo-' + s.student_code;
    if (state.issuedTokens && state.issuedTokens[s.id]) return state.issuedTokens[s.id];
    return String(state.parentTokenDraft || '').trim();
  }

  function shareBox(s) {
    var token = currentShareToken(s);
    var link = token ? buildLink(state.tenantCode, token) : '';
    var html = '<div class="share-box">' +
      '<div class="share-top"><span class="lab">' + bi('shareLink') + '</span>' +
      '<span class="share-tag">' + bi(state.mode === 'mock' ? 'shareDemoTag' : 'shareLiveTag') + '</span></div>';
    if (state.mode === 'live' && !(state.issuedTokens && state.issuedTokens[s.id])) {
      html += '<div class="field"><input class="inp" type="text" data-field="token" value="' + esc(state.parentTokenDraft || '') + '" placeholder="' + esc(tx('tokenPh')) + '" autocomplete="off" spellcheck="false"></div>';
    }
    if (link) {
      html += '<div class="link-row"><code class="link-text">' + esc(link) + '</code>' +
        '<button type="button" class="icon-btn" data-action="copy-link" aria-label="' + esc(tx('copy')) + '" title="' + esc(tx('copy')) + '">' + I.copy + '</button>' +
        '<a class="icon-btn" href="' + esc(link) + '" target="_blank" rel="noopener noreferrer" aria-label="' + esc(tx('open')) + '" title="' + esc(tx('open')) + '">' + I.external + '</a></div>';
    } else {
      html += '<p class="cap">' + bi('shareEmpty') + '</p>';
    }
    html += '</div>';
    return html;
  }

  function parentChip(s) {
    var on = s.id === state.parentStudentId;
    return '<button type="button" class="stu-chip' + (on ? ' is-on' : '') + '" data-action="pick-parent-student" data-id="' + esc(s.id) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
      avatar(s.display_name, groupColor(s.stage_id), 'sm') +
      '<span class="stu-tx"><b>' + esc(s.display_name) + '</b><span class="stu-sub">' + esc(stageLabelShort(s.stage_id)) + ' · ' + (s.approved_count || 0) + '</span></span>' +
    '</button>';
  }

  function buildPreview(studentId) {
    var s = studentById(studentId);
    if (!s) return null;
    var recs = state.records.filter(function (r) { return r.student_id === studentId && r.status === 'approved'; })
      .map(function (r) {
        return { id: r.id, class_date: r.class_date, kind: r.kind, note_ko: r.note_ko, note_ru: r.note_ru, tags: r.tags, has_photo: r.has_photo, blur_required: r.blur_required };
      });
    return {
      tenant: state.tenant,
      pack: state.pack,
      student: { display_name: s.display_name, stage_id: s.stage_id },
      records: recs
    };
  }

  function renderParentTab() {
    var s = currentParentStudent();
    var preview = s ? buildPreview(s.id) : null;
    return '<section class="view">' +
      '<div class="page-head"><h2>' + bi('tabParent') + '</h2><p>' + bi('parentHint') + '</p></div>' +
      '<div class="student-strip p-strip" role="group" aria-label="' + esc(tx('studentPick')) + '">' + state.students.map(parentChip).join('') + '</div>' +
      (s ? shareBox(s) : '') +
      '<p class="preview-cap">' + bi('parentPreviewNote') + '</p>' +
      (preview ? renderParentReport(preview) : '<div class="card empty"><p>' + bi('parentEmpty') + '</p></div>') +
    '</section>';
  }

  function renderParentReport(pv) {
    var tenant = pv.tenant || {};
    var pack = pv.pack || state.pack || {};
    var student = pv.student || {};
    var st = stageOf(student.stage_id, pack);
    var recs = pv.records || [];
    var cards = recs.map(parentCard).join('');
    return '<div class="report">' +
      '<div class="report-head">' +
        '<div class="report-brand"><span class="brand-mark sm">' + brandMark() + '</span>' +
          '<div><b>' + L({ ko: tenant.name_ko || '', ru: tenant.name_ru || '' }) + '</b><span class="cap">' + bi('parentReportTag') + '</span></div></div>' +
        '<div class="report-stu">' + avatar(student.display_name, st.group ? st.group.color : '#1A3F30', 'lg') +
          '<div><h3>' + esc(student.display_name || '') + '</h3>' +
          '<p>' + (st.stage ? L(st.stage.label) : '') + (st.group ? ' · ' + L(st.group.label) : '') + '</p></div></div>' +
      '</div>' +
      (recs.length
        ? '<div class="report-list">' + cards + '</div>'
        : '<div class="card empty"><span class="empty-ic">' + I.book + '</span><p>' + bi('parentEmpty') + '</p></div>') +
      '<p class="report-foot">' + I.shield + '<span>' + bi('parentApprovedOnly') + '</span></p>' +
    '</div>';
  }

  function parentCard(r) {
    return '<article class="pcard">' +
      '<div class="pcard-top"><span class="pdate">' + esc(r.class_date) + '</span>' +
        '<span class="kind-pill">' + I[KIND_ICON[r.kind] || 'note'] + '<span>' + bi('k_' + r.kind) + '</span></span></div>' +
      noteHtml(r) +
      (r.has_photo ? photoThumb(r) : '') +
      '<div class="tag-row sm">' + tagChips(r.tags, true) + '</div>' +
    '</article>';
  }

  // ------------------------------------------------------------------ 렌더링 : 학부모 열람 전용 화면 (?p=)
  function renderParentPage() {
    var tenant = state.parentView ? state.parentView.tenant : null;
    var titleHtml = tenant ? L({ ko: tenant.name_ko || '', ru: tenant.name_ru || '' }) : '착착체크';
    var header = '<header class="top parent-top"><div class="top-in">' +
      '<div class="brand-row">' +
        '<div class="brand-mark">' + brandMark() + '</div>' +
        '<div class="brand-text"><h1>' + titleHtml + '</h1><p>' + bi('parentPageSub') + '</p></div>' +
        modePill() +
      '</div>' +
      '<div class="ctrl-row"><div class="seg lang-seg" role="group" aria-label="' + esc(tx('langLabel')) + '">' + langButtons() + '</div></div>' +
      '<div class="motto"><b>Not Person, but P·E·R·S·ON</b><span>' + esc(mottoSub()) + '</span></div>' +
    '</div></header>';

    var body;
    if (state.loading) {
      body = '<div class="loading">' + bi('loading') + '</div>';
    } else if (state.parentView) {
      body = renderParentReport(state.parentView);
    } else {
      body = '<div class="card empty"><span class="empty-ic">' + I.lock + '</span><p>' + bi('invalidLink') + '</p></div>';
    }

    var brand = tenant && tenant.brand ? tenant.brand : {};
    var footTx = state.lang === 'ru' ? (brand.footer_ru || brand.footer_ko || '') : (brand.footer_ko || brand.footer_ru || '');
    var footer = '<footer class="foot"><div class="foot-in">' +
      (footTx ? '<span>' + esc(footTx) + '</span>' : '') +
      '<b>착착체크 · Not Person, but P·E·R·S·ON</b>' +
    '</div></footer>';

    return '<div class="app parent-app">' + header + '<main class="wrap">' + body + '</main>' + footer + '</div>';
  }

  // ------------------------------------------------------------------ 렌더링 : 최상위
  function render() {
    var root = document.getElementById('app');
    if (!root) return;
    var html;
    if (state.parentToken) {
      html = renderParentPage();
      document.title = '착착체크 · ' + tx('parentPageSub');
    } else if (state.loading || !state.tenant) {
      if (!state.loading && state.error) {
        html = '<div class="app"><div class="boot">' + brandMark() +
          '<span>' + esc(state.error.message || tx('errGeneric')) + '</span>' +
          '<a class="btn ghost sm" href="?b=ark">사랑의 방주 · ark</a>' +
        '</div></div>';
      } else {
        html = '<div class="app"><div class="boot">' + brandMark() + '<span>' + bi('loading') + '</span></div></div>';
      }
      document.title = '착착체크 (Check) · jagijudo.com/check';
    } else {
      html = '<div class="app">' + renderHeader() + renderTabs() +
        '<main class="wrap">' +
          (state.mode === 'mock' ? mockNotice() : '') +
          errorBanner() +
          (state.tab === 'review' ? renderReviewTab() : (state.tab === 'parent' ? renderParentTab() : renderTeacherTab())) +
        '</main>' +
        renderFooter() +
        (state.toast ? '<div class="toast" role="status">' + esc(state.toast) + '</div>' : '') +
      '</div>';
    }
    root.innerHTML = html;
  }

  // ------------------------------------------------------------------ 동작
  function toast(msg) {
    state.toast = msg || '';
    render();
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { state.toast = ''; render(); }, 2600);
  }

  function fallbackCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var okFlag = !!(document.execCommand && document.execCommand('copy'));
      document.body.removeChild(ta);
      return okFlag;
    } catch (e) {
      return false;
    }
  }

  function copyLink(link) {
    if (!link) { toast(tx('copyFail')); return; }
    var done = function (okFlag) { toast(okFlag ? tx('copied') : tx('copyFail')); };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(link).then(function () { done(true); }, function () { done(fallbackCopy(link)); });
        return;
      }
    } catch (e) {}
    done(fallbackCopy(link));
  }

  function resetFormAfterSave() {
    state.form.note_ko = '';
    state.form.note_ru = '';
    state.form.tags = [];
    state.form.hasPhoto = false;
    syncFormWithStudent();
    render();
  }

  function saveRecord() {
    var s = currentStudent();
    if (!s) { toast(tx('errPickStudent')); return; }
    var noteKo = String(state.form.note_ko || '').trim();
    var noteRu = String(state.form.note_ru || '').trim();
    if (!noteKo && !noteRu) { toast(tx('errEmptyNote')); return; }
    var locked = s.consent_photo === 0;
    var blur = locked ? 1 : (state.form.blurRequired ? 1 : 0);
    var payload = {
      code: state.tenantCode,
      student_id: s.id,
      author_id: state.teacherId,
      class_date: state.form.classDate || todayISO(),
      kind: state.form.kind,
      note_ko: noteKo,
      note_ru: noteRu,
      tags: state.form.tags.slice(),
      has_photo: state.form.hasPhoto ? 1 : 0,
      blur_required: blur
    };

    if (state.mode === 'mock') {
      localSeq++;
      var raw = {
        id: 'rec_local_' + localSeq + '_' + Date.now().toString(36),
        tenant_id: state.tenantCode,
        student_id: s.id,
        author_id: state.teacherId,
        class_date: payload.class_date,
        kind: payload.kind,
        note_ko: noteKo,
        note_ru: noteRu,
        tags: payload.tags,
        has_photo: payload.has_photo,
        blur_required: payload.blur_required,
        status: 'pending',
        review_note: null,
        reviewed_by: null,
        reviewed_at: null,
        created_at: nowLocal()
      };
      state.records.push(raw);
      state.records = normalizeRecords(state.records);
      attachCounts();
      resetFormAfterSave();
      toast(tx('saved'));
      return;
    }

    postJson('/api/check/records', payload).then(function (r) {
      if (r.error) { toast(r.error); return; }
      return refreshRecords().then(function () {
        resetFormAfterSave();
        toast(tx('saved'));
      });
    });
  }

  function submitReview(recordId, decision) {
    var rec = recordById(recordId);
    if (!rec) return;
    var note = String(state.reviewNotes[recordId] || '').trim();
    var approve = decision === 'approve';

    if (state.mode === 'mock') {
      var s = studentById(rec.student_id);
      if (approve && s && s.consent_photo === 0 && rec.blur_required === 0) { toast(tx('errBlurLocked')); return; }
      if ((approve && rec.status === 'approved') || (!approve && rec.status === 'held')) { toast(tx('errAlreadyReviewed')); return; }
      rec.status = approve ? 'approved' : 'held';
      rec.review_note = note ? note : (approve ? null : rec.review_note);
      rec.reviewed_by = state.reviewerId;
      var rv = staffById(state.reviewerId);
      rec.reviewed_by_name = rv ? rv.display_name : null;
      rec.reviewed_at = nowLocal();
      delete state.reviewNotes[recordId];
      attachCounts();
      toast(approve ? tx('approvedToast') : tx('heldToast'));
      return;
    }

    if (!state.reviewerId) { toast(tx('errGeneric')); return; }
    postJson('/api/check/review', {
      code: state.tenantCode,
      record_id: recordId,
      reviewer_id: state.reviewerId,
      action: approve ? 'approve' : 'hold',
      note: note
    }).then(function (r) {
      if (r.error) { toast(r.error); return; }
      delete state.reviewNotes[recordId];
      return refreshRecords().then(function () {
        toast(approve ? tx('approvedToast') : tx('heldToast'));
      });
    });
  }

  function onClick(e) {
    var el = e && e.target && e.target.closest ? e.target.closest('[data-action]') : null;
    if (!el) return;
    var action = el.getAttribute('data-action');

    if (action === 'lang') {
      state.lang = el.getAttribute('data-lang') || 'ko';
      saveLang();
      updateUrl();
      render();
      return;
    }
    if (action === 'tab') {
      state.tab = el.getAttribute('data-tab') || 'teacher';
      updateUrl();
      render();
      return;
    }
    if (action === 'pick-student') {
      state.selectedStudentId = el.getAttribute('data-id');
      syncFormWithStudent();
      render();
      return;
    }
    if (action === 'pick-parent-student') {
      state.parentStudentId = el.getAttribute('data-id');
      state.parentTokenDraft = '';
      render();
      return;
    }
    if (action === 'kind') {
      state.form.kind = el.getAttribute('data-kind') || 'memo';
      if (state.form.kind === 'photo') state.form.hasPhoto = true;
      render();
      return;
    }
    if (action === 'tag') {
      var tag = el.getAttribute('data-tag');
      var i = state.form.tags.indexOf(tag);
      if (i === -1) state.form.tags.push(tag); else state.form.tags.splice(i, 1);
      render();
      return;
    }
    if (action === 'save-record') { saveRecord(); return; }
    if (action === 'review') {
      submitReview(el.getAttribute('data-record'), el.getAttribute('data-decision'));
      return;
    }
    if (action === 'filter') {
      state.reviewFilter = el.getAttribute('data-filter') || 'all';
      render();
      return;
    }
    if (action === 'copy-link') {
      var s = currentParentStudent();
      var token = currentShareToken(s);
      copyLink(token ? buildLink(state.tenantCode, token) : '');
      return;
    }
  }

  function onChange(e) {
    var el = e && e.target;
    if (!el || !el.getAttribute) return;
    var action = el.getAttribute('data-action');
    if (action === 'tenant') {
      var code = el.value || 'ark';
      state.tenantCode = code;
      updateUrl();
      loadAll(code);
      return;
    }
    if (action === 'teacher') { state.teacherId = el.value; render(); return; }
    if (action === 'has-photo') { state.form.hasPhoto = !!el.checked; render(); return; }
    if (action === 'blur') {
      var s = currentStudent();
      if (s && s.consent_photo === 0) { state.form.blurRequired = true; render(); return; }
      state.form.blurRequired = !!el.checked;
      render();
      return;
    }
    if (el.getAttribute('data-field') === 'token') {
      state.parentTokenDraft = el.value || '';
      render();
      return;
    }
  }

  function onInput(e) {
    var el = e && e.target;
    if (!el || !el.getAttribute) return;
    var field = el.getAttribute('data-field');
    if (field === 'note_ko') { state.form.note_ko = el.value; return; }
    if (field === 'note_ru') { state.form.note_ru = el.value; return; }
    if (field === 'class_date') { state.form.classDate = el.value; return; }
    if (field === 'review_note') {
      var rid = el.getAttribute('data-record-id');
      if (rid) state.reviewNotes[rid] = el.value;
      return;
    }
    if (field === 'token') { state.parentTokenDraft = el.value; return; }
  }

  // ------------------------------------------------------------------ 시작
  function boot() {
    readLang();
    var q = new URLSearchParams(location.search || '');
    var token = q.get('p') || q.get('token');
    if (token) {
      state.parentToken = token;
      document.addEventListener('click', onClick);
      document.addEventListener('change', onChange);
      loadParent(token);
      return;
    }
    var tab = q.get('tab');
    if (tab === 'teacher' || tab === 'review' || tab === 'parent') state.tab = tab;
    var code = q.get('b') || q.get('tenant');
    if (!code && /^ark\./i.test(location.hostname || '')) code = 'ark';
    if (!code) code = 'ark';
    document.addEventListener('click', onClick);
    document.addEventListener('change', onChange);
    document.addEventListener('input', onInput);
    loadAll(code);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
