// ccfolia.js — 입장용 링크(방 URL)로 코코포리아 방 데이터 불러오기
// Firestore REST API 를 통해 메시지 / 캐릭터 / 방 정보를 페이지 단위로 수집한다.
//
// ⚠️ 2026-06 기준: 코코포리아가 Firestore 비인증 읽기를 차단(403)하는 경우가 있습니다.
//    그 경우 입장 링크 불러오기가 실패할 수 있으며, HTML 파일 업로드 방식을 사용해야 합니다.
//    아래 PROXIES 를 통해 CORS 우회를 시도하지만 보장되지는 않습니다.

const FIRESTORE =
  'https://firestore.googleapis.com/v1/projects/ccfolia-160aa/databases/(default)/documents/rooms/';

// CORS / 403 우회용 공개 프록시 (비인증 직접 호출 실패 시 순서대로 재시도)
const PROXIES = [
  (u) => u, // 1) 직접 호출
  (u) => 'https://corsproxy.io/?url=' + encodeURIComponent(u),
  (u) => 'https://api.allorigins.win/raw?url=' + encodeURIComponent(u),
];

// 로그인(Pro) 계정의 Firebase ID 토큰. 설정 시 인증 요청으로 본인 방 데이터에 접근한다.
let authToken = '';
export function setAuthToken(token) {
  authToken = (token || '').trim();
}

// 입장용 링크 / 방 ID 문자열에서 방 ID만 추출
export function parseRoomId(input) {
  if (!input) return '';
  let s = input.trim();
  const m = s.match(/rooms\/([A-Za-z0-9_-]+)/);
  if (m) return m[1];
  // 순수 ID 만 입력한 경우
  if (/^[A-Za-z0-9_-]{6,}$/.test(s)) return s;
  return '';
}

async function fetchJson(url) {
  // 시도 순서: (토큰 있으면) 인증 직접 호출 → access_token 쿼리 → 공개 프록시들
  const attempts = [];
  if (authToken) {
    attempts.push(() => fetch(url, { headers: { Authorization: 'Bearer ' + authToken } }));
    attempts.push(() =>
      fetch(url + (url.includes('?') ? '&' : '?') + 'access_token=' + encodeURIComponent(authToken))
    );
  }
  for (const wrap of PROXIES) attempts.push(() => fetch(wrap(url)));

  let lastErr;
  for (const go of attempts) {
    try {
      const res = await go();
      if (res.ok) return await res.json();
      lastErr = new Error(`HTTP ${res.status}`);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error('요청 실패');
}

function field(fields, key, type = 'stringValue', def = null) {
  return fields?.[key]?.[type] ?? def;
}

// 메시지 문서에서 표정/아이콘 이미지 URL 추출
function messageImage(fields) {
  const face = fields?.faceIcon?.mapValue?.fields?.iconUrl?.stringValue;
  const icon = fields?.iconUrl?.stringValue;
  return face || icon || null;
}

export async function fetchRoomInfo(roomId) {
  const data = await fetchJson(`${FIRESTORE}${roomId}`);
  const fields = data.fields || {};
  return {
    id: roomId,
    title: field(fields, 'name') || `Room ${roomId}`,
    createTime: data.createTime || null,
  };
}

export async function fetchCharacters(roomId) {
  const out = [];
  let pageToken = '';
  do {
    let url = `${FIRESTORE}${roomId}/characters?pageSize=300`;
    if (pageToken) url += `&pageToken=${encodeURIComponent(pageToken)}`;
    const data = await fetchJson(url);
    for (const doc of data.documents || []) {
      const f = doc.fields || {};
      out.push({
        id: (doc.name || '').split('/').pop(),
        name: field(f, 'name') || '',
        iconUrl: field(f, 'iconUrl'),
        color: field(f, 'color') || '',
      });
    }
    pageToken = data.nextPageToken || '';
  } while (pageToken);
  return out;
}

// 모든 메시지를 페이지 단위(300개)로 수집. onProgress(count) 콜백 지원.
export async function fetchAllMessages(roomId, onProgress) {
  const out = [];
  let pageToken = '';
  do {
    let url = `${FIRESTORE}${roomId}/messages?pageSize=300`;
    if (pageToken) url += `&pageToken=${encodeURIComponent(pageToken)}`;
    const data = await fetchJson(url);
    for (const doc of data.documents || []) {
      const f = doc.fields || {};
      const text = field(f, 'text') || '';
      const roll =
        f?.extend?.mapValue?.fields?.roll?.mapValue?.fields?.result?.stringValue || '';
      if (!text && !roll) continue;
      out.push({
        name: field(f, 'name') || '',
        channelName: field(f, 'channelName') || '메인',
        color: field(f, 'color') || '',
        text,
        roll,
        imageUrl: messageImage(f),
        time: Date.parse(doc.createTime || '') || null,
      });
    }
    if (onProgress) onProgress(out.length);
    pageToken = data.nextPageToken || '';
  } while (pageToken);
  return out;
}

// API 메시지 → 내부 메시지 모델로 변환 (parser.js 모델과 동일 구조)
export function apiMessagesToModel(apiMessages) {
  const esc = (s) =>
    String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return apiMessages
    .slice()
    .sort((a, b) => (a.time || 0) - (b.time || 0))
    .map((m, i) => {
      let body = m.text ? esc(m.text).replace(/\n/g, '<br>') : '';
      if (m.roll) body += (body ? '<br>' : '') + esc(m.roll).replace(/\n/g, '<br>');
      const speaker = m.name || 'system';
      const isDice = !!m.roll;
      return {
        tab: m.channelName || '메인',
        speaker,
        message: body,
        text: (m.text + ' ' + m.roll).trim(),
        color: m.color || '',
        imageUrl: m.imageUrl || null,
        time: m.time,
        type: isDice ? 'SYSTEM' : speaker === 'system' ? 'SYSTEM' : 'DIALOGUE',
        _file: 0,
        _fileName: 'room',
        _line: i,
      };
    });
}

// 캐릭터/메시지에서 화자 → 대표 프로필 이미지 매핑 (가장 많이 쓰인 이미지 우선)
export function buildProfileMap(characters, apiMessages) {
  const counts = new Map(); // name -> Map(url -> n)
  for (const m of apiMessages) {
    if (!m.name || !m.imageUrl) continue;
    if (!counts.has(m.name)) counts.set(m.name, new Map());
    const c = counts.get(m.name);
    c.set(m.imageUrl, (c.get(m.imageUrl) || 0) + 1);
  }
  const map = new Map();
  for (const [name, urls] of counts) {
    let best = null,
      max = 0;
    for (const [url, n] of urls) if (n > max) ((max = n), (best = url));
    if (best) map.set(name, best);
  }
  // 캐릭터 목록의 아이콘으로 보완
  for (const ch of characters) {
    if (ch.name && ch.iconUrl && !map.has(ch.name)) map.set(ch.name, ch.iconUrl);
  }
  return map;
}
