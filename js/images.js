// images.js — 프로필/삽화 이미지 처리: base64 임베드, 리사이즈, 품질 프리셋
// 코코포리아 원본 이미지 링크는 만료될 수 있으므로 base64 로 내장하여 영구 보존한다.

export const QUALITY_PRESETS = {
  low: { maxW: 96, maxH: 96, quality: 0.6, format: 'image/webp', label: '저용량' },
  mid: { maxW: 160, maxH: 160, quality: 0.75, format: 'image/webp', label: '중간' },
  high: { maxW: 256, maxH: 256, quality: 0.85, format: 'image/webp', label: '고화질' },
  original: { maxW: 0, maxH: 0, quality: 1, format: null, label: '원본' },
};

// File 객체 → dataURL
export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(file);
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('이미지 로드 실패'));
    img.src = src;
  });
}

// 품질 프리셋에 따라 dataURL 또는 URL 을 리사이즈된 dataURL 로 변환
export async function processImage(src, presetKey = 'mid') {
  const preset = QUALITY_PRESETS[presetKey] || QUALITY_PRESETS.mid;
  if (presetKey === 'original' && src.startsWith('data:')) return src;
  let img;
  try {
    img = await loadImage(src);
  } catch (_) {
    return src; // CORS 등으로 실패 시 원본 src 유지
  }
  if (!preset.maxW) {
    // 원본: 그대로 캔버스 통과(가능한 경우)만
    try {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext('2d').drawImage(img, 0, 0);
      return c.toDataURL('image/png');
    } catch (_) {
      return src;
    }
  }
  const ratio = Math.min(preset.maxW / img.naturalWidth, preset.maxH / img.naturalHeight, 1);
  const w = Math.max(1, Math.round(img.naturalWidth * ratio));
  const h = Math.max(1, Math.round(img.naturalHeight * ratio));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  try {
    return canvas.toDataURL(preset.format || 'image/webp', preset.quality);
  } catch (_) {
    return src;
  }
}

// 화자→URL 맵을 품질 프리셋 적용한 dataURL 맵으로 변환
export async function processProfileMap(nameUrlMap, presetKey, onProgress) {
  const out = {};
  let i = 0;
  const total = nameUrlMap.size;
  for (const [name, url] of nameUrlMap) {
    out[name] = await processImage(url, presetKey);
    i++;
    if (onProgress) onProgress(i, total);
  }
  return out;
}
