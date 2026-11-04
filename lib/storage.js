// 設定とFavoritesの保存。APIキーは同期させないため local に保存する。

export const DEFAULT_SETTINGS = {
  aiMode: 'auto',              // 'auto' = Gemini Nano優先→Gemini API / 'nano' / 'api'
  geminiModel: 'gemini-2.5-flash',
  minGroupSize: 2,             // これ未満のカテゴリはグループ化しない
  collapseAfterCleanup: false
};

export const DEFAULT_FAVORITES = [
  { id: 'gmail', url: 'https://mail.google.com/mail/u/0/', title: 'Gmail' },
  { id: 'gcal', url: 'https://calendar.google.com/calendar/u/0/r', title: 'Google Calendar' }
];

export async function getSettings() {
  const { settings } = await chrome.storage.sync.get('settings');
  return { ...DEFAULT_SETTINGS, ...(settings || {}) };
}

export async function saveSettings(patch) {
  const current = await getSettings();
  await chrome.storage.sync.set({ settings: { ...current, ...patch } });
}

export async function getApiKey() {
  const { geminiApiKey } = await chrome.storage.local.get('geminiApiKey');
  return geminiApiKey || '';
}

export async function saveApiKey(key) {
  await chrome.storage.local.set({ geminiApiKey: key.trim() });
}

export async function getFavorites() {
  const { favorites } = await chrome.storage.sync.get('favorites');
  return Array.isArray(favorites) ? favorites : [];
}

export async function saveFavorites(favorites) {
  await chrome.storage.sync.set({ favorites });
}
