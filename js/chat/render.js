import { escapeHtml as e, safeUrl } from '../shared/content.js';
import { formatDateTime, htmlText, htmlFormat } from '../i18n/runtime.js';
import { icon } from './icons.js';

export function renderConversation(room, selectedId) {
  const preview = room.lastMessage?.deleted ? htmlText('chat.messageDeleted') : room.lastMessage?.text ? e(room.lastMessage.text) : htmlText(room.lastMessage?.attachment ? 'chat.imagePreview' : 'chat.noMessages');
  const unread = room.unreadCount || '0';
  return `<div class="chat-item ${room.id === selectedId ? 'active' : ''}" data-room-id="${e(room.id)}" tabindex="0" role="button" aria-label="${e(room.name)}">
    <div class="avatar">${room.isGroup ? icon('group') : e(room.name.slice(0, 1))}</div><div class="chat-info"><div class="chat-header"><span class="chat-name">${e(room.name)}</span><span class="chat-time">${room.lastMessage ? htmlFormat('time', room.lastMessage.createdAt) : ''}</span></div><div class="chat-preview-row"><div class="chat-preview">${preview}</div>${BigInt(unread)>0n ? `<strong class="unread-badge" data-i18n-aria-label="chat.unreadCount" data-i18n-params="${e(JSON.stringify({count:unread}))}">${htmlFormat('number',unread)}</strong>` : ''}</div></div></div>`;
}
export function availableMessageActions(message, ownId, canEdit) {
  if (!message || message.deleted || message.removed) return [];
  const actions = [];
  if (message.text) actions.push('copy');
  if (message.sender.id === ownId) {
    if (canEdit) actions.push('edit');
    actions.push('delete');
  }
  return actions;
}

export function renderMessage(message, ownId, group = false, consecutive = false) {
  const sent = message.sender.id === ownId;
  const menu = availableMessageActions(message, ownId, false).length ? ' role="button" tabindex="0" aria-haspopup="menu" aria-controls="message-actions" aria-expanded="false"' : '';
  return `<div class="message ${sent ? 'sent' : 'received'}${consecutive ? ' is-consecutive' : ''}" data-message-id="${e(message.id)}" data-sequence="${e(message.sequence)}"><div class="message-content"${menu}>
    ${group ? `<div class="message-author">${message.sender.id ? e(message.sender.name) : htmlText('chat.deletedAccount')}</div>` : ''}
    <div class="message-bubble">
      ${message.deleted ? `<div class="message-text">${htmlText('chat.messageDeleted')}</div>` : message.text ? `<div class="message-text"><span data-i18n-content>${e(message.text)}</span></div>` : ''}
      ${message.attachment ? `<img src="${e(safeUrl(message.attachment.url, { image: true }))}" ${message.attachment.name ? `alt="${e(message.attachment.name)}"` : 'data-i18n-alt="chat.image"'} class="message-image">` : ''}
      <div class="message-time"><time class="message-date-tooltip" datetime="${e(message.createdAt)}" title="${e(formatDateTime(message.createdAt))}" data-message-date="${e(message.createdAt)}">${htmlFormat('time',message.createdAt)}</time>${!message.deleted && (message.revision ?? '0') !== '0' ? htmlText('chat.edited') : ''}</div>
    </div></div></div>`;
}
