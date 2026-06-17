// app.js — 메인 UI 컨트롤러
import { parseLog, extractTabs, extractSpeakers, mergeLogs, serializeToCcfoliaHtml } from './parser.js';
import * as ccfolia from './ccfolia.js';
import * as store from './store.js';
import * as imglib from './images.js';
import { THEMES, applyTheme } from './themes.js';
import { renderLog, exportHtml } from './render.js';

// ===== 전역 상태 =====
const state = {
  messages: [],          // 병합된 전체 메시지
  tabs: [],
  speakers: [],
  themeId: 'basic',
  style: 'timeline',
  readable: false,
  showImages: true,
  separator: ' : ',
  fontFamily: '"Noto Sans KR", sans-serif',
  fontUrl: '',
  fontName: '',
  fontSize: 15,
  quality: 'mid',
  visibleTabs: new Set(),   // 표시할 탭 (비어있으면 전체)
  tabColors: {},
  colors: {},               // 화자 → 색상
  profiles: {},             // 화자 → 이미지(dataURL/url)
  narrator: '',
  oocTab: '',
  illustrations: [],
  title: '',
  splitCount: 0,
  search: '',
  rawProfileUrls: {},       // 품질 재처리를 위한 원본 URL 보관
};

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
const logRoot = $('#log-root');

// ===== 초기화 =====
function init() {
  buildThemeGrid();
  applyThemeNow();
  wireSections();
  wireLoadTabs();
  wireFileUpload();
  wireRoomLoad();
  wireStyleControls();
  wireFontControls();
  wireQuality();
  wireIllustrations();
  wireTitle();
  wireSearch();
  wireSlots();
  wirePresets();
  restoreSettings();
}

// ===== 섹션 아코디언 =====
function wireSections() {
  $$('.section > h2').forEach((h) =>
    h.addEventListener('click', () => h.parentElement.classList.toggle('open'))
  );
}

// ===== 테마 =====
function buildThemeGrid() {
  const grid = $('#theme-grid');
  grid.innerHTML = '';
  THEMES.forEach((t) => {
    const card = document.createElement('div');
    card.className = 'theme-card' + (t.id === state.themeId ? ' on' : '');
    card.dataset.theme = t.id;
    card.innerHTML =
      `<div class="swatch"><i style="background:${t.vars['--bg']}"></i>` +
      `<i style="background:${t.vars['--name']}"></i>` +
      `<i style="background:${t.vars['--accent']}"></i></div>${t.name}`;
    card.addEventListener('click', () => {
      state.themeId = t.id;
      $$('.theme-card').forEach((c) => c.classList.toggle('on', c.dataset.theme === t.id));
      applyThemeNow();
      persist();
    });
    grid.appendChild(card);
  });
}

function applyThemeNow() {
  applyTheme(logRoot, state.themeId);
  logRoot.style.setProperty('--font-family', state.fontFamily);
  logRoot.style.setProperty('--font-size', state.fontSize + 'px');
}

// ===== 불러오기 탭 전환 =====
function wireLoadTabs() {
  $$('[data-loadtab]').forEach((tab) =>
    tab.addEventListener('click', () => {
      $$('[data-loadtab]').forEach((t) => t.classList.toggle('active', t === tab));
      $$('[data-loadpane]').forEach((p) => (p.hidden = p.dataset.loadpane !== tab.dataset.loadtab));
    })
  );
}

// ===== 파일 업로드 + 병합 =====
function wireFileUpload() {
  const dz = $('#dropzone');
  const input = $('#file-input');
  dz.addEventListener('click', () => input.click());
  dz.addEventListener('dragover', (e) => {
    e.preventDefault();
    dz.classList.add('drag');
  });
  dz.addEventListener('dragleave', () => dz.classList.remove('drag'));
  dz.addEventListener('drop', (e) => {
    e.preventDefault();
    dz.classList.remove('drag');
    handleFiles(e.dataTransfer.files);
  });
  input.addEventListener('change', () => handleFiles(input.files));
}

