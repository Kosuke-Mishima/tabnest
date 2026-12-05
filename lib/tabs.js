// タブ操作（Clean up / Favorites）

import { classifyTabs } from './ai.js';
import { getSettings } from './storage.js';
import { rememberPinned, restorePinned } from './split-pin.js';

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

// ---------------- 並べ替え・グループへの移動 ----------------
// 固定タブと通常タブの境界をまたぐ移動、固定タブのグループ化はChromeの仕様上できないため無視する。

/** タブを別のタブの前（after=falseのとき）か後ろに移動し、移動先のグループに合わせる */
export async function moveTabRelative(tabId, targetId, after) {
  if (tabId === targetId) return;
  const [src0, tgt0] = await Promise.all([chrome.tabs.get(tabId), chrome.tabs.get(targetId)]);
  if (src0.pinned !== tgt0.pinned) return;

  // 先に所属グループを合わせる
  if (!tgt0.pinned && src0.groupId !== tgt0.groupId) {
    if (tgt0.groupId === NO_GROUP) await chrome.tabs.ungroup(tabId);
    else await chrome.tabs.group({ tabIds: tabId, groupId: tgt0.groupId });
  }

  const [src, tgt] = await Promise.all([chrome.tabs.get(tabId), chrome.tabs.get(targetId)]);
  let index = after ? tgt.index + 1 : tgt.index;
  if (src.index < index) index -= 1;
  if (index !== src.index) await chrome.tabs.move(tabId, { index });

  // グループの境界に置いた場合、Chromeが別のグループに入れることがあるので補正する
  const moved = await chrome.tabs.get(tabId);
  if (!moved.pinned && moved.groupId !== tgt.groupId) {
    if (tgt.groupId === NO_GROUP) await chrome.tabs.ungroup(tabId);
    else await chrome.tabs.group({ tabIds: tabId, groupId: tgt.groupId });
  }
}

/** タブをグループの末尾に追加する */
export async function moveTabToGroup(tabId, groupId) {
  const tab = await chrome.tabs.get(tabId);
  if (tab.pinned || tab.groupId === groupId) return;
  await chrome.tabs.group({ tabIds: tabId, groupId });
  // 隣接していた場合は先頭に入るため、末尾に移動する
  const range = await groupRange(tab.windowId, groupId);
  const moved = await chrome.tabs.get(tabId);
  if (moved.index !== range.last) await chrome.tabs.move(tabId, { index: range.last });
}

/** タブを一覧の末尾（グループ外）に移動する */
export async function moveTabToEnd(tabId) {
  const tab = await chrome.tabs.get(tabId);
  if (tab.pinned) return;
  if (tab.groupId !== NO_GROUP) await chrome.tabs.ungroup(tabId);
  await chrome.tabs.move(tabId, { index: -1 });
}

async function groupRange(windowId, groupId) {
  const tabs = (await chrome.tabs.query({ windowId })).filter((t) => t.groupId === groupId);
  return { first: tabs[0].index, last: tabs[tabs.length - 1].index, count: tabs.length };
}

/** グループ全体を、指定タブ（またはそのタブが属するグループ）の前か後ろに移動する */
export async function moveGroupRelative(groupId, targetId, after) {
  const tgt = await chrome.tabs.get(targetId);
  if (tgt.pinned || tgt.groupId === groupId) return;
  const src = await groupRange(tgt.windowId, groupId);

  let anchor;
  if (tgt.groupId === NO_GROUP) {
    anchor = after ? tgt.index + 1 : tgt.index;
  } else {
    // 他のグループの途中には入れられないので、そのグループの前後に置く
    const other = await groupRange(tgt.windowId, tgt.groupId);
    anchor = after ? other.last + 1 : other.first;
  }
  const index = src.first < anchor ? anchor - src.count : anchor;
  if (index !== src.first) await chrome.tabGroups.move(groupId, { index });
}

/** グループを一覧の末尾に移動する */
export async function moveGroupToEnd(groupId) {
  await chrome.tabGroups.move(groupId, { index: -1 });
}

// ---------------- 画面分割（Chrome 155以降の Split View API） ----------------
// Chromeの分割ビューは2タブまで。分割する2タブは隣同士で、固定状態が同じである必要がある。

export const SPLIT_NONE = -1; // chrome.tabs.SPLIT_VIEW_ID_NONE

export function splitSupported() {
  return typeof chrome.tabs.createSplit === 'function';
}

/** 既存のタブと分割する。相手のタブは元のタブの右隣（同じグループ）に移動する */
export async function splitWithTab(tabId, otherId) {
  const [src, other] = await Promise.all([chrome.tabs.get(tabId), chrome.tabs.get(otherId)]);
  if (src.splitViewId !== SPLIT_NONE) throw new Error('This tab is already split');
  if (other.splitViewId !== SPLIT_NONE) throw new Error('The selected tab is already split');
  if (other.pinned !== src.pinned) {
    // 分割の解除時に元の固定状態へ戻すため記録しておく
    await rememberPinned(otherId, other.pinned);
    await chrome.tabs.update(otherId, { pinned: src.pinned });
  }
  await moveTabRelative(otherId, tabId, true);
  await chrome.tabs.createSplit([tabId, otherId]);
  await chrome.tabs.update(tabId, { active: true });
}

/** 新しいタブ（タブ追加時と同じ新しいタブのページ）と分割する */
export async function splitWithNewTab(tabId) {
  const src = await chrome.tabs.get(tabId);
  if (src.splitViewId !== SPLIT_NONE) throw new Error('This tab is already split');
  const created = await chrome.tabs.create({ splitWithTabId: tabId, active: true });
  // 固定タブと分割すると新しいタブも固定されるため、解除時に外せるよう記録する
  if (created.pinned) await rememberPinned(created.id, false);
}

export async function unsplit(splitViewId) {
  const tabs = await chrome.tabs.query({});
  const members = tabs.filter((t) => t.splitViewId === splitViewId).map((t) => t.id);
  await chrome.tabs.unsplit(splitViewId);
  // 通常はバックグラウンドが解除を検知して戻すが、念のためここでも戻す
  for (const id of members) await restorePinned(id);
}
