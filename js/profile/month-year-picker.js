import { t, getLocale, formatMonthName, bindAttribute, onLanguageChange } from '../i18n/runtime.js';
const firstYear = 1900;
const currentPeriod = () => {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() };
};
const monthNames = width => Array.from({ length: 12 }, (_, month) => formatMonthName(month,width));
const chevron = direction => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="${direction === 'previous' ? 'm14 6-6 6 6 6' : 'm10 6 6 6-6 6'}"/></svg>`;
let sequence = 0;

/** Calendar periods stay as strings: no local timezone or day conversion. */
export function createMonthYearPicker({ name, value = '', label, labelKey, preservePrecision = true }) {
  let selected = value || '';
  if (!preservePrecision && selected.length > 7) selected = selected.slice(0, 7);
  let year = Math.min(currentPeriod().year, Math.max(firstYear, Number(selected.slice(0, 4)) || currentPeriod().year));
  let yearView = false;
  let pageStart;
  let openListeners, removalObserver;
  const root = document.createElement('div'); root.className = 'profile-month-picker';
  const input = document.createElement('input');
  input.type = 'text'; input.name = name; input.id = `profile-period-${++sequence}`;
  input.readOnly = true; input.className = 'profile-form-control profile-month-value';
  bindAttribute(input, 'placeholder', 'common.monthYearPlaceholder');
  input.setAttribute('role', 'combobox'); input.setAttribute('aria-readonly', 'true');
  input.setAttribute('aria-expanded', 'false'); input.setAttribute('aria-haspopup', 'dialog');
  const icon = document.createElement('span'); icon.className = 'profile-month-icon'; icon.setAttribute('aria-hidden', 'true');
  icon.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 11h18M8 15h2m4 0h2"/></svg>';
  const panel = document.createElement('div'); panel.className = 'profile-month-panel'; panel.hidden = true;
  panel.setAttribute('popover', 'manual');
  panel.id = `${input.id}-panel`; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', t('common.monthYearDialog', { label: labelKey ? t(labelKey) : label }));
  input.setAttribute('aria-controls', panel.id);
  const header = document.createElement('div'); header.className = 'profile-month-header';
  const button = (text, className, action) => {
    const el = document.createElement('button'); el.type = 'button'; el.className = className; el.textContent = text; el.onclick = action; return el;
  };
  const previous = button('', 'profile-month-nav', () => navigate(-1));
  const next = button('', 'profile-month-nav', () => navigate(1));
  previous.innerHTML = chevron('previous'); next.innerHTML = chevron('next');
  const heading = button('', 'profile-month-year', () => { yearView = !yearView; pageStart = Math.max(firstYear, Math.floor(year / 12) * 12); render(); focusChoice(); });
  const grid = document.createElement('div'); grid.className = 'profile-month-grid';
  grid.setAttribute('role', 'group'); bindAttribute(grid, 'aria-label', 'common.month');
  header.append(previous, heading, next); panel.append(header, grid); root.append(input, icon, panel);

  function update(notify = true) {
    const [selectedYear, selectedMonth] = selected.split('-');
    input.value = selectedMonth ? `${monthNames('long')[Number(selectedMonth) - 1]} ${selectedYear}` : selectedYear || '';
    if (notify) { input.removeAttribute('aria-invalid'); input.classList.remove('error'); input.removeAttribute('title'); }
    if (notify) { input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); }
  }
  function choose(selectedYear, month) {
    const limit = currentPeriod();
    if (selectedYear > limit.year || (selectedYear === limit.year && month > limit.month)) return;
    selected = `${selectedYear}-${String(month + 1).padStart(2, '0')}`;
    year = selectedYear; update(); close(true);
  }
  function close(focus = false) {
    openListeners?.abort(); removalObserver?.disconnect();
    panel.hidePopover(); panel.hidden = true; input.setAttribute('aria-expanded', 'false');
    if (focus) input.focus({ preventScroll: true });
  }
  function focusChoice() {
    (grid.querySelector('[aria-pressed="true"]:not(:disabled)') || grid.querySelector('button:not(:disabled)'))?.focus({ preventScroll: true });
  }
  function render() {
    const hadFocus = panel.contains(document.activeElement);
    const limit = currentPeriod(), lastYear = limit.year;
    heading.textContent = yearView ? `${pageStart}–${Math.min(lastYear, pageStart + 11)}` : String(year);
    bindAttribute(heading, 'aria-label', yearView ? 'common.chooseMonth' : 'common.chooseYear', {year});
    bindAttribute(previous, 'aria-label', yearView ? 'common.previousYears' : 'common.previousYear');
    bindAttribute(next, 'aria-label', yearView ? 'common.nextYears' : 'common.nextYear');
    previous.disabled = yearView ? pageStart <= firstYear : year <= firstYear;
    next.disabled = yearView ? pageStart + 11 >= lastYear : year >= lastYear;
    bindAttribute(grid, 'aria-label', yearView ? 'common.year' : 'common.month');
    const choices = yearView ? Array.from({ length: Math.min(12, lastYear - pageStart + 1) }, (_, i) => pageStart + i) : monthNames('short');
    grid.replaceChildren(...choices.map((text, index) => {
      const choice = button(String(text), 'profile-month-choice', () => {
        if (yearView) { year = text; yearView = false; render(); focusChoice(); }
        else choose(year, index);
      });
      choice.disabled = !yearView && year === limit.year && index > limit.month;
      choice.dataset.index = index;
      choice.setAttribute('aria-pressed', String(yearView ? Number(selected.slice(0, 4)) === text : selected.slice(0, 7) === `${year}-${String(index + 1).padStart(2, '0')}`));
      if (!yearView) choice.setAttribute('aria-label', `${monthNames('long')[index]} ${year}`);
      return choice;
    }));
    if (!panel.hidden) {
      position();
      if (hadFocus && (document.activeElement.disabled || !panel.contains(document.activeElement))) heading.focus({ preventScroll: true });
    }
  }
  function navigate(direction) {
    if ((direction < 0 && previous.disabled) || (direction > 0 && next.disabled)) return;
    if (yearView) pageStart = Math.max(firstYear, Math.min(currentPeriod().year, pageStart + direction * 12));
    else year = Math.max(firstYear, Math.min(currentPeriod().year, year + direction));
    render();
  }
  function position() {
    const anchor = input.getBoundingClientRect();
    const body = input.closest('.profile-modal-body')?.getBoundingClientRect();
    if (!root.isConnected || (body && (anchor.bottom <= body.top || anchor.top >= body.bottom))) { close(); return; }
    const viewport = window.visualViewport;
    const top = viewport?.offsetTop || 0, left = viewport?.offsetLeft || 0;
    const width = viewport?.width || innerWidth, height = viewport?.height || innerHeight;
    const gap = 8, edge = 12;
    panel.style.width = `${Math.min(Math.max(anchor.width, 260), 320, width - edge * 2)}px`;
    panel.style.maxHeight = '';
    const naturalHeight = panel.getBoundingClientRect().height;
    const below = Math.max(0, top + height - edge - anchor.bottom - gap);
    const above = Math.max(0, anchor.top - top - edge - gap);
    const placeAbove = below < naturalHeight && above > below;
    panel.style.maxHeight = `${placeAbove ? above : below}px`;
    const panelHeight = panel.getBoundingClientRect().height;
    panel.style.left = `${Math.max(left + edge, Math.min(anchor.left, left + width - panel.getBoundingClientRect().width - edge))}px`;
    panel.style.top = `${Math.max(top + edge, placeAbove ? anchor.top - gap - panelHeight : anchor.bottom + gap)}px`;
    panel.dataset.placement = placeAbove ? 'above' : 'below';
  }
  function open() {
    if (input.disabled || !panel.hidden) return;
    year = Math.min(currentPeriod().year, Math.max(firstYear, Number(selected.slice(0, 4)) || currentPeriod().year));
    yearView = false; render(); panel.hidden = false; panel.showPopover();
    input.setAttribute('aria-expanded', 'true'); position(); focusChoice();
    openListeners = new AbortController();
    const signal = openListeners.signal;
    window.addEventListener('resize', position, { signal });
    window.addEventListener('scroll', position, { capture: true, signal });
    window.visualViewport?.addEventListener('resize', position, { signal });
    window.visualViewport?.addEventListener('scroll', position, { signal });
    document.addEventListener('pointerdown', event => { if (!root.contains(event.target)) close(); }, { signal });
    removalObserver = new MutationObserver(() => { if (!root.isConnected) close(); });
    removalObserver.observe(document.body, { childList: true, subtree: true });
  }
  input.onclick = () => panel.hidden ? open() : close();
  input.onkeydown = event => {
    if (['Enter', ' ', 'ArrowDown'].includes(event.key)) { event.preventDefault(); open(); }
  };
  root.addEventListener('keydown', event => {
    if (panel.hidden) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); return; }
    if (event.key === 'PageUp' || event.key === 'PageDown') { event.preventDefault(); navigate(event.key === 'PageUp' ? -1 : 1); focusChoice(); return; }
    const index = Number(event.target.dataset.index);
    if (!Number.isInteger(index)) return;
    const offsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 };
    let target = index + offsets[event.key];
    if (event.key === 'Home') target = 0;
    if (event.key === 'End') target = grid.children.length - 1;
    if (!Number.isFinite(target)) return;
    const lastEnabled = [...grid.children].filter(choice => !choice.disabled).at(-1);
    event.preventDefault(); grid.children[Math.max(0, Math.min(Number(lastEnabled.dataset.index), target))].focus({ preventScroll: true });
  });
  root.addEventListener('focusout', event => {
    if (event.relatedTarget) { if (!root.contains(event.relatedTarget)) close(); }
    else setTimeout(() => { if (!root.contains(document.activeElement)) close(); }, 0);
  });
  const unsubscribe = onLanguageChange(() => {
    if (!root.isConnected) { unsubscribe(); return; }
    const focusedIndex = document.activeElement?.dataset.index;
    panel.setAttribute('aria-label', t('common.monthYearDialog', { label: labelKey ? t(labelKey) : label }));
    update(false); render();
    if (focusedIndex !== undefined && !panel.hidden) grid.querySelector(`[data-index="${focusedIndex}"]`)?.focus({preventScroll:true});
  });
  update();
  return { root, el: input, get: () => selected || null, setDisabled(disabled) { input.disabled = disabled; if (disabled) close(); } };
}
