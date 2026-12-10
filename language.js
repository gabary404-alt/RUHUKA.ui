(function () {
  'use strict';

  const dictionaryUrl = new URL('kinyarwanda.json', document.currentScript.src);
  const key = 'ldk-language';
  const root = document.documentElement;
  const original = new WeakMap();
  let language = 'en';
  let dictionary;
  let choice;
  try { choice = localStorage.getItem(key); } catch {}

  const control = document.createElement('button');
  control.type = 'button';
  control.className = 'language-switch';
  const status = document.createElement('span');
  status.className = 'language-status';
  status.setAttribute('role', 'status');
  const header = document.querySelector('.site-nav, header nav, body > header, main > header');
  (header || document.body).append(control, status);

  const normalize = text => text.trim().replace(/\s+/g, ' ');
  const ignored = 'script, style, code, textarea, [contenteditable], [translate=no], #ai-messages';
  const translatedAttributes = ['aria-label', 'placeholder', 'alt', 'title'];

  function word(target, key, value, set) {
    let fields = original.get(target);
    const saved = fields?.get(key);
    const base = saved && value === saved.translation ? saved.english : value;
    const translation = language === 'rw' && Object.hasOwn(dictionary, normalize(base))
      ? base.replace(/\S[\s\S]*\S|\S/, () => dictionary[normalize(base)]) : base;
    if (base === value && translation === value) return;
    if (!fields) original.set(target, fields = new Map());
    fields.set(key, {english: base, translation});
    if (value !== translation) set(translation);
  }

  function apply(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (node.parentElement?.closest(ignored)) return;
      word(node, 'text', node.data, value => { node.data = value; });
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE || node.closest(ignored) || node === control || node === status) return;
    // An option without an explicit value uses its caption as the submitted value.
    if (node.tagName === 'OPTION' && !node.hasAttribute('value')) node.value = node.value;
    for (const attr of translatedAttributes) {
      if (node.hasAttribute(attr)) word(node, attr, node.getAttribute(attr), value => node.setAttribute(attr, value));
    }
    for (const child of node.childNodes) apply(child);
  }

  const watch = new MutationObserver(entries => {
    for (const entry of entries) {
      if (entry.type !== 'childList') apply(entry.target);
      else for (const node of entry.addedNodes) apply(node);
    }
  });
  const stickyHeader = document.querySelector('.site-header');
  if (stickyHeader && typeof ResizeObserver === 'function') {
    new ResizeObserver(() => root.style.setProperty('--site-header-height', Math.ceil(stickyHeader.getBoundingClientRect().height) + 'px')).observe(stickyHeader);
  }
  function showControl() {
    const rw = language === 'rw';
    control.textContent = rw ? 'English' : 'Kinyarwanda';
    control.lang = rw ? 'en' : 'rw';
    control.setAttribute('aria-label', rw ? 'Switch to English' : 'Hindura ururimi ujye mu Kinyarwanda');
  }

  async function select(next) {
    control.disabled = true;
    status.textContent = '';
    try {
      if (next === 'rw' && !dictionary) {
        const response = await fetch(dictionaryUrl);
        if (!response.ok) throw Error('Language download failed.');
        dictionary = await response.json();
      }
      watch.disconnect();
      language = next;
      root.lang = next;
      apply(document.head);
      apply(document.body);
      if (language === 'rw') watch.observe(root, {subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: translatedAttributes});
      try { localStorage.setItem(key, next); } catch {}
      showControl();
    } catch {
      status.lang = 'rw';
      status.textContent = 'Kinyarwanda ntikibonetse ubu. Ongera ugerageze.';
    } finally { control.disabled = false; }
  }
  showControl();
  control.addEventListener('click', () => select(language === 'rw' ? 'en' : 'rw'));
  if (choice === 'rw') select('rw');
})();
