// 画面分割のために固定状態を変えたタブを記録し、分割が解除されたら元に戻す。
// Chromeでは固定タブと通常タブを分割できないため、相手のタブの固定状態を一時的に合わせている。
// 記録はブラウザを閉じると消える chrome.storage.session に置く。

const KEY = 'splitPinRestore';

async function load() {
  const { [KEY]: map } = await chrome.storage.session.get(KEY);
  return map || {};
}

/** タブの元の固定状態を記録する */
export async function rememberPinned(tabId, originalPinned) {
  const map = await load();
  map[tabId] = originalPinned;
  await chrome.storage.session.set({ [KEY]: map });
}

/** 記録があれば固定状態を元に戻し、記録を消す */
export async function restorePinned(tabId) {
  const map = await load();
  if (!(tabId in map)) return;
  const pinned = map[tabId];
  delete map[tabId];
  await chrome.storage.session.set({ [KEY]: map });
  try {
    const tab = await chrome.tabs.get(tabId);
    if (tab.splitViewId === -1 && tab.pinned !== pinned) await chrome.tabs.update(tabId, { pinned });
  } catch {
    // タブが閉じられている
  }
}

export async function forget(tabId) {
  const map = await load();
  if (!(tabId in map)) return;
  delete map[tabId];
  await chrome.storage.session.set({ [KEY]: map });
}
