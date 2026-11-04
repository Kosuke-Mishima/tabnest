import { DEFAULT_FAVORITES, getFavorites, saveFavorites } from './lib/storage.js';

// ツールバーのアイコンをクリックするとサイドパネルを開く
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason === 'install') {
    const favs = await getFavorites();
    if (favs.length === 0) await saveFavorites(DEFAULT_FAVORITES);
  }
});
