import { localize, t } from './lib/i18n.js';
import { getFavorites, saveFavorites } from './lib/storage.js';
import {
  cleanUp, undoCleanUp, openFavorite, matchesFavorite, isWebUrl,
  moveTabRelative, moveTabToGroup, moveTabToEnd, moveGroupRelative, moveGroupToEnd,
  splitSupported, splitWithTab, splitWithNewTab, unsplit, SPLIT_NONE
} from './lib/tabs.js';

localize();

const $ = (id) => document.getElementById(id);
const favicon = (url) =>
  chrome.runtime.getURL(`/_favicon/?pageUrl=${encodeURIComponent(url)}&size=32`);

let windowId;
let favorites = [];
let lastCleanupTabIds = [];

// ---------------- Favorites ----------------

async function renderFavorites() {
  const tabs = await chrome.tabs.query({ windowId });
  const active = tabs.find((x) => x.active);
  const grid = $('favGrid');
  grid.replaceChildren();
  $('favEmpty').hidden = favorites.length > 0;

  favorites.forEach((fav, index) => {
    const li = $('favTpl').content.firstElementChild.cloneNode(true);
    li.dataset.index = index;
    li.title = `${fav.title}\n${t('favHint')}`;
    li.querySelector('img').src = favicon(fav.url);
    if (tabs.some((x) => matchesFavorite(x, fav))) li.classList.add('open');
    if (active && matchesFavorite(active, fav)) li.classList.add('active');

    li.querySelector('.fav-btn').addEventListener('click', () => openFavorite(fav, windowId));
    li.addEventListener('contextmenu', async (e) => {
      e.preventDefault();
      if (confirm(t('confirmRemoveFavorite', [fav.title]))) {
        favorites.splice(index, 1);
        await saveFavorites(favorites);
      }
    });

    // ドラッグで並び替え
    li.addEventListener('dragstart', (e) => {
      li.classList.add('dragging');
      e.dataTransfer.setData('text/plain', String(index));
    });
    li.addEventListener('dragend', () => li.classList.remove('dragging'));
    li.addEventListener('dragover', (e) => { e.preventDefault(); li.classList.add('drop-target'); });
    li.addEventListener('dragleave', () => li.classList.remove('drop-target'));
    li.addEventListener('drop', async (e) => {
      e.preventDefault();
      li.classList.remove('drop-target');
      const from = Number(e.dataTransfer.getData('text/plain'));
      if (Number.isNaN(from) || from === index) return;
      const [moved] = favorites.splice(from, 1);
      favorites.splice(index, 0, moved);
      await saveFavorites(favorites);
    });

    grid.append(li);
  });
}

$('addFavorite').addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ windowId, active: true });
  if (!tab || !isWebUrl(tab.url)) {
    showStatus(t('cannotAddFavorite'), { error: true });
    return;
  }
  if (favorites.some((f) => matchesFavorite(tab, f))) {
    showStatus(t('alreadyFavorite'));
    return;
  }
  favorites.push({ id: crypto.randomUUID(), url: tab.url, title: tab.title || tab.url });
  await saveFavorites(favorites);
  // Favoriteにしたタブは左端に固定する
  if (!tab.pinned) await chrome.tabs.update(tab.id, { pinned: true });
});

// ---------------- Clean up ----------------

function showStatus(text, { error = false, undo = false, settings = false } = {}) {
  $('status').hidden = false;
  $('status').classList.toggle('error', error);
  $('statusText').textContent = text;
  $('undoBtn').hidden = !undo;
  $('settingsLink').hidden = !settings;
}

