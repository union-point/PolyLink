import { escapeHtml as e, safeUrl } from '../shared/content.js';
import { formatDateTime, htmlText, htmlFormat } from '../i18n/runtime.js';
import { icon } from './icons.js';

export function renderConversation(room, selectedId) {
  const preview = room.lastMessage?.deleted ? htmlText('chat.messageDeleted') : room.lastMessage?.text ? e(room.lastMessage.text) : htmlText(room.lastMessage?.attachment ? 'chat.imagePreview' : 'chat.noMessages');
  const unread = room.unreadCount || '0';
  return `<div class="chat-item ${room.id === selectedId ? 'active' : ''}" data-room-id="${e(room.id)}" tabindex="0" role="button" aria-label="${e(room.name)}">
    <div class="avatar">${room.isGroup ? icon('group') : e(room.name.slice(0, 1))}</div><div class="chat-info"><div class="chat-header"><span class="chat-name">${e(room.name)}</span><span class="chat-time">${room.lastMessage ? htmlFormat('time', room.lastMessage.createdAt) : ''}</span></div><div class="chat-preview-row"><div class="chat-preview">${preview}</div>${BigInt(unread)>0n ? `<strong class="unread-badge" data-i18n-aria-label="chat.unreadCount" data-i18n-params="${e(JSON.stringify({count:unread}))}">${htmlFormat('number',unread)}</strong>` : ''}</div></div></div>`;
}
export function renderMessage(message, ownId, group = false, canEdit = true) {
  const sent = message.sender.id === ownId;
  const controls = sent && !message.deleted;
  const edit = controls && canEdit ? `<button type="button" class="icon-button" data-message-action="edit" data-i18n-aria-label="chat.editMessage" data-i18n-title="chat.editMessage">${icon('edit')}</button>` : '';
  const remove = controls ? `<button type="button" class="icon-button" data-message-action="delete" data-i18n-aria-label="chat.deleteMessage" data-i18n-title="chat.deleteMessage">${icon('trash')}</button>` : '';
  return `<div class="message ${sent ? 'sent' : 'received'}" data-message-id="${e(message.id)}" data-sequence="${e(message.sequence)}"><div class="message-content">
    ${group ? `<div class="message-author">${message.sender.id ? e(message.sender.name) : htmlText('chat.deletedAccount')}</div>` : ''}
    ${message.deleted ? `<div class="message-text">${htmlText('chat.messageDeleted')}</div>` : message.text ? `<div class="message-text"><span data-i18n-content>${e(message.text)}</span> <button class="copy-btn" data-i18n-aria-label="chat.copy">${icon('copy')}</button></div>` : ''}
    ${message.attachment ? `<img src="${e(safeUrl(message.attachment.url, { image: true }))}" ${message.attachment.name ? `alt="${e(message.attachment.name)}"` : 'data-i18n-alt="chat.image"'} class="message-image">` : ''}
    <div class="message-time"><span class="message-date-tooltip" title="${e(formatDateTime(message.createdAt))}" data-message-date="${e(message.createdAt)}">${htmlFormat('time',message.createdAt)}</span>${!message.deleted && (message.revision ?? '0') !== '0' ? htmlText('chat.edited') : ''}${edit}${remove}</div></div></div>`;
}