async function handleFiles(fileList) {
  const files = Array.from(fileList).filter((f) => /\.html?$/i.test(f.name));
  if (!files.length) return;
  const chips = $('#file-chips');
  chips.innerHTML = '';
  const perFile = [];
  for (let i = 0; i < files.length; i++) {
    const text = await files[i].text();
    const msgs = parseLog(text, { fileIndex: i, fileName: files[i].name });
    perFile.push(msgs);
    const chip = document.createElement('span');
    chip.className = 'chip on';
    chip.textContent = `${files[i].name} (${msgs.length})`;
    chips.appendChild(chip);
  }
  // 여러 파일이면 시간 순 병합, 하나면 그대로
  state.messages = perFile.length > 1 ? mergeLogs(perFile) : perFile[0];
  onLogLoaded(files.length > 1 ? `${files.length}개 파일 병합` : files[0].name);
}

// ===== 입장 링크 불러오기 =====
function wireRoomLoad() {
  $('#btn-load-room').addEventListener('click', loadRoom);
  const copy = $('#copy-snippet');
  if (copy)
    copy.addEventListener('click', () => {
      const ta = $('#token-snippet');
      navigator.clipboard?.writeText(ta.value).then(
        () => ((copy.textContent = '복사됨!'), setTimeout(() => (copy.textContent = '콘솔 코드 복사'), 1500)),
        () => ta.select()
      );
    });
}

async function loadRoom() {
  const btn = $('#btn-load-room');
  const input = $('#room-input');
  const prog = $('#room-progress');
  const bar = prog.querySelector('i');
  const roomId = ccfolia.parseRoomId(input.value);
  if (!roomId) {
    alert('올바른 입장용 링크 또는 방 ID를 입력하세요.\n예: https://ccfolia.com/rooms/XXXXXXXX');
    return;
  }
  ccfolia.setAuthToken($('#room-token').value); // Pro 인증 토큰(있으면 사용)
  btn.disabled = true;
  prog.classList.add('on');
  bar.style.width = '10%';
  try {
    btn.textContent = '방 정보 불러오는 중...';
    let roomInfo = { title: `Room ${roomId}` };
    try {
      roomInfo = await ccfolia.fetchRoomInfo(roomId);
    } catch (_) {}

    btn.textContent = '캐릭터 불러오는 중...';
    let characters = [];
    try {
      characters = await ccfolia.fetchCharacters(roomId);
    } catch (_) {}
    bar.style.width = '30%';

    btn.textContent = '메시지 불러오는 중...';
    const apiMessages = await ccfolia.fetchAllMessages(roomId, (n) => {
      btn.textContent = `메시지 불러오는 중... (${n})`;
    });
    bar.style.width = '70%';

    if (!apiMessages.length) {
      alert('메시지를 찾을 수 없습니다. 방 ID/공개 여부를 확인하세요.');
      return;
    }

    state.messages = ccfolia.apiMessagesToModel(apiMessages);

    // 프로필 자동 매칭 + 품질 처리
    btn.textContent = '프로필 이미지 처리 중...';
    const map = ccfolia.buildProfileMap(characters, apiMessages);
    state.rawProfileUrls = Object.fromEntries(map);
    state.profiles = await imglib.processProfileMap(map, state.quality, (i, t) => {
      btn.textContent = `이미지 처리 중... (${i}/${t})`;
    });
    // 캐릭터 색상 자동 적용
    characters.forEach((c) => {
      if (c.name && c.color) state.colors[c.name] = c.color;
    });
    bar.style.width = '100%';

    $('#doc-title').value = roomInfo.title || `Room ${roomId}`;
    state.title = $('#doc-title').value;
    onLogLoaded(roomInfo.title || roomId);
    alert(`✅ 불러오기 완료\n메시지 ${apiMessages.length}개 · 캐릭터 ${characters.length}명`);
  } catch (e) {
    console.error(e);
    alert(
      '입장 링크 불러오기에 실패했습니다.\n' +
        '· Pro 계정이면 "인증 토큰"을 추출해 입력하면 본인 방을 불러올 수 있습니다.\n' +
        '· 토큰이 만료(약 1시간)되었으면 다시 추출해 주세요.\n' +
        '· 그래도 안 되면 HTML 로그를 내려받아 파일 업로드를 이용해 주세요.'
    );
  } finally {
    btn.disabled = false;
    btn.textContent = '데이터 불러오기';
    setTimeout(() => {
      prog.classList.remove('on');
      bar.style.width = '0';
    }, 600);
  }
}