$('cleanupBtn').addEventListener('click', async () => {
  const btn = $('cleanupBtn');
  btn.disabled = true;
  showStatus(t('analyzing'));
  try {
    const result = await cleanUp(windowId, favorites, (kind, value) => {
      if (kind === 'engine') showStatus(t(value === 'nano' ? 'analyzingNano' : 'analyzingApi'));
      if (kind === 'download') showStatus(t('downloadingModel', [String(value)]));
    });
    if (result.groups.length === 0) {
      showStatus(t('nothingToGroup'));
      return;
    }
    lastCleanupTabIds = result.tabIds;
    const summary = result.groups.map((g) => `${t('bullet')}${g.name} (${g.count})`).join('\n');
    const engine = result.engine === 'nano' ? 'Gemini Nano' : 'Gemini API';
    showStatus(`${t('cleanupDone', [String(result.tabIds.length), engine])}\n${summary}`, { undo: true });
  } catch (e) {
    console.error(e);
    const noKey = e.code === 'NO_API_KEY';
    showStatus(noKey ? t('needApiKey') : `${t('cleanupFailed')}\n${e.message}`, { error: true, settings: true });
  } finally {
    btn.disabled = false;
  }
});

$('undoBtn').addEventListener('click', async () => {
  await undoCleanUp(lastCleanupTabIds);
  lastCleanupTabIds = [];
  showStatus(t('undone'));
});

const openOptions = () => chrome.runtime.openOptionsPage();
$('settingsLink').addEventListener('click', openOptions);
$('optionsBtn').addEventListener('click', openOptions);

// ---------------- 縦型タブ一覧 ----------------

function tabItem(tab) {
  const li = document.createElement('li');
  li.className = 'tab' + (tab.active ? ' active' : '');
  li.title = tab.title || tab.url;
  li.draggable = true;
  li.dataset.tabId = tab.id;

  const img = document.createElement('img');
  img.alt = '';
  img.src = favicon(tab.url || tab.pendingUrl || '');
  const title = document.createElement('span');
  title.className = 'title';
  title.textContent = tab.title || tab.url;
  li.append(img, title);

  if (tab.pinned) {
    const pin = document.createElement('span');
    pin.className = 'pin';
    pin.textContent = '📌';
    li.append(pin);
  }
  if (splitSupported()) {
    const inSplit = tab.splitViewId !== SPLIT_NONE;
    if (inSplit) {
      li.classList.add('in-split');
      li.dataset.split = tab.splitViewId;
    }
    const split = document.createElement('button');
    split.className = 'row-btn split-btn' + (inSplit ? ' on' : '');
    split.textContent = inSplit ? '⊟' : '◫';
    split.title = t(inSplit ? 'unsplit' : 'splitView');
    split.addEventListener('click', (e) => {
      e.stopPropagation();
      if (inSplit) run(() => unsplit(tab.splitViewId));
      else openSplitPicker(tab);
    });
    li.append(split);
  }
  const close = document.createElement('button');
  close.className = 'row-btn close';
  close.textContent = '×';
  close.title = t('closeTab');
  close.addEventListener('click', (e) => {
    e.stopPropagation();
    chrome.tabs.remove(tab.id);
  });
  li.append(close);
  li.addEventListener('click', () => chrome.tabs.update(tab.id, { active: true }));
  return li;
}

async function renderTabs() {
  const [tabs, groups] = await Promise.all([
    chrome.tabs.query({ windowId }),
    chrome.tabGroups.query({ windowId })
  ]);
  const groupMap = new Map(groups.map((g) => [g.id, g]));
  const list = $('tabList');
  list.replaceChildren();
  $('tabCount').textContent = String(tabs.length);

  let currentGroupEl = null;
  let currentGroupId = null;
  for (const tab of tabs) {
    if (tab.groupId === -1) {
      currentGroupEl = null;
      currentGroupId = null;
      list.append(tabItem(tab));
      continue;
    }
    if (tab.groupId !== currentGroupId) {
      const g = groupMap.get(tab.groupId);
      currentGroupId = tab.groupId;
      const wrap = document.createElement('li');
      wrap.className = 'group' + (g?.collapsed ? ' collapsed' : '');
      const head = document.createElement('div');
      head.className = 'group-head';
      head.draggable = true;
      head.dataset.groupId = tab.groupId;
      head.innerHTML = '<span class="chev">▾</span><span class="swatch"></span><span class="name"></span><span class="n"></span>';
      head.querySelector('.swatch').classList.add(`c-${g?.color || 'grey'}`);
      head.querySelector('.name').textContent = g?.title || t('untitledGroup');
      head.addEventListener('click', () =>
        chrome.tabGroups.update(tab.groupId, { collapsed: !g?.collapsed })
      );
      currentGroupEl = document.createElement('ul');
      currentGroupEl.className = 'group-tabs';
      wrap.append(head, currentGroupEl);
      list.append(wrap);
    }
    currentGroupEl.append(tabItem(tab));
    const n = currentGroupEl.parentElement.querySelector('.n');
    n.textContent = String(currentGroupEl.children.length);
  }

  // 分割中の2タブを1組として表示する
  list.querySelectorAll('.in-split').forEach((el) => {
    const prev = el.previousElementSibling;
    const next = el.nextElementSibling;
    if (prev?.dataset.split !== el.dataset.split) el.classList.add('split-first');
    if (next?.dataset.split !== el.dataset.split) el.classList.add('split-last');
  });

  // 一覧の末尾（グループの外）へのドロップ用
  const end = document.createElement('li');
  end.className = 'drop-end';
  end.dataset.dropEnd = '1';
  end.textContent = t('dropToEnd');
  list.append(end);
}

