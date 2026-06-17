// themes.js — 로그 테마 정의 (12종)
// 각 테마는 CSS 변수 묶음. data-theme 속성으로 .ccl-log 컨테이너에 적용된다.
// CSS 변수는 themes.css 와 함께 동작한다.

export const THEMES = [
  { id: 'basic', name: '기본', vars: {
    '--bg': '#f5f6fb', '--fg': '#333333', '--accent': '#868bab', '--line': 'rgba(0,0,0,.08)',
    '--name': '#5b5f86', '--sys-bg': '#b1b5cd', '--sys-fg': '#ffffff', '--bubble': '#ffffff' } },
  { id: 'dark', name: '다크', vars: {
    '--bg': '#1c1c22', '--fg': '#e6e6ee', '--accent': '#7c83ff', '--line': 'rgba(255,255,255,.08)',
    '--name': '#aab0ff', '--sys-bg': '#33343f', '--sys-fg': '#cfd2ff', '--bubble': '#26262e' } },
  { id: 'ccfolia', name: '코코포리아', vars: {
    '--bg': '#27262c', '--fg': '#ffffff', '--accent': '#3a3942', '--line': 'rgba(255,255,255,.07)',
    '--name': '#ffffff', '--sys-bg': '#1f1e24', '--sys-fg': '#cfcfd6', '--bubble': '#34333b' } },
  { id: 'roll20', name: '롤20', vars: {
    '--bg': '#f1f1f1', '--fg': '#222222', '--accent': '#3f9b3f', '--line': '#e2e2e2',
    '--name': '#1f6f1f', '--sys-bg': '#e8e8e8', '--sys-fg': '#444444', '--bubble': '#ffffff' } },
  { id: 'novel', name: '소설', vars: {
    '--bg': '#fbf7ef', '--fg': '#2b2620', '--accent': '#a98c5a', '--line': 'rgba(0,0,0,.07)',
    '--name': '#8a6d3b', '--sys-bg': '#efe6d4', '--sys-fg': '#6b5c3e', '--bubble': '#fffdf8' } },
  { id: 'sepia', name: '세피아', vars: {
    '--bg': '#efe2cf', '--fg': '#4a3826', '--accent': '#b07d4b', '--line': 'rgba(74,56,38,.12)',
    '--name': '#8c5a2b', '--sys-bg': '#dcc6a6', '--sys-fg': '#5c4322', '--bubble': '#f7eddc' } },
  { id: 'pastel', name: '파스텔', vars: {
    '--bg': '#fdeef4', '--fg': '#5b4a55', '--accent': '#f2a7c3', '--line': 'rgba(0,0,0,.06)',
    '--name': '#d6749e', '--sys-bg': '#ffe1ee', '--sys-fg': '#a85c7c', '--bubble': '#ffffff' } },
  { id: 'neon', name: '네온', vars: {
    '--bg': '#0c0c16', '--fg': '#d7f9ff', '--accent': '#00e5ff', '--line': 'rgba(0,229,255,.2)',
    '--name': '#ff48c4', '--sys-bg': '#15162a', '--sys-fg': '#7cffd0', '--bubble': '#141430' } },
  { id: 'minimal', name: '미니멀', vars: {
    '--bg': '#ffffff', '--fg': '#1a1a1a', '--accent': '#1a1a1a', '--line': '#ededed',
    '--name': '#000000', '--sys-bg': '#f3f3f3', '--sys-fg': '#666666', '--bubble': '#fafafa' } },
  { id: 'terminal', name: '터미널', vars: {
    '--bg': '#0a0e0a', '--fg': '#7CFC8A', '--accent': '#39ff14', '--line': 'rgba(124,252,138,.18)',
    '--name': '#b6ff9e', '--sys-bg': '#0f1a0f', '--sys-fg': '#6fdc6f', '--bubble': '#0d140d' } },
  { id: 'ocean', name: '오션', vars: {
    '--bg': '#eaf4fb', '--fg': '#1e3a4c', '--accent': '#2f88c4', '--line': 'rgba(30,58,76,.1)',
    '--name': '#1f6f9e', '--sys-bg': '#cfe6f5', '--sys-fg': '#1e5273', '--bubble': '#ffffff' } },
  { id: 'vintage', name: '빈티지', vars: {
    '--bg': '#26211c', '--fg': '#e7dcc6', '--accent': '#c9a24b', '--line': 'rgba(231,220,198,.12)',
    '--name': '#d8b25e', '--sys-bg': '#322a22', '--sys-fg': '#c9b88f', '--bubble': '#2f2820' } },
  { id: 'midnight', name: '미드나잇', vars: {
    '--bg': '#10131f', '--fg': '#c7d0ff', '--accent': '#5468ff', '--line': 'rgba(199,208,255,.1)',
    '--name': '#8ea2ff', '--sys-bg': '#1a1f33', '--sys-fg': '#9fb0ff', '--bubble': '#171c2e' } },
  { id: 'sakura', name: '벚꽃', vars: {
    '--bg': '#fff5f7', '--fg': '#5a3d44', '--accent': '#ff8fab', '--line': 'rgba(0,0,0,.05)',
    '--name': '#e35d7c', '--sys-bg': '#ffe3ea', '--sys-fg': '#b65670', '--bubble': '#fffafb' } },
];

export function applyTheme(el, themeId) {
  const theme = THEMES.find((t) => t.id === themeId) || THEMES[0];
  el.setAttribute('data-theme', theme.id);
  for (const [k, v] of Object.entries(theme.vars)) el.style.setProperty(k, v);
  return theme;
}