// ===== 로그 로드 후 공통 처리 =====
function onLogLoaded(label) {
  state.tabs = extractTabs(state.messages);
  state.speakers = extractSpeakers(state.messages);
  state.visibleTabs = new Set(state.tabs); // 기본 전체 표시
  buildTabControls();
  buildTabFilter();
  buildCharControls();
  buildNarratorOoc();
  if (!state.title) {
    state.title = label || '코코포리아 로그';
    $('#doc-title').value = state.title;
  }
  $('#stat-info').textContent = `${state.messages.length.toLocaleString()}건 · 탭 ${state.tabs.length} · 화자 ${state.speakers.length}`;
  render();
  persist();
}

// ===== 탭 컨트롤 =====
function buildTabControls() {
  const box = $('#tab-controls');
  if (!state.tabs.length) {
    box.innerHTML = '<p class="note">탭이 없습니다.</p>';
    return;
  }
  box.innerHTML = '';
  state.tabs.forEach((tab) => {
    const item = document.createElement('div');
    item.className = 'list-item';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = state.visibleTabs.has(tab);
    cb.addEventListener('change', () => {
      cb.checked ? state.visibleTabs.add(tab) : state.visibleTabs.delete(tab);
      buildTabFilter();
      render();
      persist();
    });
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = tab;
    const color = document.createElement('input');
    color.type = 'color';
    color.value = state.tabColors[tab] || '#7c83ff';
    color.title = '탭 강조 색';
    color.addEventListener('input', () => {
      state.tabColors[tab] = color.value;
      render();
      persist();
    });
    item.append(cb, name, color);
    box.appendChild(item);
  });
}

function buildTabFilter() {
  const box = $('#tabfilter');
  box.innerHTML = '';
  state.tabs.forEach((tab) => {
    const chip = document.createElement('span');
    chip.className = 'chip' + (state.visibleTabs.has(tab) ? ' on' : '');
    chip.textContent = tab;
    chip.addEventListener('click', () => {
      state.visibleTabs.has(tab) ? state.visibleTabs.delete(tab) : state.visibleTabs.add(tab);
      buildTabControls();
      buildTabFilter();
      render();
      persist();
    });
    box.appendChild(chip);
  });
}

// ===== 캐릭터 색상/프로필 =====
function buildCharControls() {
  const box = $('#char-controls');
  if (!state.speakers.length) {
    box.innerHTML = '<p class="note">화자가 없습니다.</p>';
    return;
  }
  box.innerHTML = '';
  state.speakers.forEach((sp) => {
    const item = document.createElement('div');
    item.className = 'list-item';

    const img = document.createElement('img');
    img.className = 'avatar';
    if (state.profiles[sp]) img.src = state.profiles[sp];

    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = sp;

    const color = document.createElement('input');
    color.type = 'color';
    color.value = state.colors[sp] || '#888888';
    color.addEventListener('input', () => {
      state.colors[sp] = color.value;
      render();
      persist();
    });

    const upBtn = document.createElement('button');
    upBtn.className = 'btn sec sm';
    upBtn.textContent = '🖼';
    upBtn.title = '프로필 이미지 업로드';
    upBtn.addEventListener('click', () => {
      const fi = document.createElement('input');
      fi.type = 'file';
      fi.accept = 'image/*';
      fi.onchange = async () => {
        if (!fi.files[0]) return;
        const data = await imglib.fileToDataUrl(fi.files[0]);
        state.profiles[sp] = await imglib.processImage(data, state.quality);
        img.src = state.profiles[sp];
        render();
        persist();
      };
      fi.click();
    });

    item.append(img, name, color, upBtn);
    box.appendChild(item);
  });
}

