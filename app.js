(() => {
  'use strict';

  const STORAGE_KEY = 'yosakoi_events_v1';

  const PREFS = [
    '北海道','青森県','岩手県','宮城県','秋田県','山形県','福島県',
    '茨城県','栃木県','群馬県','埼玉県','千葉県','東京都','神奈川県',
    '新潟県','富山県','石川県','福井県','山梨県','長野県',
    '岐阜県','静岡県','愛知県','三重県',
    '滋賀県','京都府','大阪府','兵庫県','奈良県','和歌山県',
    '鳥取県','島根県','岡山県','広島県','山口県',
    '徳島県','香川県','愛媛県','高知県',
    '福岡県','佐賀県','長崎県','熊本県','大分県','宮崎県','鹿児島県',
    '沖縄県'
  ];

  // ===== DOM =====
  const $ = (sel) => document.querySelector(sel);

  const prefSelect = $('#prefSelect');

  const views = {
    list: $('#view-list'),
    add: $('#view-add'),
    map: $('#view-map'),
    io: $('#view-io'),
  };

  const navButtons = Array.from(document.querySelectorAll('.nav-btn'));

  // List controls
  const qInput = $('#qInput');
  const rangeSelect = $('#rangeSelect');
  const statusFilter = $('#statusFilter');
  const sortSelect = $('#sortSelect');
  const btnClearQuery = $('#btnClearQuery');
  const btnAddSample = $('#btnAddSample');
  const listMeta = $('#listMeta');
  const eventList = $('#eventList');
  const emptyState = $('#emptyState');

  // Form controls
  const formTitle = $('#formTitle');
  const eventForm = $('#eventForm');
  const eventId = $('#eventId');
  const nameInput = $('#nameInput');
  const teamInput = $('#teamInput');
  const dateInput = $('#dateInput');
  const timeInput = $('#timeInput');
  const venueInput = $('#venueInput');
  const stationInput = $('#stationInput');
  const statusInput = $('#statusInput');
  const memoInput = $('#memoInput');
  const prefInput = $('#prefInput');
  const btnCancelEdit = $('#btnCancelEdit');

  // Map view
  const mapEventSelect = $('#mapEventSelect');
  const mapFrame = $('#mapFrame');
  const mapNote = $('#mapNote');

  // IO view
  const btnExportJson = $('#btnExportJson');
  const btnExportCsv = $('#btnExportCsv');
  const importFile = $('#importFile');
  const btnImportJson = $('#btnImportJson');
  const replaceOnImport = $('#replaceOnImport');
  const btnWipe = $('#btnWipe');
  const ioMsg = $('#ioMsg');

  // Sheet (map from card)
  const sheet = $('#sheet');
  const sheetClose = $('#sheetClose');
  const sheetX = $('#sheetX');
  const sheetTitle = $('#sheetTitle');
  const sheetMap = $('#sheetMap');
  const sheetNote = $('#sheetNote');

  // ===== STATE =====
  let state = {
    currentView: 'list',
    currentPref: '東京都',
    events: [],
  };

  // ===== INIT =====
  init();

  function init() {
    hydrate();
    buildPrefSelect(prefSelect);
    buildPrefSelect(prefInput);

    // 初期都道府県（保存があればそれ優先）
    const savedPref = loadUiPref();
    if (savedPref && PREFS.includes(savedPref)) state.currentPref = savedPref;

    prefSelect.value = state.currentPref;
    prefInput.value = state.currentPref;

    // Events
    wireNavigation();
    wireListControls();
    wireForm();
    wireMapView();
    wireIO();
    wireSheet();

    // 初回描画
    goView('list');
    renderAll();
  }

  // ===== UI PREF =====
  function loadUiPref() {
    try {
      const v = localStorage.getItem('yosakoi_ui_pref');
      return v || null;
    } catch {
      return null;
    }
  }
  function saveUiPref(pref) {
    try {
      localStorage.setItem('yosakoi_ui_pref', pref);
    } catch {
      // 何もしない（環境依存）
    }
  }

  // ===== STORAGE =====
  function hydrate() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        state.events = [];
        return;
      }
      const data = JSON.parse(raw);
      if (Array.isArray(data)) {
        state.events = data.map(normalizeEvent).filter(Boolean);
      } else {
        state.events = [];
      }
    } catch {
      state.events = [];
    }
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.events));
    } catch {
      // 端末環境で保存不可の場合もあるので無言で
    }
  }

  // ===== NAV =====
  function wireNavigation() {
    navButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        const view = btn.dataset.view;
        goView(view);
      });
    });

    prefSelect.addEventListener('change', () => {
      state.currentPref = prefSelect.value;
      prefInput.value = state.currentPref;
      saveUiPref(state.currentPref);
      renderAll();
    });
  }

  function goView(viewName) {
    state.currentView = viewName;

    Object.entries(views).forEach(([k, el]) => {
      el.classList.toggle('is-active', k === viewName);
    });

    navButtons.forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.view === viewName);
    });

    // view ごとの軽い更新
    if (viewName === 'add') {
      // 追加画面へ移動時はprefを同期
      prefInput.value = state.currentPref;
    }
    if (viewName === 'map') {
      rebuildMapSelect();
      renderMapFromSelection();
    }
  }

  // ===== PREF SELECT BUILD =====
  function buildPrefSelect(selectEl) {
    selectEl.innerHTML = '';
    PREFS.forEach(p => {
      const opt = document.createElement('option');
      opt.value = p;
      opt.textContent = p;
      selectEl.appendChild(opt);
    });
  }

  // ===== LIST =====
  function wireListControls() {
    const rerender = () => renderList();

    qInput.addEventListener('input', rerender);
    rangeSelect.addEventListener('change', rerender);
    statusFilter.addEventListener('change', rerender);
    sortSelect.addEventListener('change', rerender);

    btnClearQuery.addEventListener('click', () => {
      qInput.value = '';
      rangeSelect.value = 'all';
      statusFilter.value = 'all';
      sortSelect.value = 'datetimeAsc';
      renderList();
    });

    btnAddSample.addEventListener('click', () => {
      const sample = {
        id: uid(),
        prefecture: '愛知県',
        name: 'にっぽんど真ん中まつり',
        team: 'サンプルチーム',
        date: isoTodayPlus(10),
        time: '18:00',
        venue: 'オアシス21',
        station: '栄駅',
        status: '予定',
        memo: 'サンプルです。編集・削除・地図表示を試せます。',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      state.events.push(sample);
      persist();
      renderAll();
    });
  }

  function renderAll() {
    renderList();
    rebuildMapSelect();
    if (state.currentView === 'map') renderMapFromSelection();
  }

  function getVisibleEvents() {
    const pref = state.currentPref;
    const q = (qInput.value || '').trim().toLowerCase();
    const range = rangeSelect.value;
    const sf = statusFilter.value;
    const sort = sortSelect.value;

    let items = state.events.slice();

    // 都道府県フィルタ
    items = items.filter(e => (e.prefecture || '') === pref);

    // 検索
    if (q) {
      items = items.filter(e => {
        const hay = `${e.name} ${e.team} ${e.venue} ${e.station} ${e.memo}`.toLowerCase();
        return hay.includes(q);
      });
    }

    // 状態
    if (sf !== 'all') {
      items = items.filter(e => e.status === sf);
    }

    // 期間
    items = filterByRange(items, range);

    // 並び
    items = sortEvents(items, sort);

    return items;
  }

  function renderList() {
    const items = getVisibleEvents();
    const total = state.events.filter(e => e.prefecture === state.currentPref).length;

    listMeta.textContent = `表示：${items.length}件 / ${state.currentPref} 全体：${total}件`;

    eventList.innerHTML = '';
    emptyState.classList.toggle('is-hidden', total !== 0);

    if (items.length === 0) {
      if (total === 0) return;
      const p = document.createElement('div');
      p.className = 'empty';
      p.innerHTML = `<div class="empty-title">条件に一致するイベントがありません</div>
                     <div class="empty-text">検索や絞り込みを調整してください。</div>`;
      eventList.appendChild(p);
      return;
    }

    for (const e of items) {
      eventList.appendChild(buildCard(e));
    }
  }

  function buildCard(e) {
    const card = document.createElement('div');
    card.className = 'card';

    const dtLabel = formatDateJP(e.date);
    const weekday = formatWeekdayJP(e.date);
    const time = (e.time || '').slice(0,5);

    const statusBadgeClass =
      e.status === '確定' ? 'primary' :
      e.status === '中止' ? 'danger' : '';

    card.innerHTML = `
      <div class="card-top">
        <div>
          <div class="card-title">${escapeHtml(e.name)}</div>
          <div class="card-sub">${escapeHtml(dtLabel)}（${escapeHtml(weekday)}） ${escapeHtml(time)} / ${escapeHtml(e.team)}</div>
        </div>
        <div class="badges">
          <span class="badge ${statusBadgeClass}">${escapeHtml(e.status)}</span>
          <span class="badge">${escapeHtml(e.prefecture)}</span>
        </div>
      </div>

      <div class="card-body">
        <div class="kv"><div class="k">会場</div><div class="v">${escapeHtml(e.venue)}</div></div>
        <div class="kv"><div class="k">最寄り</div><div class="v">${escapeHtml(e.station)}</div></div>
        ${e.memo ? `<div class="kv"><div class="k">メモ</div><div class="v">${escapeHtml(e.memo)}</div></div>` : ``}
      </div>

      <div class="card-actions">
        <button class="btn" type="button" data-act="map">地図</button>
        <button class="btn" type="button" data-act="edit">編集</button>
        <button class="btn danger" type="button" data-act="del">削除</button>
      </div>
    `;

    card.querySelector('[data-act="map"]').addEventListener('click', () => openSheetMap(e));
    card.querySelector('[data-act="edit"]').addEventListener('click', () => startEdit(e.id));
    card.querySelector('[data-act="del"]').addEventListener('click', () => deleteEvent(e.id));

    return card;
  }

  // ===== FORM (ADD/EDIT) =====
  function wireForm() {
    btnCancelEdit.addEventListener('click', () => {
      resetForm();
      goView('list');
    });

    prefInput.addEventListener('change', () => {
      // 追加/編集のイベント都道府県も変更可能
    });

    eventForm.addEventListener('submit', (ev) => {
      ev.preventDefault();

      // HTML5 required の簡易チェック
      if (!eventForm.checkValidity()) {
        // iOS/Androidでもわかるように、強制表示
        eventForm.reportValidity();
        return;
      }

      const isEdit = !!eventId.value;
      const nowIso = new Date().toISOString();

      const payload = {
        id: isEdit ? eventId.value : uid(),
        prefecture: prefInput.value || state.currentPref,
        name: nameInput.value.trim(),
        team: teamInput.value.trim(),
        date: dateInput.value,
        time: timeInput.value,
        venue: venueInput.value.trim(),
        station: stationInput.value.trim(),
        status: statusInput.value,
        memo: memoInput.value.trim(),
        createdAt: isEdit ? (findEventById(eventId.value)?.createdAt || nowIso) : nowIso,
        updatedAt: nowIso
      };

      const normalized = normalizeEvent(payload);
      if (!normalized) return;

      if (isEdit) {
        const idx = state.events.findIndex(x => x.id === normalized.id);
        if (idx >= 0) state.events[idx] = normalized;
      } else {
        state.events.push(normalized);
      }

      persist();
      resetForm();

      // 保存後は一覧へ
      // ただし、追加したイベントの都道府県にヘッダーを合わせると分かりやすいので同期
      state.currentPref = normalized.prefecture;
      prefSelect.value = state.currentPref;
      saveUiPref(state.currentPref);

      goView('list');
      renderAll();
    });
  }

  function resetForm() {
    eventId.value = '';
    formTitle.textContent = 'イベント追加';
    eventForm.reset();
    prefInput.value = state.currentPref;
    statusInput.value = '予定';
  }

  function startEdit(id) {
    const e = findEventById(id);
    if (!e) return;

    formTitle.textContent = 'イベント編集';
    eventId.value = e.id;

    nameInput.value = e.name || '';
    teamInput.value = e.team || '';
    dateInput.value = e.date || '';
    timeInput.value = e.time || '';
    venueInput.value = e.venue || '';
    stationInput.value = e.station || '';
    statusInput.value = e.status || '予定';
    memoInput.value = e.memo || '';
    prefInput.value = e.prefecture || state.currentPref;

    goView('add');
  }

  function deleteEvent(id) {
    const e = findEventById(id);
    if (!e) return;

    const ok = confirm(`削除しますか？\n\n${e.name}\n${formatDateJP(e.date)} ${e.time}\n${e.venue} / ${e.station}`);
    if (!ok) return;

    state.events = state.events.filter(x => x.id !== id);
    persist();
    renderAll();
  }

  function findEventById(id) {
    return state.events.find(x => x.id === id) || null;
  }

  // ===== MAP VIEW =====
  function wireMapView() {
    mapEventSelect.addEventListener('change', () => {
      renderMapFromSelection();
    });
  }

  function rebuildMapSelect() {
    const pref = state.currentPref;
    const items = state.events
      .filter(e => e.prefecture === pref)
      .slice()
      .sort((a, b) => toTs(a) - toTs(b));

    mapEventSelect.innerHTML = '';

    if (items.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = '（この都道府県にイベントがありません）';
      mapEventSelect.appendChild(opt);
      mapFrame.src = '';
      mapNote.textContent = '';
      return;
    }

    for (const e of items) {
      const opt = document.createElement('option');
      opt.value = e.id;
      opt.textContent = `${formatDateJP(e.date)} ${e.time.slice(0,5)} / ${e.name}（${e.team}）`;
      mapEventSelect.appendChild(opt);
    }

    // 選択が空 or 存在しない場合は先頭へ
    const current = mapEventSelect.value;
    if (!current || !items.some(x => x.id === current)) {
      mapEventSelect.value = items[0].id;
    }
  }

  function renderMapFromSelection() {
    const id = mapEventSelect.value;
    const e = id ? findEventById(id) : null;

    if (!e) {
      mapFrame.src = '';
      mapNote.textContent = '';
      return;
    }

    const query = buildMapQuery(e);
    mapFrame.src = buildGoogleMapsEmbedUrl(query);

    mapNote.textContent =
      `検索：${query}`;
  }

  function openSheetMap(e) {
    const query = buildMapQuery(e);
    sheetTitle.textContent = `${e.name} / 地図`;
    sheetMap.src = buildGoogleMapsEmbedUrl(query);
    sheetNote.textContent = `検索：${query}`;

    sheet.classList.add('is-open');
    sheet.setAttribute('aria-hidden', 'false');
  }

  function closeSheetMap() {
    sheet.classList.remove('is-open');
    sheet.setAttribute('aria-hidden', 'true');
    // iOSで読み込みが残って重くなるのを避ける
    sheetMap.src = '';
  }

  function wireSheet() {
    sheetClose.addEventListener('click', closeSheetMap);
    sheetX.addEventListener('click', closeSheetMap);
  }

  function buildMapQuery(e) {
    // 手軽な検索精度を上げるため、都道府県 + 会場 + 駅を組み合わせます
    const parts = [];
    if (e.prefecture) parts.push(e.prefecture);
    if (e.venue) parts.push(e.venue);
    if (e.station) parts.push(e.station);
    return parts.join(' ');
  }

  function buildGoogleMapsEmbedUrl(query) {
    // APIキー不要寄りの埋め込み
    const q = encodeURIComponent(query);
    return `https://www.google.com/maps?q=${q}&output=embed`;
  }

  // ===== IO =====
  function wireIO() {
    btnExportJson.addEventListener('click', () => {
      const pref = state.currentPref;
      const items = state.events.filter(e => e.prefecture === pref);
      downloadBlob(JSON.stringify(items, null, 2), `yosakoi_${pref}_events.json`, 'application/json');
      toast(`JSONを書き出しました（${items.length}件）`);
    });

    btnExportCsv.addEventListener('click', () => {
      const pref = state.currentPref;
      const items = state.events.filter(e => e.prefecture === pref);
      const csv = toCsv(items);
      downloadBlob(csv, `yosakoi_${pref}_events.csv`, 'text/csv;charset=utf-8');
      toast(`CSVを書き出しました（${items.length}件）`);
    });

    btnImportJson.addEventListener('click', async () => {
      const file = importFile.files?.[0];
      if (!file) {
        toast('JSONファイルを選択してください。');
        return;
      }
      if (!file.name.toLowerCase().endsWith('.json')) {
        toast('JSONファイルを選択してください。');
        return;
      }

      try {
        const text = await file.text();
        const data = JSON.parse(text);

        if (!Array.isArray(data)) {
          toast('JSONの形式が正しくありません（配列ではありません）。');
          return;
        }

        const incoming = data.map(normalizeEvent).filter(Boolean);

        if (replaceOnImport.checked) {
          // 選択中の都道府県の分だけ置き換え
          const pref = state.currentPref;
          state.events = state.events.filter(e => e.prefecture !== pref);
          state.events.push(...incoming.map(e => ({...e, prefecture: e.prefecture || pref})));
          persist();
          renderAll();
          toast(`置き換えで取り込みました（${incoming.length}件）`);
        } else {
          // マージ（id重複は上書き）
          const map = new Map(state.events.map(e => [e.id, e]));
          for (const e of incoming) map.set(e.id, e);
          state.events = Array.from(map.values());
          persist();
          renderAll();
          toast(`追加で取り込みました（${incoming.length}件）`);
        }

        importFile.value = '';
        replaceOnImport.checked = false;
      } catch {
        toast('取り込みに失敗しました。JSONの内容をご確認ください。');
      }
    });

    btnWipe.addEventListener('click', () => {
      const ok = confirm('全データを削除しますか？（元に戻せません）');
      if (!ok) return;
      state.events = [];
      persist();
      renderAll();
      toast('全データを削除しました。');
    });
  }

  function toast(msg) {
    ioMsg.textContent = msg;
  }

  function toCsv(items) {
    const header = [
      'id','prefecture','name','team','date','time','venue','station','status','memo','createdAt','updatedAt'
    ];

    const rows = items.map(e => header.map(k => csvCell(e[k] ?? '')).join(','));
    return header.join(',') + '\n' + rows.join('\n');
  }

  function csvCell(v) {
    const s = String(v).replace(/\r?\n/g, ' ');
    if (/[",]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  }

  function downloadBlob(text, filename, mime) {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();

    a.remove();
    URL.revokeObjectURL(url);
  }

  // ===== HELPERS =====
  function normalizeEvent(obj) {
    if (!obj || typeof obj !== 'object') return null;

    const e = {
      id: String(obj.id || uid()),
      prefecture: String(obj.prefecture || state.currentPref),
      name: String(obj.name || '').trim(),
      team: String(obj.team || '').trim(),
      date: String(obj.date || '').trim(),
      time: String(obj.time || '').trim(),
      venue: String(obj.venue || '').trim(),
      station: String(obj.station || '').trim(),
      status: String(obj.status || '予定').trim(),
      memo: String(obj.memo || '').trim(),
      createdAt: String(obj.createdAt || new Date().toISOString()),
      updatedAt: String(obj.updatedAt || new Date().toISOString()),
    };

    if (!e.name || !e.team || !e.date || !e.time || !e.venue || !e.station || !e.prefecture) return null;
    if (!['予定','確定','中止'].includes(e.status)) e.status = '予定';

    return e;
  }

  function uid() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return 'id_' + Math.random().toString(16).slice(2) + '_' + Date.now().toString(16);
  }

  function toTs(e) {
    const t = `${e.date}T${(e.time || '00:00').slice(0,5)}:00`;
    const d = new Date(t);
    const ts = d.getTime();
    return Number.isFinite(ts) ? ts : 0;
  }

  function sortEvents(items, sortKey) {
    const arr = items.slice();

    if (sortKey === 'datetimeAsc') {
      arr.sort((a, b) => toTs(a) - toTs(b));
    } else if (sortKey === 'datetimeDesc') {
      arr.sort((a, b) => toTs(b) - toTs(a));
    } else if (sortKey === 'stationAsc') {
      arr.sort((a, b) => (a.station || '').localeCompare(b.station || '', 'ja'));
    } else if (sortKey === 'teamAsc') {
      arr.sort((a, b) => (a.team || '').localeCompare(b.team || '', 'ja'));
    } else {
      arr.sort((a, b) => toTs(a) - toTs(b));
    }

    return arr;
  }

  function filterByRange(items, range) {
    if (range === 'all') return items;

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const todayEnd = todayStart + 24 * 60 * 60 * 1000;

    if (range === 'today') {
      return items.filter(e => {
        const ts = toTs({ ...e, time: '00:00' });
        return ts >= todayStart && ts < todayEnd;
      });
    }

    if (range === '7days') {
      const end = todayStart + 7 * 24 * 60 * 60 * 1000;
      return items.filter(e => {
        const ts = toTs({ ...e, time: '00:00' });
        return ts >= todayStart && ts < end;
      });
    }

    if (range === 'month') {
      const start = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
      const end = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime();
      return items.filter(e => {
        const ts = toTs({ ...e, time: '00:00' });
        return ts >= start && ts < end;
      });
    }

    return items;
  }

  function formatDateJP(isoDate) {
    if (!isoDate) return '';
    const d = new Date(`${isoDate}T00:00:00`);
    if (Number.isNaN(d.getTime())) return isoDate;
    return new Intl.DateTimeFormat('ja-JP', { month: 'long', day: 'numeric' }).format(d);
  }

  function formatWeekdayJP(isoDate) {
    if (!isoDate) return '';
    const d = new Date(`${isoDate}T00:00:00`);
    if (Number.isNaN(d.getTime())) return '';
    return new Intl.DateTimeFormat('ja-JP', { weekday: 'short' }).format(d);
  }

  function isoTodayPlus(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function escapeHtml(s) {
    return String(s)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

})();