// ---------------- 画面分割 ----------------

async function run(fn) {
  try {
    await fn();
  } catch (err) {
    console.error(err);
    showStatus(`${t('splitFailed')}\n${err.message}`, { error: true });
  }
}

let pickerSource = null;

async function openSplitPicker(tab) {
  pickerSource = tab;
  const tabs = await chrome.tabs.query({ windowId });
  const candidates = tabs.filter((x) => x.id !== tab.id && x.splitViewId === SPLIT_NONE);
  const list = $('pickerList');
  list.replaceChildren();

  const newItem = document.createElement('li');
  newItem.className = 'pick new';
  newItem.tabIndex = 0;
  newItem.innerHTML = '<span class="plus">＋</span><span class="title"></span>';
  newItem.querySelector('.title').textContent = t('splitNewTab');
  newItem.addEventListener('click', () => choose(() => splitWithNewTab(tab.id)));
  list.append(newItem);

  for (const c of candidates) {
    const li = document.createElement('li');
    li.className = 'pick';
    li.tabIndex = 0;
    li.dataset.search = `${c.title || ''} ${c.url || ''}`.toLowerCase();
    const img = document.createElement('img');
    img.alt = '';
    img.src = favicon(c.url || c.pendingUrl || '');
    const title = document.createElement('span');
    title.className = 'title';
    title.textContent = c.title || c.url;
    li.append(img, title);
    li.addEventListener('click', () => choose(() => splitWithTab(tab.id, c.id)));
    list.append(li);
  }

  $('pickerSourceTitle').textContent = tab.title || tab.url;
  $('pickerSearch').value = '';
  $('picker').hidden = false;
  $('pickerSearch').focus();
}

function closePicker() {
  $('picker').hidden = true;
  pickerSource = null;
}

async function choose(fn) {
  closePicker();
  await run(fn);
}

$('pickerSearch').addEventListener('input', () => {
  const q = $('pickerSearch').value.trim().toLowerCase();
  $('pickerList').querySelectorAll('.pick:not(.new)').forEach((li) => {
    li.hidden = q !== '' && !li.dataset.search.includes(q);
  });
});
$('pickerSearch').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    const first = [...$('pickerList').querySelectorAll('.pick:not(.new)')].find((li) => !li.hidden);
    (first || $('pickerList').querySelector('.pick.new'))?.click();
  }
});
$('pickerList').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.classList.contains('pick')) e.target.click();
});
$('pickerCancel').addEventListener('click', closePicker);
$('picker').addEventListener('click', (e) => { if (e.target === $('picker')) closePicker(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && pickerSource) closePicker(); });

// ---------------- ドラッグ＆ドロップ ----------------
// タブ：別のタブの上下に落とすと並べ替え（移動先のグループに入る/抜ける）、
//       グループ名に落とすとそのグループに追加、末尾の枠に落とすとグループ外の最後へ。
// グループ：グループ名をドラッグすると、グループごと並べ替え。

let drag = null;        // { type: 'tab' | 'group', id }
let dropTarget = null;  // { el, mode: 'before' | 'after' | 'into' | 'end' }

