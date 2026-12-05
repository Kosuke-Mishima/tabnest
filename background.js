import { DEFAULT_FAVORITES, getFavorites, saveFavorites } from './lib/storage.js';
import { restorePinned, forget } from './lib/split-pin.js';

// ツールバーのアイコンをクリックするとサイドパネルを開く
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason === 'install') {
    const favs = await getFavorites();
    if (favs.length === 0) await saveFavorites(DEFAULT_FAVORITES);
  }
});

// 画面分割が解除されたら（TabNest以外での解除や、相手のタブを閉じた場合も含む）固定状態を元に戻す
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if ('splitViewId' in changeInfo && tab.splitViewId === -1) restorePinned(tabId);
});
chrome.tabs.onRemoved.addListener((tabId) => forget(tabId));
