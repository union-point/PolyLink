import { t, bindText, bindAttribute, onLanguageChange } from '../i18n/runtime.js';
import { escapeHtml, sanitizeHtml, safeUrl } from '../shared/content.js';
import { DataError } from '../data/errors.js';

export function createEditor(host, { value = '', label = '', labelKey, sanitize = sanitizeHtml, compact = false } = {}) {
  const root = document.createElement('div'); root.className = 'forum-editor';
  root.innerHTML = `<div class="forum-toolbar" role="toolbar" aria-label="Ձևաչափում" data-i18n-aria-label="common.editorFormatting"><button type="button" data-command="bold" aria-label="Թավ" data-i18n-aria-label="common.editorBold"><strong>B</strong></button><button type="button" data-command="italic" aria-label="Շեղ" data-i18n-aria-label="common.editorItalic"><em>I</em></button><button type="button" data-link aria-label="Հղում" data-i18n-aria-label="common.editorLink" data-i18n="common.editorLink">Հղում</button></div><div class="forum-richtext" contenteditable="true" role="textbox" aria-multiline="true" data-name="content" aria-label="${escapeHtml(label)}"></div><div class="forum-link" hidden><label><span data-i18n="common.editorLink">Հղում</span> <input type="url" placeholder="https://example.org" aria-label="Հղման հասցե" data-i18n-aria-label="common.editorLinkAddress"></label><button type="button" data-apply-link data-i18n="common.editorAddLink">Ավելացնել հղումը</button></div><p class="forum-editor-hint" data-i18n="common.editorLimit">Առավելագույնը 20000 նիշ։ Առանց կցորդների։</p>`;
  if (compact) {
    root.classList.add('forum-editor-compact');
    root.querySelector('.forum-editor-hint').remove();
    root.querySelector('.forum-link').innerHTML = `<label><span data-i18n="common.editorLink">Հղում</span> <input type="url" placeholder="https://example.org" aria-label="Հղման հասցե" data-i18n-aria-label="common.editorLinkAddress"></label><div class="posts-link-actions"><button type="button" data-dismiss-link data-i18n="common.cancel">Չեղարկել</button><button type="button" data-apply-link data-i18n="common.editorAdd">Ավելացնել</button></div>`;
    root.querySelector('.forum-link').setAttribute('role', 'dialog');
    bindAttribute(root.querySelector('.forum-link'), 'aria-label', 'common.editorAddLinkDialog');
    root.querySelector('[data-link]').innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m10 13 4-4m-6 7-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m2 1 1-1a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0" transform="translate(1 1)"/></svg>';
    bindAttribute(root.querySelector('[contenteditable]'), 'data-placeholder', 'common.editorPlaceholder');
  }
  host.replaceChildren(root);
  const editor = root.querySelector('[contenteditable]'), links = root.querySelector('.forum-link'), url = links.querySelector('input');
  const linkButton = root.querySelector('[data-link]');
  if (labelKey || !label) bindAttribute(editor, 'aria-label', labelKey || 'common.editorContent');
  const listeners = new AbortController();
  let range;
  function updateToolbar() {
    if (!compact) return;
    const selected = selection();
    if (selected) range = selected;
    root.querySelectorAll('[data-command]').forEach(button => button.setAttribute('aria-pressed', String(!!selected && document.queryCommandState(button.dataset.command))));
  }
  function closeLink({ focus = true } = {}) {
    links.hidden = true;
    linkButton.setAttribute('aria-expanded', 'false');
    url.setCustomValidity('');
    if (focus) linkButton.focus();
  }
  if (compact) {
    linkButton.setAttribute('aria-haspopup', 'dialog');
    linkButton.setAttribute('aria-expanded', 'false');
    document.addEventListener('selectionchange', updateToolbar, { signal: listeners.signal });
    document.addEventListener('pointerdown', event => {
      if (!links.hidden && !links.contains(event.target) && !linkButton.contains(event.target)) closeLink({ focus: false });
    }, { signal: listeners.signal });
    root.querySelector('[data-dismiss-link]').onclick = () => closeLink();
    links.addEventListener('keydown', event => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeLink(); }
      if (event.key === 'Enter' && event.target === url) { event.preventDefault(); root.querySelector('[data-apply-link]').click(); }
      if (event.key === 'Tab') {
        const controls = [...links.querySelectorAll('input,button')];
        if (event.shiftKey && event.target === controls[0]) { event.preventDefault(); controls.at(-1).focus(); }
        else if (!event.shiftKey && event.target === controls.at(-1)) { event.preventDefault(); controls[0].focus(); }
      }
    });
    // Capture Escape before the browser sends a cancel event to the parent dialog.
    root.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !links.hidden) { event.preventDefault(); event.stopPropagation(); closeLink(); }
    }, { capture: true });
    updateToolbar();
  }
  function selection() { const selected = window.getSelection(); return selected?.rangeCount && editor.contains(selected.anchorNode) && editor.contains(selected.focusNode) ? selected.getRangeAt(0).cloneRange() : null; }
  root.querySelectorAll('[data-command]').forEach(button => {
    button.onmousedown = event => event.preventDefault();
    button.onclick = () => { editor.focus(); document.execCommand(button.dataset.command, false); updateToolbar(); };
  });
  root.querySelector('[data-link]').onmousedown = () => { range = selection(); };
  linkButton.onclick = () => {
    if (!links.hidden) { closeLink(); return; }
    links.hidden = false;
    if (compact) {
      linkButton.setAttribute('aria-expanded', 'true');
      const node = range?.startContainer;
      const anchor = (node?.nodeType === Node.ELEMENT_NODE ? node : node?.parentElement)?.closest('a');
      url.value = anchor && editor.contains(anchor) ? anchor.getAttribute('href') : '';
    }
    url.focus();
  };
  root.querySelector('[data-apply-link]').onclick = () => {
    const href = safeUrl(url.value);
    if (!href) { url.setCustomValidity(t('common.editorSafeLink')); links.querySelector('[data-editor-link-error]')?.remove(); const error=document.createElement('p'); error.dataset.editorLinkError=''; error.setAttribute('role','alert'); bindText(error,'common.editorSafeLink'); links.append(error); url.reportValidity(); return; }
    url.setCustomValidity(''); editor.focus();
    if (range && editor.contains(range.commonAncestorContainer)) { const selected = window.getSelection(); selected.removeAllRanges(); selected.addRange(range); }
    const selected = window.getSelection();
    if (selected?.isCollapsed) document.execCommand('insertHTML', false, `<a href="${escapeHtml(href)}" rel="noopener noreferrer">${escapeHtml(href)}</a>`);
    else document.execCommand('createLink', false, href);
    if (!compact) editor.innerHTML = sanitize(editor.innerHTML);
    closeLink({ focus: false }); url.value = ''; updateToolbar();
    editor.dispatchEvent(new Event('input', { bubbles: true }));
  };
  url.oninput = () => { url.setCustomValidity(''); links.querySelector('[data-editor-link-error]')?.remove(); };
  editor.onpaste = event => {
    event.preventDefault();
    const html = event.clipboardData?.getData('text/html') || escapeHtml(event.clipboardData?.getData('text/plain') || '').replace(/\n/g,'<br>');
    document.execCommand('insertHTML', false, sanitize(html));
  };
  editor.ondrop = event => event.preventDefault();
  editor.innerHTML = sanitize(value);
  return {
    element: editor,
    destroy() { listeners.abort(); },
    get() { if (editor.innerHTML.length > 100000) throw new DataError('VALIDATION','common.editorTooLong',{content:'common.editorHtmlLimit'}); return sanitize(editor.innerHTML); },
    set(value) { editor.innerHTML = sanitize(value); },
    focus() { editor.focus(); },
  };
}
