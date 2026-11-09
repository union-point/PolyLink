import { createPostFeed } from '../posts/feed.js';
import { openDirectWithUnblock } from '../chat/direct-contact.js';
import { profiles, chat } from '../services/index.js';
import { selectedUserId } from '../services/navigation.js';
import { educationEntry, certificateEntry } from '../profile/profile-render.js';
import { bootstrap, start, stateMessage, pending, confirmAction } from '../shared/ui.js';
import { safeUrl } from '../shared/content.js';
import { bindText, bindAttribute } from '../i18n/runtime.js';
import { errorDescriptor } from '../shared/auth-messages.js';

start(async () => {
  const currentUser = await bootstrap(); if (!currentUser) return;
  const main = document.querySelector('.main-content');
  const id = selectedUserId();
  if (!id) { stateMessage(main, { messageKey: 'publicProfile.chooseMember' }); return; }
  let user;
  try { user = await profiles.get(id); }
  catch (error) { stateMessage(main, error.code === 'NOT_FOUND' || error.code === 'FORBIDDEN' ? { messageKey: 'publicProfile.unavailable' } : errorDescriptor(error), { retry: () => location.reload() }); return; }
  bindText(document.querySelector('title'), 'publicProfile.memberTitle', { name: user.name });
  main.querySelector('.fullname').textContent = user.name;
  main.querySelector('.job-title').textContent = user.jobTitle;
  main.querySelector('.desc p').textContent = user.description;
  if (user.email) {
    const address = document.createElement('a');
    address.href = `mailto:${encodeURIComponent(user.email)}`;
    address.textContent = user.email;
    main.querySelector('.desc').appendChild(address);
  }
  const avatar = document.createElement('img'); avatar.className = 'profile-photo'; avatar.src = safeUrl(user.avatar || 'image/logo.png', { image: true }); avatar.alt = user.name;
  document.querySelector('.profile-photo-area > .profile-photo').replaceChildren(avatar);
  const cover = safeUrl(user.cover, { image: true });
  document.querySelector('.banner-photo').style.backgroundImage = cover ? `url("${cover}")` : '';
  main.querySelector('.education-list').replaceChildren(...user.education.map(record => educationEntry(record)));
  main.querySelector('.licenses-list').replaceChildren(...user.licenses.map(record => certificateEntry(record)));
  main.querySelector('.education-list').closest('.profile-section').hidden = !user.education.length;
  main.querySelector('.licenses-list').closest('.profile-section').hidden = !user.licenses.length;
  const list = main.querySelector('.announcements-list');
  const postFeed=createPostFeed(list,{filters:()=>({userId:id})});
  const contact = main.querySelector('.primary-btn');
  contact.disabled = user.id === currentUser.id;
  if (contact.disabled) bindAttribute(contact, 'title', 'publicProfile.ownProfile');
  contact.onclick = () => pending(contact, main.querySelector('.intro-card'), async () => { const room = await openDirectWithUnblock(chat, user.id, confirmAction); if (room) location.href = `message.html?room=${encodeURIComponent(room.id)}`; });
  await postFeed.load();
});