function buildNarratorOoc() {
  const ns = $('#narrator-select');
  const os = $('#ooc-select');
  ns.innerHTML = '<option value="">없음</option>';
  os.innerHTML = '<option value="">없음</option>';
  state.speakers.forEach((sp) => ns.add(new Option(sp, sp)));
  state.tabs.forEach((tab) => os.add(new Option(tab, tab)));
  ns.value = state.narrator;
  os.value = state.oocTab;
  ns.onchange = () => {
    state.narrator = ns.value;
    reclassify();
    render();
    persist();
  };
  os.onchange = () => {
    state.oocTab = os.value;
    reclassify();
    render();
    persist();
  };
}

// 나레이터/OOC 변경 시 타입 재분류
const RE_DICE = /\b\d+\s*d\s*\d+\b|cc\s*<=|→\s*성공|→\s*실패|\(\d+\/\d+\)/i;
function reclassify() {
  for (const m of state.messages) {
    if (state.oocTab && m.tab === state.oocTab) m.type = 'OOC';
    else if (state.narrator && m.speaker === state.narrator) m.type = 'NARRATION';
    else if (!m.speaker || m.speaker.toLowerCase() === 'system') m.type = 'SYSTEM';
    else if (RE_DICE.test(m.text)) m.type = 'SYSTEM';
    else m.type = 'DIALOGUE';
  }
}

// ===== 스타일/옵션 =====
function wireStyleControls() {
  $$('input[name=style]').forEach((r) =>
    r.addEventListener('change', () => {
      state.style = r.value;
      $('#sep-wrap').hidden = r.value !== 'compact';
      render();
      persist();
    })
  );
  $('#opt-readable').addEventListener('change', (e) => {
    state.readable = e.target.checked;
    render();
    persist();
  });
  $('#opt-images').addEventListener('change', (e) => {
    state.showImages = e.target.checked;
    render();
    persist();
  });
  $('#opt-separator').addEventListener('input', (e) => {
    state.separator = e.target.value;
    render();
    persist();
  });
}

// ===== 폰트 =====
function wireFontControls() {
  const fam = $('#font-family');
  const url = $('#font-url');
  const nm = $('#font-name');
  const size = $('#font-size');
  fam.addEventListener('change', () => {
    if (fam.value === 'custom') {
      state.fontFamily = nm.value ? `"${nm.value}", sans-serif` : state.fontFamily;
    } else state.fontFamily = fam.value;
    applyFont();
  });
  url.addEventListener('change', () => {
    state.fontUrl = url.value;
    if (url.value) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = url.value;
      document.head.appendChild(link);
    }
    applyFont();
  });
  nm.addEventListener('input', () => {
    state.fontName = nm.value;
    if (fam.value === 'custom' && nm.value) {
      state.fontFamily = `"${nm.value}", sans-serif`;
      applyFont();
    }
  });
  size.addEventListener('input', () => {
    state.fontSize = +size.value;
    $('#font-size-val').textContent = size.value;
    applyFont();
  });
}
function applyFont() {
  applyThemeNow();
  persist();
}

// ===== 이미지 품질 =====
function wireQuality() {
  $$('input[name=quality]').forEach((r) =>
    r.addEventListener('change', async () => {
      state.quality = r.value;
      // 보관된 원본 URL 로 재처리
      if (Object.keys(state.rawProfileUrls).length) {
        const map = new Map(Object.entries(state.rawProfileUrls));
        state.profiles = await imglib.processProfileMap(map, state.quality);
        buildCharControls();
        render();
      }
      persist();
    })
  );
}

