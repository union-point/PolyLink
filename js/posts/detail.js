import { posts } from '../services/index.js';
import { bootstrap, start, stateMessage } from '../shared/ui.js';
import { errorDescriptor } from '../shared/auth-messages.js';
import { bindText } from '../i18n/runtime.js';
import { createPostCard } from './cards.js';

start(async () => {
  const user = await bootstrap(); if (!user) return;
  const host = document.querySelector('[data-post-detail]');
  const id = new URLSearchParams(location.search).get('id');
  const unavailable = () => {
    stateMessage(host, { messageKey: 'posts.unavailable' });
    bindText(document.querySelector('title'), 'posts.detailTitle');
  };
  if (!id || !/^([1-9][0-9]{0,9}|post-[0-9]+)$/.test(id)) { unavailable(); return; }
  const updateTitle = record => bindText(document.querySelector('title'), record.title ? 'posts.detailMemberTitle' : 'posts.detailTitle', record.title ? { title: record.title } : {});
  async function load() {
    stateMessage(host, { messageKey: 'posts.loading' });
    try {
      const record = await posts.get(id);
      host.replaceChildren(createPostCard(record, { onDeleted: unavailable, onChanged: updateTitle }));
      updateTitle(record);
    } catch (error) {
      if (error.code === 'NOT_FOUND') unavailable();
      else stateMessage(host, errorDescriptor(error), { retry: load });
    }
  }
  await load();
});
