import { bindAttribute, bindText } from '../i18n/runtime.js';
import { icon } from './icons.js';

const actions = {
  copy: ['chat.copy', 'copy'],
  edit: ['chat.editMessage', 'edit'],
  delete: ['chat.delete', 'trash'],
};

export function messageActionPopover({ history, messageNode, available, onAction }) {
  const surface = document.createElement('div');
  surface.className = 'chat-dropdown message-actions';
  surface.id = 'message-actions';
  surface.hidden = true;
  document.body.append(surface);

  let current = null;
  let press = null;
  const triggerFor = id => messageNode(id)?.querySelector('.message-content[tabindex]');
  const viewport = window.visualViewport;

  function close({ focus = false } = {}) {
    if (!current) return;
    const trigger = triggerFor(current.id);
    trigger?.setAttribute('aria-expanded', 'false');
    surface.hidden = true;
    surface.replaceChildren();
    history.classList.remove('is-menu-open');
    current = null;
    if (focus) (trigger || history).focus({ preventScroll: true });
  }

  function sync() {
    if (!current) return;
    const trigger = triggerFor(current.id);
    const allowed = available(current.id);
    if (!trigger || current.actions !== allowed.join(',')) {
      close({ focus: surface.contains(document.activeElement) });
      return;
    }
    const clip = history.getBoundingClientRect();
    const anchor = trigger.getBoundingClientRect();
    const gap = 6;
    if (clip.height <= 2 * gap || anchor.bottom <= clip.top || anchor.top >= clip.bottom) {
      const focused = surface.contains(document.activeElement);
      close();
      if (focused) history.focus({ preventScroll: true });
      return;
    }
    const viewportLeft = viewport?.offsetLeft ?? 0;
    const viewportTop = viewport?.offsetTop ?? 0;
    const width = viewport?.width ?? document.documentElement.clientWidth;
    const height = viewport?.height ?? document.documentElement.clientHeight;
    surface.style.maxWidth = `${width - 2 * gap}px`;
    surface.style.maxHeight = `${height - 2 * gap}px`;
    const { x, y } = current.point ?? { x: anchor.left, y: anchor.bottom + gap };
    const left = Math.max(viewportLeft + gap, Math.min(x, viewportLeft + width - surface.offsetWidth - gap));
    const top = Math.max(viewportTop + gap, Math.min(y, viewportTop + height - surface.offsetHeight - gap));
    surface.style.left = `${left}px`;
    surface.style.top = `${top}px`;
    trigger.setAttribute('aria-expanded', 'true');
  }

  function addButton(container, label, className, click, symbol) {
    const control = document.createElement('button');
    control.type = 'button';
    control.className = className;
    if (symbol) control.innerHTML = icon(symbol);
    const text = document.createElement('span');
    bindText(text, label);
    control.append(text);
    control.onclick = click;
    container.append(control);
    return control;
  }

  function confirmDelete(id) {
    if (!current || !available(id).includes('delete')) return;
    current.mode = 'confirm';
    surface.replaceChildren();
    surface.setAttribute('role', 'group');
    surface.removeAttribute('data-i18n-aria-label');
    surface.removeAttribute('aria-label');
    const prompt = document.createElement('p');
    prompt.id = 'message-delete-prompt';
    bindText(prompt, 'chat.confirmDeleteMessage');
    surface.setAttribute('aria-labelledby', prompt.id);
    const buttons = document.createElement('div');
    buttons.className = 'message-confirm-buttons';
    surface.append(prompt, buttons);
    const cancel = addButton(buttons, 'common.cancel', 'dialog-button', () => close({ focus: true }));
    addButton(buttons, 'chat.delete', 'dialog-button danger', () => {
      close({ focus: true });
      onAction('delete', id);
    });
    sync();
    if (current) cancel.focus({ preventScroll: true });
  }

  function open(id, point, fromTouch = false) {
    const allowed = available(id);
    if (!allowed.length || (fromTouch && current?.fromTouch && current.id === id)) return;
    close();
    current = { id, point, mode: 'menu', actions: allowed.join(','), fromTouch };
    surface.setAttribute('role', 'menu');
    surface.removeAttribute('aria-labelledby');
    bindAttribute(surface, 'aria-label', 'chat.messageActions');
    for (const action of allowed) {
      const [label, symbol] = actions[action];
      const control = addButton(surface, label, `chat-dropdown-item${action === 'delete' ? ' danger' : ''}`, () => {
        if (action === 'delete') confirmDelete(id);
        else {
          close({ focus: action === 'copy' });
          onAction(action, id);
        }
      }, symbol);
      control.setAttribute('role', 'menuitem');
      control.tabIndex = -1;
    }
    history.classList.add('is-menu-open');
    surface.hidden = false;
    sync();
    surface.querySelector('button')?.focus({ preventScroll: true });
  }

  function messageId(target) {
    return target.closest('.message-content')?.closest('.message').dataset.messageId;
  }

  function cancelPress() {
    clearTimeout(press?.timer);
    press = null;
  }

  history.addEventListener('click', event => {
    const trigger = event.target.closest('.message-content[tabindex]');
    if (event.detail === 0 && trigger) open(messageId(trigger));
  });
  history.addEventListener('contextmenu', event => {
    const id = messageId(event.target);
    if (!id || !available(id).length) return;
    event.preventDefault();
    const fromTouch = event.pointerType === 'touch' || press?.id === id;
    cancelPress();
    open(id, { x: event.clientX, y: event.clientY }, fromTouch);
  });
  history.addEventListener('keydown', event => {
    const trigger = event.target.closest('.message-content[tabindex]');
    if (!trigger) return;
    const id = messageId(trigger);
    if (event.key === 'Escape' && current?.id === id) {
      event.preventDefault();
      event.stopPropagation();
      close({ focus: true });
    } else if (['Enter', ' ', 'ArrowDown', 'ContextMenu'].includes(event.key) || event.shiftKey && event.key === 'F10') {
      event.preventDefault();
      open(id);
    }
  });

  history.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch') return;
    cancelPress();
    if (!event.isPrimary || event.target.closest('button')) return;
    const id = messageId(event.target);
    if (!id || !available(id).length) return;
    const { pointerId, clientX, clientY } = event;
    press = { id, pointerId, clientX, clientY, timer: setTimeout(() => {
      cancelPress();
      open(id, { x: clientX, y: clientY }, true);
    }, 500) };
  });
  // A compatibility mouse event after touch release would move focus back to history.
  history.addEventListener('mousedown', event => {
    if (event.button === 0 && current?.fromTouch && current.id === messageId(event.target)) event.preventDefault();
  });
  history.addEventListener('pointermove', event => {
    if (press?.pointerId === event.pointerId && Math.hypot(event.clientX - press.clientX, event.clientY - press.clientY) > 10) cancelPress();
  });
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, event => {
    if (press?.pointerId === event.pointerId) cancelPress();
  });
  history.addEventListener('scroll', () => { cancelPress(); sync(); });
  new ResizeObserver(sync).observe(history);
  window.addEventListener('resize', sync);
  viewport?.addEventListener('resize', sync);
  viewport?.addEventListener('scroll', sync);

  document.addEventListener('pointerdown', event => {
    if (current && !surface.contains(event.target)) close();
  });
  document.addEventListener('focusin', event => {
    if (current && !surface.contains(event.target) && !triggerFor(current.id)?.contains(event.target)) close();
  });
  surface.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close({ focus: true });
      return;
    }
    const items = [...surface.querySelectorAll('button')];
    if (event.key === 'Tab') {
      if (current.mode === 'menu' || document.activeElement === items.at(event.shiftKey ? 0 : -1)) {
        close({ focus: true });
      }
      return;
    }
    if (current.mode !== 'menu') return;
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const index = items.indexOf(document.activeElement);
    const offset = event.key === 'ArrowUp' ? -1 : 1;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + offset + items.length) % items.length;
    items[next].focus();
  });

  return { sync, isOpen: () => current !== null, reset() { cancelPress(); close(); } };
}
