import { t, bindText, bindAttribute, bindFormat, htmlText, htmlFormat, onLanguageChange } from '../i18n/runtime.js';
import { forum } from '../services/index.js';
import { bootstrap, pending, stateMessage, confirmAction, showError } from '../shared/ui.js';
import { escapeHtml as e, sanitizeHtml, safeUrl } from '../shared/content.js';
import { authorHtml, avatarUrl, categoryHtml, paginatedList, editDiscussion } from './view.js';
import { createEditor } from './editor.js';
import { createRequestKey } from './contracts.js';

export async function initializeTopic() {
  const user=await bootstrap();if(!user)return;
  const main=document.querySelector('main'),params=new URLSearchParams(location.search),id=params.get('id');
  const missing=message=>{stateMessage(main,message);const back=document.createElement('a');back.href='forum.html';bindText(back,'forum.back');main.appendChild(back);};
  if(!id||!id.trim()){missing({messageKey:'forum.missingId'});return;}
  let topic,categories;
  try{[topic,categories]=await Promise.all([forum.get(id),forum.categories()]);}
  catch(error){missing({messageKey:'forum.unavailable'});return;}
  function drawTopic(){
    document.querySelector('title').removeAttribute('data-i18n');document.title=`${topic.title} | PolyLink`;
    main.querySelector('.topic-title').textContent=topic.title;
    main.querySelector('.topic-badge').innerHTML=categoryHtml(topic.categoryCode,topic.categoryName);
    main.querySelector('.topic-author-info .author-name').innerHTML=authorHtml(topic.author);
    bindFormat(main.querySelector('.post-date'),'date',topic.createdAt);
    const avatar=main.querySelector('.author-avatar img');avatar.src=safeUrl(topic.author.avatar||'image/logo.png',{image:true});if(topic.author.id===null)bindAttribute(avatar,'alt','forum.deletedAccount');else{avatar.removeAttribute('data-i18n-alt');avatar.alt=topic.author.name;};
    main.querySelector('.post-content').dataset.i18nContent='';main.querySelector('.post-content').innerHTML=sanitizeHtml(topic.content);
    main.querySelector('.reply-count').innerHTML=`(${htmlFormat('number',topic.replyCount)})`;
    main.querySelector('[data-topic-actions]')?.remove();
    if(topic.canEdit||topic.canDelete){const actions=document.createElement('div');actions.dataset.topicActions='';actions.className='forum-owner-actions';actions.innerHTML=`${topic.canEdit?'<button type="button" data-edit-topic data-i18n="forum.editTopic">Խմբագրել թեման</button>':''}${topic.canDelete?'<button type="button" data-delete-topic data-i18n="forum.deleteTopic">Ջնջել թեման</button>':''}`;main.querySelector('.original-post').appendChild(actions);
      actions.querySelector('[data-edit-topic]')?.addEventListener('click',()=>editDiscussion({item:topic,categories,topic:true,save:data=>forum.update(id,data),latest:()=>forum.get(id),onSaved:fresh=>{topic=fresh;drawTopic();}}));
      actions.querySelector('[data-delete-topic]')?.addEventListener('click',event=>pending(event.currentTarget,actions,async()=>{if(!await confirmAction({messageKey:'forum.confirmDeleteTopic'}))return;await forum.delete(id,topic.version);location.href='forum.html';}));
    }
  }
  drawTopic();
  const section=main.querySelector('.replies-section'),list=document.createElement('div');list.className='replies-list';section.appendChild(list);
  const sort=main.querySelector('.sort-select'),form=main.querySelector('.reply-form');
  form.querySelector('.form-avatar img').src=safeUrl(user.avatar||'image/logo.png',{image:true});
  const formContent=form.querySelector('.form-content');formContent.replaceChildren();const host=document.createElement('div');formContent.appendChild(host);
  const editor=createEditor(host,{label:t('forum.reply')}),submit=document.createElement('button');submit.type='submit';submit.className='submit-btn';bindAttribute(editor.element,'aria-label','forum.reply');bindText(submit,'forum.publishReply');formContent.appendChild(submit);
  const renderReplies=replies=>{list.innerHTML=replies.map(reply=>`<article id="reply-${e(reply.id)}" class="reply-item ${reply.isTopicAuthor?'highlighted':''}" data-reply-id="${e(reply.id)}"><div class="reply-avatar"><img src="${avatarUrl(reply.author)}" ${reply.author.id===null?'data-i18n-alt="forum.deletedAccount"':`alt="${e(reply.author.name)}"`}></div><div class="reply-content"><div class="reply-header"><div class="reply-author"><span class="author-name">${authorHtml(reply.author)}</span>${reply.isTopicAuthor?'<span class="author-badge" data-i18n="forum.authorBadge">Հեղինակ</span>':''}</div><span class="reply-date">${htmlFormat('date',reply.createdAt)}${reply.updatedAt?htmlText('forum.edited'):''}</span></div><div class="reply-text" data-i18n-content>${sanitizeHtml(reply.content)}</div><div class="reply-actions"><button type="button" class="reply-action-btn like-btn ${reply.liked?'active':''}" aria-label="${e(t('forum.likes'))}" data-i18n-aria-label="forum.likes" aria-pressed="${reply.liked}">${e(t('forum.likes'))} <span data-i18n-format="number" data-i18n-value="${e(reply.likeCount)}">${e(reply.likeCount)}</span></button><button type="button" class="reply-action-btn reply-btn" data-i18n="forum.replyAction">Պատասխանել</button>${reply.canEdit?'<button type="button" class="reply-action-btn" data-edit-reply data-i18n="forum.edit">Խմբագրել</button>':''}${reply.canDelete?'<button type="button" class="reply-action-btn" data-delete-reply data-i18n="forum.delete">Ջնջել</button>':''}</div></div></article>`).join('');};
  const stopLanguage=onLanguageChange(()=>{for(const button of list.querySelectorAll('.like-btn'))if(button.firstChild?.nodeType===Node.TEXT_NODE)button.firstChild.textContent=t('forum.likes')+' ';});
  window.addEventListener('pagehide',event=>{if(!event.persisted)stopLanguage();});
  const pages=paginatedList(list,cursor=>forum.replies.list(id,{sort:sort.value,cursor:cursor||'',limit:20}),renderReplies);
  let refreshGeneration=0;
  async function refreshReplies(){
    const current=++refreshGeneration;
    try{const [fresh]=await Promise.all([forum.get(id),pages.refresh()]);if(current===refreshGeneration){topic=fresh;drawTopic();}}
    catch(error){showError(section,error);}
  }
  pages.controls.querySelector('[data-refresh]').onclick=refreshReplies;
  sort.onchange=refreshReplies;
  list.onclick=event=>{
    if(event.target.closest('.reply-btn')){editor.focus();return;}
    const item=event.target.closest('[data-reply-id]');if(!item)return;
    const reply=pages.get(item.dataset.replyId);if(!reply)return;
    const edit=event.target.closest('[data-edit-reply]');
    if(edit){editDiscussion({item:reply,categories,save:data=>forum.replies.update(reply.id,data),latest:()=>forum.replies.get(reply.id),onSaved:fresh=>pages.replace(fresh)});return;}
    const remove=event.target.closest('[data-delete-reply]');
    if(remove){pending(remove,item,async()=>{if(!await confirmAction({messageKey:'forum.confirmDeleteReply'}))return;await forum.replies.delete(reply.id,reply.version);await refreshReplies();});return;}
    const like=event.target.closest('.like-btn');
    if(like)pending(like,item,async()=>{const fresh=await forum.replies.like(reply.id,!reply.liked);if(sort.value==='popular')await refreshReplies();else pages.replace(fresh);});
  };
  const request=createRequestKey();
  form.onsubmit=event=>{event.preventDefault();pending(submit,form,async()=>{const data={content:editor.get()};await forum.replies.create(id,{...data,requestId:request.for(data)});editor.set('');request.clear();sort.value='newest';await refreshReplies();});};
  await pages.refresh();
  const linked=params.get('reply');
  if(linked){
    try{const target=await forum.replies.get(linked);if(target.topicId===id){let element=document.getElementById(`reply-${linked}`);if(!element){const preview=document.createElement('section');preview.className='forum-linked-reply';preview.innerHTML=`<h3 data-i18n="forum.linkedReply">Հղված պատասխան</h3><p>${authorHtml(target.author)}</p><div data-i18n-content>${sanitizeHtml(target.content)}</div>`;section.prepend(preview);element=preview;}element.tabIndex=-1;element.focus();element.scrollIntoView({block:'center'});}}
    catch(error){showError(section,error);}
  }
}
