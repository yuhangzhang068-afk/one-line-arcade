/**
 * 动效适配层：用 motion 的轻量 WAAPI 动画入口（motion/mini，MIT）替代手写 CSS 关键帧。
 * 所有函数都遵循 prefers-reduced-motion：开启减少动态效果时直接跳过，元素保持最终状态。
 */
import { animate } from 'motion/mini';

function reduceMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** 新卡带从压带机吐出：从压板下落到卡槽（替代原 CSS @keyframes cart-press-out）。 */
export function animateCartOut(el: HTMLElement | null): void {
  if (!el || reduceMotion()) return;
  animate(
    el,
    { opacity: [0, 1], transform: ['translateY(-22px)', 'translateY(0px)'] },
    { duration: 0.42, ease: 'easeOut' }
  );
}

/** 结算卡入场：上浮 + 淡入 + 微缩放。 */
export function animateEndCard(el: HTMLElement | null): void {
  if (!el || reduceMotion()) return;
  animate(
    el,
    { opacity: [0, 1], transform: ['translateY(12px) scale(0.97)', 'translateY(0px) scale(1)'] },
    { duration: 0.26, ease: 'easeOut' }
  );
}

/** 轻量按压反馈（按钮点下时缩放）：给压带机主按钮用。 */
export function animatePressTap(el: HTMLElement | null): void {
  if (!el || reduceMotion()) return;
  animate(el, { transform: ['scale(1)', 'scale(0.96)', 'scale(1)'] }, { duration: 0.18, ease: 'easeOut' });
}

/** 点击处的像素火花：给每次操作一个看得见的回应。 */
export function burst(x: number, y: number): void {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const el = document.createElement('span');
  el.className = 'tap-burst';
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.setAttribute('aria-hidden', 'true');
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 350);
}
