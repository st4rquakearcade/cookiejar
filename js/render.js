// render.js — 로그 렌더링 (timeline / novel / ccfolia 스타일)
// 1만건 이상도 부드럽게: content-visibility:auto + 청크 점진 렌더로 메인 스레드 부담 최소화.

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// 한 메시지를 HTML 문자열로 (스타일별 클래스 부여)
function rowHtml(m, opts) {
  const { style, profiles, colors, showImages, separator } = opts;
  const cls = ['ccl_player'];
  if (m.type === 'SYSTEM') cls.push('system');
  if (m.type === 'NARRATION') cls.push('narrator');
  if (m.type === 'OOC') cls.push('ooc');

  const color = colors[m.speaker] || m.color || '';
  const nameStyle = color ? ` style="color:${esc(color)}"` : '';
  const img = showImages ? profiles[m.speaker] || m.imageUrl : null;
  const imgHtml =
    img && m.type === 'DIALOGUE'
      ? `<span class="ccl_imgWrap"><img loading="lazy" src="${esc(img)}" alt=""></span>`
      : `<span class="ccl_imgWrap"></span>`;

  const sep = m.type === 'DIALOGUE' && style === 'compact' ? esc(separator || ' ') : '';

  return (
    `<div class="${cls.join(' ')}" data-tab="${esc(m.tab)}" data-speaker="${esc(m.speaker)}">` +
    `<div class="ccl_infoWrap">${imgHtml}</div>` +
    `<div class="ccl_textWrap">` +
    `<p class="ccl_Uname"${nameStyle}>${esc(m.speaker)}${sep}</p>` +
    `<p class="ccl_Utext">${m.message}</p>` +
    `</div></div>`
  );
}

// 삽화(컷씬) 요소
function illustHtml(il) {
  return `<div class="ccl_illust"><img src="${esc(il.src)}" alt="${esc(il.caption || '')}">${
    il.caption ? `<p class="ccl_illust_cap">${esc(il.caption)}</p>` : ''
  }</div>`;
}

// 메시지 + 삽화를 인덱스 위치에 따라 합쳐 렌더 항목 리스트 생성
function buildItems(messages, illustrations) {
  const byIndex = new Map();
  for (const il of illustrations || []) {
    if (!byIndex.has(il.afterIndex)) byIndex.set(il.afterIndex, []);
    byIndex.get(il.afterIndex).push(il);
  }
  const items = [];
  // -1: 맨 앞 삽화
  for (const il of byIndex.get(-1) || []) items.push({ kind: 'illust', il });
  messages.forEach((m, i) => {
    items.push({ kind: 'msg', m });
    for (const il of byIndex.get(i) || []) items.push({ kind: 'illust', il });
  });
  return items;
}

// 메인 렌더: 컨테이너에 점진적으로 그린다. visibleTabs 가 주어지면 해당 탭만.
export function renderLog(container, messages, opts) {
  const o = Object.assign(
    { style: 'timeline', profiles: {}, colors: {}, showImages: true, separator: ' ', illustrations: [], visibleTabs: null, search: '' },
    opts
  );
  container.className = 'ccl_inWrap ccl-style-' + o.style;

  let msgs = messages;
  if (o.visibleTabs && o.visibleTabs.size) msgs = msgs.filter((m) => o.visibleTabs.has(m.tab));
  if (o.search) {
    const q = o.search.toLowerCase();
    msgs = msgs.filter(
      (m) => m.text.toLowerCase().includes(q) || m.speaker.toLowerCase().includes(q)
    );
  }

  const items = buildItems(msgs, o.illustrations);
  container.innerHTML = '';

  // 청크 렌더 (한 번에 500개씩) — 1만건+ 에서도 UI 멈춤 방지
  const CHUNK = 500;
  let idx = 0;
  function step() {
    const frag = document.createDocumentFragment();
    const end = Math.min(idx + CHUNK, items.length);
    let buf = '';
    for (let i = idx; i < end; i++) {
      const it = items[i];
      buf += it.kind === 'msg' ? rowHtml(it.m, o) : illustHtml(it.il);
    }
    const wrap = document.createElement('div');
    wrap.className = 'ccl_chunk';
    wrap.innerHTML = buf;
    frag.appendChild(wrap);
    container.appendChild(frag);
    idx = end;
    if (idx < items.length) requestAnimationFrame(step);
  }
  step();
  return msgs.length;
}

// 내보내기용: 전체를 단일 HTML 문자열로 (테마 CSS 인라인 포함)
export function exportHtml(messages, opts, themeCss, title) {
  const o = Object.assign(
    { style: 'timeline', profiles: {}, colors: {}, showImages: true, separator: ' ', illustrations: [], visibleTabs: null },
    opts
  );
  let msgs = messages;
  if (o.visibleTabs && o.visibleTabs.size) msgs = msgs.filter((m) => o.visibleTabs.has(m.tab));
  const items = buildItems(msgs, o.illustrations);
  let body = '';
  for (const it of items) body += it.kind === 'msg' ? rowHtml(it.m, o) : illustHtml(it.il);

  return `<!DOCTYPE html>
<html lang="ko"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title || '코코포리아 로그')}</title>
<style>
${themeCss}
</style></head>
<body>
<div class="ccl_inWrap ccl-style-${o.style}" data-theme="${o.themeId || 'basic'}" style="${o.themeStyle || ''}">
${body}
</div>
</body></html>`;
}
