import { localize, t } from './lib/i18n.js';
import { getSettings, saveSettings, getApiKey, saveApiKey, DEFAULT_SETTINGS } from './lib/storage.js';
import { nanoAvailability } from './lib/ai.js';

localize();
const $ = (id) => document.getElementById(id);

(async () => {
  const s = await getSettings();
  $('aiMode').value = s.aiMode;
  $('model').value = s.geminiModel;
  $('minGroupSize').value = s.minGroupSize;
  $('collapse').checked = s.collapseAfterCleanup;
  $('apiKey').value = await getApiKey();

  const status = await nanoAvailability();
  $('nanoStatus').textContent = t(`nano_${status}`);
})();

$('save').addEventListener('click', async () => {
  const min = Math.min(10, Math.max(1, parseInt($('minGroupSize').value, 10) || DEFAULT_SETTINGS.minGroupSize));
  await saveSettings({
    aiMode: $('aiMode').value,
    geminiModel: $('model').value.trim() || DEFAULT_SETTINGS.geminiModel,
    minGroupSize: min,
    collapseAfterCleanup: $('collapse').checked
  });
  await saveApiKey($('apiKey').value);
  $('saved').hidden = false;
  setTimeout(() => ($('saved').hidden = true), 2000);
});
