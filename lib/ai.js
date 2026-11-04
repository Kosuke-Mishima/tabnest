// タブのカテゴリ分け。Chrome内蔵のGemini Nano（Prompt API）を優先し、
// 使えない・失敗した場合は Gemini API にフォールバックする。
// Prompt API はサービスワーカーでは使えないため、サイドパネル（ドキュメント）から呼び出す。

import { getApiKey, getSettings } from './storage.js';

export const GROUP_COLORS = ['grey', 'blue', 'red', 'yellow', 'green', 'pink', 'purple', 'cyan', 'orange'];

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    groups: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          color: { type: 'string', enum: GROUP_COLORS },
          tabs: { type: 'array', items: { type: 'integer' } }
        },
        required: ['name', 'color', 'tabs']
      }
    }
  },
  required: ['groups']
};

const MAX_TITLE = 80;

function describeTab(tab, index) {
  let where = '';
  try {
    const u = new URL(tab.url || tab.pendingUrl || '');
    where = u.hostname + u.pathname.slice(0, 40);
  } catch { /* chrome:// など */ }
  const title = (tab.title || '').replace(/\s+/g, ' ').slice(0, MAX_TITLE);
  return `${index}: ${title} | ${where}`;
}

function languageName() {
  const lang = chrome.i18n.getUILanguage().toLowerCase();
  return lang.startsWith('ja') ? 'Japanese' : 'English';
}

export function buildPrompt(tabs, existingGroupNames) {
  const lines = tabs.map((t, i) => describeTab(t, i)).join('\n');
  const existing = existingGroupNames.length
    ? `Existing groups (reuse these exact names when a tab fits): ${existingGroupNames.join(', ')}\n`
    : '';
  return [
    'You organize browser tabs into topical groups.',
    'Group the tabs below by topic or task (e.g. a project, a product being researched, a trip, a tool).',
    'Rules:',
    `- Group names: short (1-3 words), in ${languageName()}.`,
    '- Use as few groups as sensible; do not create a group per tab.',
    '- Every tab index must appear in exactly one group.',
    `- color must be one of: ${GROUP_COLORS.join(', ')}. Use different colors for different groups.`,
    existing,
    'Tabs (index: title | url):',
    lines
  ].join('\n');
}

// ---- Gemini Nano (Chrome built-in Prompt API) ----

const NANO_OPTIONS = {
  expectedInputs: [{ type: 'text', languages: ['en', 'ja'] }],
  expectedOutputs: [{ type: 'text', languages: ['en', 'ja'] }]
};

export async function nanoAvailability() {
  if (typeof globalThis.LanguageModel === 'undefined') return 'unavailable';
  try {
    return await LanguageModel.availability(NANO_OPTIONS);
  } catch {
    return 'unavailable';
  }
}

async function classifyWithNano(prompt, onStatus) {
  const availability = await nanoAvailability();
  if (availability === 'unavailable') throw new Error('Gemini Nano is not available on this device');
  // 'downloadable' / 'downloading' の場合、create() がダウンロードを開始する（ユーザー操作が必要）
  const session = await LanguageModel.create({
    ...NANO_OPTIONS,
    monitor(m) {
      m.addEventListener('downloadprogress', (e) => onStatus?.('download', Math.round(e.loaded * 100)));
    }
  });
  try {
    const text = await session.prompt(prompt, { responseConstraint: RESPONSE_SCHEMA });
    return JSON.parse(text);
  } finally {
    session.destroy();
  }
}

// ---- Gemini API (cloud) ----

async function classifyWithGeminiApi(prompt, model, apiKey) {
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
          temperature: 0.2
        }
      })
    }
  );
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Gemini API ${res.status}: ${body.slice(0, 300)}`);
  }
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
  return JSON.parse(text);
}

// AIの出力を検証し、不正なインデックスや重複を取り除く
export function sanitize(result, tabCount, minGroupSize) {
  const used = new Set();
  const groups = [];
  for (const g of result?.groups || []) {
    const name = String(g?.name || '').trim().slice(0, 40);
    if (!name) continue;
    const tabs = [...new Set(g.tabs || [])].filter(
      (i) => Number.isInteger(i) && i >= 0 && i < tabCount && !used.has(i)
    );
    if (tabs.length < minGroupSize) continue;
    tabs.forEach((i) => used.add(i));
    const color = GROUP_COLORS.includes(g.color) ? g.color : GROUP_COLORS[groups.length % GROUP_COLORS.length];
    const same = groups.find((x) => x.name === name);
    if (same) same.tabs.push(...tabs);
    else groups.push({ name, color, tabs });
  }
  return groups;
}

/**
 * タブを分類する。
 * @returns {Promise<{groups: {name, color, tabs: number[]}[], engine: 'nano'|'api'}>}
 */
export async function classifyTabs(tabs, existingGroupNames, onStatus) {
  const settings = await getSettings();
  const prompt = buildPrompt(tabs, existingGroupNames);
  const errors = [];

  if (settings.aiMode === 'auto' || settings.aiMode === 'nano') {
    try {
      onStatus?.('engine', 'nano');
      const raw = await classifyWithNano(prompt, onStatus);
      return { groups: sanitize(raw, tabs.length, settings.minGroupSize), engine: 'nano' };
    } catch (e) {
      errors.push(`Gemini Nano: ${e.message}`);
      if (settings.aiMode === 'nano') throw new Error(errors.join('\n'));
    }
  }

  const apiKey = await getApiKey();
  if (!apiKey) {
    errors.push('Gemini API: API key is not set');
    throw Object.assign(new Error(errors.join('\n')), { code: 'NO_API_KEY' });
  }
  onStatus?.('engine', 'api');
  const raw = await classifyWithGeminiApi(prompt, settings.geminiModel, apiKey);
  return { groups: sanitize(raw, tabs.length, settings.minGroupSize), engine: 'api' };
}
