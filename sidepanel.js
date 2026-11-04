import { localize, t } from './lib/i18n.js';
import { getFavorites, saveFavorites } from './lib/storage.js';
import { cleanUp, undoCleanUp, openFavorite, matchesFavorite, isWebUrl } from './lib/tabs.js';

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
    const summary = result.groups.map((g) => `・${g.name} (${g.count})`).join('\n');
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
  const close = document.createElement('button');
  close.className = 'close';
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
}

// ---------------- 更新の監視 ----------------

let renderQueued = false;
function scheduleRender() {
  if (renderQueued) return;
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
