import test from 'node:test';
import assert from 'node:assert/strict';
import { openDirectWithUnblock } from '../../js/chat/direct-contact.js';
const denied = code => Object.assign(new Error(code), { code });

test('own block requires confirmation before unblocking and reopening', async () => {
  const calls = [];
  const room = { id: 'room' };
  const chat = {
    async directContact(id) { calls.push(['open', id]); if (calls.length === 1) throw denied('DIRECT_BLOCKED_BY_YOU'); return room; },
    async block(...args) { calls.push(['block', ...args]); },
  };
  assert.equal(await openDirectWithUnblock(chat, 'peer', async message => {
    assert.deepEqual(message, { messageKey: 'chat.confirmUnblock' });
    calls.push(['confirm']); return true;
  }), room);
  assert.deepEqual(calls, [['open', 'peer'], ['confirm'], ['block', 'peer', false], ['open', 'peer']]);
});

test('cancel leaves the block intact', async () => {
  let blocked = true;
  const chat = { directContact: async () => { throw denied('DIRECT_BLOCKED_BY_YOU'); }, block: async () => { blocked = false; } };
  assert.equal(await openDirectWithUnblock(chat, 'peer', async () => false), null);
  assert.equal(blocked, true);
});

test('peer block and unrelated failures do not offer unblocking', async () => {
  for (const code of ['DIRECT_UNAVAILABLE', 'NETWORK']) {
    const error = denied(code);
    await assert.rejects(openDirectWithUnblock({ directContact: async () => { throw error; } }, 'peer', () => assert.fail('Unexpected confirmation')), e => e === error);
  }
});

test('mutual block remains unavailable after removing own block', async () => {
  let ownBlock = true;
  const chat = {
    directContact: async () => { throw denied(ownBlock ? 'DIRECT_BLOCKED_BY_YOU' : 'DIRECT_UNAVAILABLE'); },
    block: async () => { ownBlock = false; },
  };
  await assert.rejects(openDirectWithUnblock(chat, 'peer', async () => true), { code: 'DIRECT_UNAVAILABLE' });
});

test('unblocked contact opens without confirmation', async () => {
  const room = { id: 'room' };
  assert.equal(await openDirectWithUnblock({ directContact: async () => room }, 'peer', () => assert.fail('Unexpected confirmation')), room);
});

test('localized message rendering preserves user text and treats tombstones as interface copy', async () => {
  const { renderMessage, renderConversation, availableMessageActions } = await import('../../js/chat/render.js');
  const message = { id:'one', sequence:'1', createdAt:'2026-11-09T12:00:00Z', sender:{id:'peer',name:'Անի'}, text:'chat.messageDeleted <b>բարև</b>' };
  const rendered = renderMessage(message, 'owner', true);
  assert.match(rendered, /data-i18n-content>chat\.messageDeleted &lt;b&gt;բարև&lt;\/b&gt;/);
  assert.match(rendered, /data-i18n-format="time"/);
  assert.match(rendered, /class="message-content" role="button" tabindex="0" aria-haspopup="menu"/);
  assert.deepEqual(availableMessageActions(message, 'owner', true), ['copy']);
  assert.deepEqual(availableMessageActions(message, 'peer', false), ['copy', 'delete']);
  assert.deepEqual(availableMessageActions(message, 'peer', true), ['copy', 'edit', 'delete']);
  assert.deepEqual(availableMessageActions({...message,text:''}, 'owner', true), []);
  const tombstone = renderMessage({...message,deleted:true,sender:{id:'',name:''}}, 'owner', true);
  assert.match(tombstone, /data-i18n="chat.messageDeleted"/);
  assert.match(tombstone, /data-i18n="chat.deletedAccount"/);
  assert.doesNotMatch(tombstone, /aria-haspopup/);
  const conversation = renderConversation({id:'room',name:'User group <name>',lastMessage:message,unreadCount:'9007199254740993'}, 'room');
  assert.match(conversation, /User group &lt;name&gt;/);
  assert.match(conversation, /9007199254740993/);
  assert.match(conversation, /data-i18n-format="number"/);
});