// ===== 삽화 =====
function wireIllustrations() {
  let pendingData = null;
  $('#illust-file-btn').addEventListener('click', () => $('#illust-file').click());
  $('#illust-file').addEventListener('change', async (e) => {
    if (e.target.files[0]) {
      pendingData = await imglib.fileToDataUrl(e.target.files[0]);
      $('#illust-url').value = '(파일 선택됨)';
    }
  });
  $('#illust-add').addEventListener('click', () => {
    const url = $('#illust-url').value.trim();
    const src = pendingData || (url && url !== '(파일 선택됨)' ? url : null);
    if (!src) {
      alert('이미지 파일 또는 URL을 지정하세요.');
      return;
    }
    const pos = Math.max(0, parseInt($('#illust-pos').value) || 0);
    state.illustrations.push({ afterIndex: pos - 1, src, caption: $('#illust-cap').value.trim() });
    pendingData = null;
    $('#illust-url').value = '';
    $('#illust-cap').value = '';
    buildIllustList();
    render();
    persist();
  });
}
function buildIllustList() {
  const box = $('#illust-list');
  box.innerHTML = '';
  state.illustrations.forEach((il, i) => {
    const item = document.createElement('div');
    item.className = 'list-item';
    item.innerHTML = `<span class="name">#${il.afterIndex + 1} 위치 · ${il.caption || '삽화'}</span>`;
    const del = document.createElement('button');
    del.className = 'btn danger sm';
    del.textContent = '삭제';
    del.addEventListener('click', () => {
      state.illustrations.splice(i, 1);
      buildIllustList();
      render();
      persist();
    });
    item.appendChild(del);
    box.appendChild(item);
  });
}

// ===== 제목/분할 =====
function wireTitle() {
  $('#doc-title').addEventListener('input', (e) => {
    state.title = e.target.value;
    persist();
  });
  $('#split-count').addEventListener('input', (e) => {
    state.splitCount = Math.max(0, parseInt(e.target.value) || 0);
    persist();
  });
}

// ===== 검색 =====
function wireSearch() {
  let t;
  $('#search').addEventListener('input', (e) => {
    clearTimeout(t);
    t = setTimeout(() => {
      state.search = e.target.value.trim();
      render();
    }, 200);
  });
}

// ===== 렌더 =====
function renderOpts() {
  return {
    style: state.style,
    profiles: state.profiles,
    colors: state.colors,
    showImages: state.showImages,
    separator: state.separator,
    illustrations: state.illustrations,
    visibleTabs: state.visibleTabs.size === state.tabs.length ? null : state.visibleTabs,
    search: state.search,
    themeId: state.themeId,
  };
}

function render() {
  if (!state.messages.length) return;
  applyThemeNow();
  logRoot.classList.toggle('ccl-readable', state.readable && state.style === 'novel');
  const shown = renderLog(logRoot, state.messages, renderOpts());
  $('#view-count').textContent = `표시 ${shown.toLocaleString()} / 전체 ${state.messages.length.toLocaleString()}`;
}

// ===== 테마 CSS 수집 (내보내기용) =====
async function collectThemeCss() {
  const res = await fetch('css/themes.css');
  const base = await res.text();
  const theme = THEMES.find((t) => t.id === state.themeId) || THEMES[0];
  const vars = Object.entries(theme.vars).map(([k, v]) => `${k}:${v}`).join(';');
  const fontImport = state.fontUrl ? `@import url('${state.fontUrl}');\n` : '';
  return (
    fontImport +
    `body{margin:0}\n` +
    `.ccl_inWrap{${vars};--font-family:${state.fontFamily};--font-size:${state.fontSize}px}\n` +
    `.ccl-readable{}\n` +
    base
  );
}

// ===== HTML 내보내기 =====
$('#btn-export').addEventListener('click', exportNow);
async function exportNow() {
  if (!state.messages.length) {
    alert('먼저 로그를 불러오세요.');
    return;
  }
  const css = await collectThemeCss();
  const opts = renderOpts();
  opts.themeStyle =
    Object.entries((THEMES.find((t) => t.id === state.themeId) || THEMES[0]).vars)
      .map(([k, v]) => `${k}:${v}`)
      .join(';') + `;--font-family:${state.fontFamily};--font-size:${state.fontSize}px`;

  const visible =
    state.visibleTabs.size === state.tabs.length
      ? state.messages
      : state.messages.filter((m) => state.visibleTabs.has(m.tab));

  const n = state.splitCount;
  if (n > 0 && visible.length > n) {
    const parts = Math.ceil(visible.length / n);
    for (let p = 0; p < parts; p++) {
      const slice = visible.slice(p * n, (p + 1) * n);
      const html = exportHtml(slice, opts, css, `${state.title} (${p + 1}/${parts})`);
      download(html, `${sanitize(state.title)}_${p + 1}.html`);
    }
    alert(`${parts}개 파일로 분할 저장했습니다.`);
  } else {
    const html = exportHtml(visible, opts, css, state.title);
    download(html, `${sanitize(state.title || 'ccfolia-log')}.html`);
  }
}

