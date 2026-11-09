import { bindText, htmlText } from '../i18n/runtime.js';
import { escapeHtml as e, safeUrl, sanitizeHtml } from '../shared/content.js';
import { pending, stateMessage } from '../shared/ui.js';
import { createEditor } from './editor.js';

export const authorHtml = author => author.id === null ? htmlText('forum.deletedAccount') : author.canOpenProfile && author.id !== null ? `<a href="user.html?id=${encodeURIComponent(author.id)}">${e(author.name)}</a>` : e(author.name);
export const avatarUrl = author => e(safeUrl(author.avatar || 'image/logo.png', {image:true}));
const categoryKeys = new Set(['informatics','mechanics','electronics','civil','energy','management']);
export const categoryHtml = (code,name) => categoryKeys.has(code) ? htmlText(`forum.${code}`) : e(name);
export function categoryOptions(select, categories, { all = false, selected = '' } = {}) {
  select.replaceChildren();
  const option = new Option('', ''); bindText(option,all?'forum.allCategories':'forum.chooseCategory'); option.disabled = !all; select.add(option);
  for (const category of categories) { const item=new Option(category.name,category.code); if(categoryKeys.has(category.code))bindText(item,`forum.${category.code}`); select.add(item); }
  select.value = selected;
}

export function paginatedList(host, load, render) {
  const controls = document.createElement('div'); controls.className = 'forum-page-controls';
  controls.innerHTML = '<button type="button" data-refresh data-i18n="forum.refresh">Թարմացնել</button><button type="button" data-more hidden data-i18n="forum.loadMore">Բեռնել ավելին</button><p role="status" data-page-status></p>';
  host.after(controls);
  const more = controls.querySelector('[data-more]'), refresh = controls.querySelector('[data-refresh]'), status = controls.querySelector('[data-page-status]');
  let generation = 0, cursor = null, records = new Map(), busy = false;
  async function run(reset) {
    if (!reset && (busy || !cursor)) return;
    const current = ++generation;
    if (reset) { cursor = null; records = new Map(); }
    busy = true; more.disabled = true; status.setAttribute('role','status'); bindText(status,'forum.loading');
    try {
      const page = await load(reset ? null : cursor);
      if (current !== generation) return;
      for (const item of page.items) records.set(item.id,item);
      cursor = page.nextCursor; more.hidden = !cursor;
      if (records.size) render([...records.values()]); else stateMessage(host,{messageKey:'forum.empty'});
      status.removeAttribute('data-i18n'); status.textContent = '';
      return [...records.values()];
    } catch (error) {
      if (current === generation) { bindText(status,'forum.loadFailed'); status.setAttribute('role','alert'); more.hidden = !cursor; }
    } finally { if (current === generation) { busy = false; more.disabled = false; } }
  }
  refresh.onclick = () => run(true); more.onclick = () => run(false);
  return { refresh: () => run(true), get: id => records.get(id), items: () => [...records.values()], replace(item) { if(records.has(item.id)){records.set(item.id,item);render([...records.values()]);} }, controls };
}

export function editDiscussion({ item, categories, topic = false, save, latest, onSaved }) {
  const dialog = document.createElement('dialog'); dialog.className = 'forum-edit-dialog'; dialog.dataset.forumEdit = '';
  dialog.innerHTML = `<form novalidate><h2>${htmlText(topic?'forum.editTopic':'forum.editReply')}</h2>${topic ? '<label><span data-i18n="forum.titleLabel">Վերնագիր</span><input name="title" maxlength="255" required></label><label><span data-i18n="forum.categoryLabel">Կատեգորիա</span><select name="categoryCode" required></select></label>' : ''}<div data-editor></div><div class="forum-edit-actions"><button type="submit" data-save><span data-i18n="forum.save">Պահպանել</span></button><button type="button" data-cancel><span data-i18n="forum.cancel">Չեղարկել</span></button></div><div data-conflict hidden><p><span data-i18n="forum.draftPreserved">Ձեր սևագիրը պահպանված է։ Համեմատեք վերջին տարբերակի հետ։</span></p><button type="button" data-reload-latest><span data-i18n="forum.loadLatest">Բեռնել վերջին տարբերակը</span></button><section data-latest hidden></section></div></form>`;
  document.body.appendChild(dialog);
  const form = dialog.querySelector('form'), editor = createEditor(dialog.querySelector('[data-editor]'),{value:item.content}), conflict = dialog.querySelector('[data-conflict]'), latestPanel = dialog.querySelector('[data-latest]');
  let expectedVersion = item.version;
  if (topic) { form.elements.title.value = item.title; categoryOptions(form.elements.categoryCode,categories,{selected:item.categoryCode}); }
  const close = () => { dialog.close(); dialog.remove(); };
  dialog.querySelector('[data-cancel]').onclick = close;
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  form.onsubmit = event => {
    event.preventDefault();
    pending(form.querySelector('[data-save]'), form, async () => {
      if(topic&&!form.elements.title.value.trim())throw {code:'VALIDATION',messageKey:'forum.titleRequired'};
      if(topic&&!form.elements.categoryCode.value)throw {code:'VALIDATION',messageKey:'forum.categoryRequired'};
      const data = {content:editor.get(),expectedVersion};
      if(topic)Object.assign(data,{title:form.elements.title.value,categoryCode:form.elements.categoryCode.value});
      let saved;
      try { saved = await save(data); }
      catch(error) { if(error.code==='EDIT_CONFLICT')conflict.hidden=false; throw error; }
      close(); await onSaved(saved);
    });
  };
  dialog.querySelector('[data-reload-latest]').onclick = event => pending(event.currentTarget,form,async()=>{
    const fresh = await latest(); latestPanel.hidden=false;
    latestPanel.innerHTML=`<h3><span data-i18n="forum.latestVersion">Վերջին տարբերակ</span></h3>${topic?`<p>${e(fresh.title)}</p><p>${categoryHtml(fresh.categoryCode,fresh.categoryName)}</p>`:''}<div data-i18n-content>${sanitizeHtml(fresh.content)}</div><button type="button" data-use-latest><span data-i18n="forum.useLatest">Օգտագործել վերջին տարբերակը</span></button><button type="button" data-keep-draft><span data-i18n="forum.keepDraft">Շարունակել իմ սևագրով</span></button>`;
    latestPanel.querySelector('[data-use-latest]').onclick=()=>{
      editor.set(fresh.content);if(topic){form.elements.title.value=fresh.title;form.elements.categoryCode.value=fresh.categoryCode;}expectedVersion=fresh.version;conflict.hidden=true;
    };
    latestPanel.querySelector('[data-keep-draft]').onclick=()=>{expectedVersion=fresh.version;conflict.hidden=true;editor.focus();};
  });
  dialog.showModal();editor.focus();
}
