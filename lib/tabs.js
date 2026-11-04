// タブ操作（Clean up / Favorites）

import { classifyTabs } from './ai.js';
import { getSettings } from './storage.js';

const NO_GROUP = -1; // chrome.tabGroups.TAB_GROUP_ID_NONE

export function originOf(url) {
  try {
    return new URL(url).origin;
  } catch {
    return '';
  }
}

export function isWebUrl(url) {
  return /^https?:\/\//.test(url || '');
}

export function matchesFavorite(tab, fav) {
  const url = tab.url || tab.pendingUrl || '';
  return isWebUrl(url) && originOf(url) === originOf(fav.url);
}

/** Favoriteを開く：同じサイトのタブが現在のウィンドウにあれば切り替え、なければ固定タブで開く */
export async function openFavorite(fav, windowId) {
  const tabs = await chrome.tabs.query({ windowId });
  const existing = tabs.find((t) => matchesFavorite(t, fav));
  if (existing) {
    await chrome.tabs.update(existing.id, { active: true });
    return existing;
  }
  return chrome.tabs.create({ url: fav.url, windowId, pinned: true, active: true });
}

/**
 * Clean up：グループに属していない通常タブをAIで分類してグループ化する。
 * 固定タブ・Favoritesのタブ・chrome:// などのページは対象外。
 * @returns {Promise<{groups: {name:string, count:number}[], tabIds:number[], engine:string}>}
 */
export async function cleanUp(windowId, favorites, onStatus) {
  const settings = await getSettings();
  const tabs = await chrome.tabs.query({ windowId });
  const candidates = tabs.filter(
    (t) =>
      !t.pinned &&
      t.groupId === NO_GROUP &&
      isWebUrl(t.url) &&
      !favorites.some((f) => matchesFavorite(t, f))
  );
  if (candidates.length < settings.minGroupSize) {
    return { groups: [], tabIds: [], engine: null };
  }

  const existingGroups = await chrome.tabGroups.query({ windowId });
  const existingNames = existingGroups.map((g) => g.title).filter(Boolean);
  const { groups, engine } = await classifyTabs(candidates, existingNames, onStatus);

  // AIの処理中に閉じられたタブを除外する
  const aliveIds = new Set((await chrome.tabs.query({ windowId })).map((t) => t.id));
  const result = [];
  const groupedIds = [];

  for (const g of groups) {
    const tabIds = g.tabs.map((i) => candidates[i].id).filter((id) => aliveIds.has(id));
    if (tabIds.length === 0) continue;
    const match = existingGroups.find((e) => e.title === g.name);
    if (match) {
      await chrome.tabs.group({ tabIds, groupId: match.id });
    } else {
      const groupId = await chrome.tabs.group({ tabIds, createProperties: { windowId } });
      await chrome.tabGroups.update(groupId, {
        title: g.name,
        color: g.color,
        collapsed: settings.collapseAfterCleanup
      });
    }
    groupedIds.push(...tabIds);
    result.push({ name: g.name, count: tabIds.length });
  }
  return { groups: result, tabIds: groupedIds, engine };
}

/** 直前の Clean up を取り消す */
export async function undoCleanUp(tabIds) {
  const alive = new Set((await chrome.tabs.query({})).map((t) => t.id));
  const ids = tabIds.filter((id) => alive.has(id));
  if (ids.length) await chrome.tabs.ungroup(ids);
}