function sanitize(s) {
  return (s || 'log').replace(/[\\/:*?"<>|]/g, '_').slice(0, 60);
}
function download(content, filename, type = 'text/html') {
  const blob = new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ===== 저장 슬롯 =====
function wireSlots() {
  $('#btn-slots').addEventListener('click', openSlots);
  $('#slots-close').addEventListener('click', () => $('#slots-modal').classList.remove('open'));
  $('#slots-modal').addEventListener('click', (e) => {
    if (e.target.id === 'slots-modal') $('#slots-modal').classList.remove('open');
  });
}

async function openSlots() {
  const slots = await store.listSlots();
  const grid = $('#slot-grid');
  grid.innerHTML = '';
  slots.forEach((s) => {
    const el = document.createElement('div');
    el.className = 'slot' + (s.empty ? ' empty' : '');
    if (s.empty) {
      el.innerHTML = `<div class="slot-no">슬롯 ${s.slot}</div><div class="slot-title">(비어 있음)</div>`;
      const save = document.createElement('button');
      save.className = 'btn sm block';
      save.textContent = '여기에 저장';
      save.style.marginTop = 'auto';
      save.addEventListener('click', () => doSave(s.slot));
      el.appendChild(save);
    } else {
      const kb = (s.bytes / 1024).toFixed(0);
      el.innerHTML =
        `<div class="slot-no">슬롯 ${s.slot}</div>` +
        `<div class="slot-title" title="${s.title}">${s.title}</div>` +
        `<div class="slot-meta">${s.messageCount.toLocaleString()}건 · ${kb}KB<br>${new Date(
          s.savedAt
        ).toLocaleString()}</div>`;
      const actions = document.createElement('div');
      actions.className = 'slot-actions';
      const load = btn('불러오기', 'btn sm', () => doLoad(s.slot));
      const over = btn('덮어쓰기', 'btn sec sm', () => doSave(s.slot));
      const del = btn('삭제', 'btn danger sm', async () => {
        if (confirm(`슬롯 ${s.slot} 을(를) 삭제할까요?`)) {
          await store.deleteSlot(s.slot);
          openSlots();
        }
      });
      actions.append(load, over, del);
      el.appendChild(actions);
    }
    grid.appendChild(el);
  });
  $('#slots-modal').classList.add('open');
}

function btn(label, cls, fn) {
  const b = document.createElement('button');
  b.className = cls;
  b.textContent = label;
  b.addEventListener('click', fn);
  return b;
}

async function doSave(slot) {
  if (!state.messages.length) {
    alert('저장할 로그가 없습니다.');
    return;
  }
  const title = prompt('슬롯 제목', state.title || `슬롯 ${slot}`) || `슬롯 ${slot}`;
  await store.saveSlot(slot, { title, data: serializeState() });
  openSlots();
}

async function doLoad(slot) {
  const rec = await store.loadSlot(slot);
  if (!rec) return;
  applyState(rec.data);
  $('#slots-modal').classList.remove('open');
}

// 전체 상태 직렬화(저장/프리셋 공용)
function serializeState() {
  return {
    messages: state.messages,
    tabs: state.tabs,
    speakers: state.speakers,
    themeId: state.themeId,
    style: state.style,
    readable: state.readable,
    showImages: state.showImages,
    separator: state.separator,
    fontFamily: state.fontFamily,
    fontUrl: state.fontUrl,
    fontName: state.fontName,
    fontSize: state.fontSize,
    quality: state.quality,
    visibleTabs: Array.from(state.visibleTabs),
    tabColors: state.tabColors,
    colors: state.colors,
    profiles: state.profiles,
    narrator: state.narrator,
    oocTab: state.oocTab,
    illustrations: state.illustrations,
    title: state.title,
    splitCount: state.splitCount,
  };
}

function applyState(d, withMessages = true) {
  if (withMessages && d.messages) {
    state.messages = d.messages;
    state.tabs = d.tabs || extractTabs(d.messages);
    state.speakers = d.speakers || extractSpeakers(d.messages);
  }
  Object.assign(state, {
    themeId: d.themeId ?? state.themeId,
    style: d.style ?? state.style,
    readable: d.readable ?? state.readable,
    showImages: d.showImages ?? state.showImages,
    separator: d.separator ?? state.separator,
    fontFamily: d.fontFamily ?? state.fontFamily,
    fontUrl: d.fontUrl ?? state.fontUrl,
    fontName: d.fontName ?? state.fontName,
    fontSize: d.fontSize ?? state.fontSize,
    quality: d.quality ?? state.quality,
    tabColors: d.tabColors ?? state.tabColors,
    colors: d.colors ?? state.colors,
    profiles: d.profiles ?? state.profiles,
    narrator: d.narrator ?? state.narrator,
    oocTab: d.oocTab ?? state.oocTab,
    illustrations: d.illustrations ?? state.illustrations,
    title: d.title ?? state.title,
    splitCount: d.splitCount ?? state.splitCount,
  });
  state.visibleTabs = new Set(d.visibleTabs && d.visibleTabs.length ? d.visibleTabs : state.tabs);
  syncControlsFromState();
  if (state.messages.length) {
    buildTabControls();
    buildTabFilter();
    buildCharControls();
    buildNarratorOoc();
    buildIllustList();
    $('#stat-info').textContent = `${state.messages.length.toLocaleString()}건 · 탭 ${state.tabs.length} · 화자 ${state.speakers.length}`;
    render();
  }
  persist();
}

// 상태 → UI 컨트롤 반영
function syncControlsFromState() {
  $$('.theme-card').forEach((c) => c.classList.toggle('on', c.dataset.theme === state.themeId));
  const sr = document.querySelector(`input[name=style][value="${state.style}"]`);
  if (sr) sr.checked = true;
  $('#sep-wrap').hidden = state.style !== 'compact';
  $('#opt-readable').checked = state.readable;
  $('#opt-images').checked = state.showImages;
  $('#opt-separator').value = state.separator;
  $('#font-family').value = ['"Noto Sans KR", sans-serif', '"Noto Serif KR", serif', '"Nanum Myeongjo", serif', 'system-ui, sans-serif'].includes(state.fontFamily) ? state.fontFamily : 'custom';
  $('#font-url').value = state.fontUrl || '';
  $('#font-name').value = state.fontName || '';
  $('#font-size').value = state.fontSize;
  $('#font-size-val').textContent = state.fontSize;
  const qr = document.querySelector(`input[name=quality][value="${state.quality}"]`);
  if (qr) qr.checked = true;
  $('#doc-title').value = state.title || '';
  $('#split-count').value = state.splitCount || 0;
}

// ===== 프리셋(설정) 가져오기/내보내기 =====
function wirePresets() {
  $('#btn-export-preset').addEventListener('click', () => {
    const d = serializeState();
    delete d.messages; // 설정만 (로그 제외)
    delete d.tabs;
    delete d.speakers;
    download(JSON.stringify(d, null, 2), 'ccfolia-preset.json', 'application/json');
  });
  $('#btn-import-preset').addEventListener('click', () => $('#preset-import-input').click());
  $('#preset-import-input').addEventListener('change', async (e) => {
    if (!e.target.files[0]) return;
    try {
      const d = JSON.parse(await e.target.files[0].text());
      applyState(d, false); // 메시지는 유지, 설정만 적용
      alert('설정을 적용했습니다.');
    } catch (_) {
      alert('프리셋 파일을 읽을 수 없습니다.');
    }
  });
}

// ===== 마지막 설정 자동 보존 =====
function persist() {
  const d = serializeState();
  delete d.messages;
  delete d.tabs;
  delete d.speakers;
  delete d.profiles; // 용량 큼 → localStorage 제외
  store.saveSettings(d);
}
function restoreSettings() {
  const d = store.loadSettings();
  if (d) {
    applyState(d, false);
  }
}

init();