function clearDropMark() {
  if (dropTarget) dropTarget.el.classList.remove('drop-before', 'drop-after', 'drop-into', 'drop-over');
  dropTarget = null;
}

function resolveDrop(e) {
  const el = e.target.closest('.tab, .group-head, .drop-end');
  if (!el) return null;
  if (el.dataset.dropEnd) return { el, mode: 'end' };
  const rect = el.getBoundingClientRect();
  const lower = e.clientY > rect.top + rect.height / 2;
  if (el.classList.contains('group-head')) {
    const gid = Number(el.dataset.groupId);
    if (drag.type === 'group') return gid === drag.id ? null : { el, mode: 'before' };
    return { el, mode: 'into' };
  }
  const tabId = Number(el.dataset.tabId);
  if (drag.type === 'tab' && tabId === drag.id) return null;
  return { el, mode: lower ? 'after' : 'before' };
}

const list = $('tabList');

list.addEventListener('dragstart', (e) => {
  const head = e.target.closest('.group-head');
  const tab = e.target.closest('.tab');
  if (head) drag = { type: 'group', id: Number(head.dataset.groupId) };
  else if (tab) drag = { type: 'tab', id: Number(tab.dataset.tabId) };
  else return;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', '');
  (head || tab).classList.add('dragging');
  list.classList.add('is-dragging');
});

list.addEventListener('dragover', (e) => {
  if (!drag) return;
  const next = resolveDrop(e);
  if (!next) { clearDropMark(); return; }
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  if (dropTarget && dropTarget.el === next.el && dropTarget.mode === next.mode) return;
  clearDropMark();
  dropTarget = next;
  next.el.classList.add(next.mode === 'end' ? 'drop-over' : `drop-${next.mode}`);
});

list.addEventListener('dragleave', (e) => {
  if (!list.contains(e.relatedTarget)) clearDropMark();
});

list.addEventListener('drop', async (e) => {
  e.preventDefault();
  const target = dropTarget;
  const source = drag;
  clearDropMark();
  if (!target || !source) return;
  try {
    const { el, mode } = target;
    if (source.type === 'tab') {
      if (mode === 'end') await moveTabToEnd(source.id);
      else if (mode === 'into') await moveTabToGroup(source.id, Number(el.dataset.groupId));
      else await moveTabRelative(source.id, Number(el.dataset.tabId), mode === 'after');
    } else {
      if (mode === 'end') {
        await moveGroupToEnd(source.id);
      } else {
        // グループ名の上に落とした場合は、そのグループの先頭タブの前へ
        const targetTabId = el.classList.contains('group-head')
          ? Number(el.parentElement.querySelector('.tab').dataset.tabId)
          : Number(el.dataset.tabId);
        await moveGroupRelative(source.id, targetTabId, mode === 'after');
      }
    }
  } catch (err) {
    console.error(err);
    showStatus(`${t('moveFailed')}\n${err.message}`, { error: true });
  }
});

list.addEventListener('dragend', () => {
  clearDropMark();
  drag = null;
  list.classList.remove('is-dragging');
  list.querySelectorAll('.dragging').forEach((x) => x.classList.remove('dragging'));
  scheduleRender();
});

// ---------------- 更新の監視 ----------------

let renderQueued = false;
function scheduleRender() {
  if (renderQueued || drag) return; // ドラッグ中は再描画しない（終了時に描画）
  renderQueued = true;
  requestAnimationFrame(async () => {
    renderQueued = false;
    await Promise.all([renderTabs(), renderFavorites()]);
  });
}

for (const ev of ['onCreated', 'onRemoved', 'onUpdated', 'onMoved', 'onActivated', 'onAttached', 'onDetached']) {
  chrome.tabs[ev].addListener(scheduleRender);
}
for (const ev of ['onCreated', 'onRemoved', 'onUpdated', 'onMoved']) {
  chrome.tabGroups[ev].addListener(scheduleRender);
}
chrome.storage.onChanged.addListener(async (changes) => {
  if (changes.favorites) {
    favorites = changes.favorites.newValue || [];
    scheduleRender();
  }
});

(async function init() {
  windowId = (await chrome.windows.getCurrent()).id;
  favorites = await getFavorites();
  scheduleRender();
})();
