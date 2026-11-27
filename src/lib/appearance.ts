import { DEFAULT_MESSAGE_COLORS, MESSAGE_ROLES } from './types.ts';
import type { MessageColors, MessageRole } from './types.ts';

export function normalizeMessageColors(value: unknown): MessageColors {
  const saved = value && typeof value === 'object' ? value as Partial<MessageColors> : {};
  const colors = { light: { ...DEFAULT_MESSAGE_COLORS.light }, dark: { ...DEFAULT_MESSAGE_COLORS.dark } };
  for (const theme of ['light', 'dark'] as const) {
    for (const role of MESSAGE_ROLES) {
      const color = saved[theme]?.[role];
      if (typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color)) colors[theme][role] = color.toLowerCase();
    }
  }
  return colors;
}

export function messageRole(role: string): MessageRole | null {
  if (['user', 'human'].includes(role)) return 'user';
  if (['assistant', 'ai', 'model'].includes(role)) return 'assistant';
  if (['tool', 'function'].includes(role)) return 'tool';
  if (['system', 'developer'].includes(role)) return 'system';
  return null;
}

export function messageIndex(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : fallback;
}

export function readableText(background: string): string {
  const channels = background.slice(1).match(/../g)!.map(hex => {
    const v = parseInt(hex, 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const luminance = channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  return luminance > 0.179 ? '#000000' : '#ffffff';
}
