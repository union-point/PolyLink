import { bindAttribute, bindText } from '../i18n/runtime.js';
import { icon } from './icons.js';

const actions = {
  copy: ['chat.copy', 'copy'],
  edit: ['chat.editMessage', 'edit'],
  delete: ['chat.deleteMessage', 'trash'],
};

export function messageActionPopover({ area, history, messageNode, available, onAction }) {
  const surface = document.createElement('div');
  surface.className = 'chat-dropdown message-actions';
  surface.id = 'message-actions';
  surface.hidden = true;
  history.after(surface);

  let current = null;
  let press = null;
  const triggerFor = id => messageNode(id)?.querySelector('[data-message-menu]');

  function close({ focus = false } = {}) {
    if (!current) return;
    const trigger = triggerFor(current.id);
    trigger?.setAttribute('aria-expanded', 'false');
    surface.hidden = true;
    surface.replaceChildren();
    current = null;
    if (focus) (trigger || history).focus({ preventScroll: true });
  }

  function sync() {
    if (!current) return;
    const node = messageNode(current.id);
    const trigger = triggerFor(current.id);
    const allowed = available(current.id);
    if (!trigger || current.actions !== allowed.join(',')) {
      close({ focus: surface.contains(document.activeElement) });
      return;
    }
    const clip = history.getBoundingClientRect();
    const anchor = node.querySelector('.message-content').getBoundingClientRect();
    const gap = 6;
    if (clip.height <= 2 * gap || anchor.bottom <= clip.top || anchor.top >= clip.bottom) {
      const focused = surface.contains(document.activeElement);
      close();
      if (focused) history.focus({ preventScroll: true });
      return;
    }
    surface.style.maxHeight = `${clip.height - 2 * gap}px`;
    const { width, height } = surface.getBoundingClientRect();
    const edge = node.classList.contains('sent') ? anchor.right - width : anchor.left;
    const left = Math.max(clip.left + gap, Math.min(edge, clip.right - width - gap));
    const below = anchor.bottom + gap;
    const preferred = below + height <= clip.bottom ? below : anchor.top - height - gap;
    const top = Math.max(clip.top + gap, Math.min(preferred, clip.bottom - height - gap));
    const bounds = area.getBoundingClientRect();
    surface.style.left = `${left - bounds.left}px`;
    surface.style.top = `${top - bounds.top}px`;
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

  function open(id, fromTouch = false) {
    const allowed = available(id);
    if (!allowed.length || current?.id === id) return;
    close();
    current = { id, mode: 'menu', actions: allowed.join(','), fromTouch };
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
    const trigger = event.target.closest('[data-message-menu]');
    if (!trigger) return;
    const id = messageId(trigger);
    if (current?.id === id) close({ focus: true });
    else open(id);
  });
  history.addEventListener('contextmenu', event => {
    const id = messageId(event.target);
    if (!id || !available(id).length) return;
    event.preventDefault();
    const fromTouch = event.pointerType === 'touch' || press?.id === id;
    cancelPress();
    open(id, fromTouch);
  });
  history.addEventListener('keydown', event => {
    const trigger = event.target.closest('[data-message-menu]');
    if (!trigger) return;
    const id = messageId(trigger);
    if (event.key === 'Escape' && current?.id === id) {
      event.preventDefault();
      event.stopPropagation();
      close({ focus: true });
    } else if (event.key === 'ArrowDown' || event.key === 'ContextMenu' || event.shiftKey && event.key === 'F10') {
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
    press = { id, pointerId, clientX, clientY, timer: setTimeout(() => { cancelPress(); open(id, true); }, 500) };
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

  document.addEventListener('pointerdown', event => {
    if (current && !surface.contains(event.target) && !triggerFor(current.id)?.contains(event.target)) close();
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
    if (current.mode !== 'menu') return;
    if (event.key === 'Tab') {
      close({ focus: true });
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const items = [...surface.querySelectorAll('button')];
    const index = items.indexOf(document.activeElement);
    const offset = event.key === 'ArrowUp' ? -1 : 1;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + offset + items.length) % items.length;
    items[next].focus();
  });

  return { close, sync, reset() { cancelPress(); close(); } };
}
