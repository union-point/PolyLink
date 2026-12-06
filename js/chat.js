import { t, bindText, bindAttribute, bindMessage, onLanguageChange, formatDateTime } from './i18n/runtime.js';
import { icon } from './chat/icons.js';
import { groupControls } from './chat/groups.js';
import { chat } from './services/index.js';
import { bootstrap, start, pending, stateMessage, showError, confirmAction, notify } from './shared/ui.js';
import { validateImage } from './data/validation.js';
import { openDirectWithUnblock } from './chat/direct-contact.js';
import { renderConversation, renderMessage, availableMessageActions } from './chat/render.js';
import { messageActionPopover } from './chat/message-actions.js';
import { mergeMessages, pollDelay, messageShown } from './chat/history.js';

start(async()=>{
  const contactId=new URLSearchParams(location.search).get('contact');
  if(contactId)window.history.replaceState(null,'','message.html');
  const user=await bootstrap();if(!user)return;
  const area=document.querySelector('.chat-area'),list=document.querySelector('.chat-list'),history=document.querySelector('.messages');
  const input=document.querySelector('.message-input textarea'),contactSearch=document.querySelector('.search-box input'),composer=document.querySelector('.composer');
  const send=document.querySelector('.send-icon'),attach=document.querySelector('.attachment-btn'),emoji=document.querySelector('.emoji-btn'),menuButton=document.querySelector('.menu-btn'),searchButton=document.querySelector('.chat-actions .action-icon:not(.menu-btn)');
  const editPreview=document.querySelector('.editing-preview'),editOriginal=editPreview.querySelector('.editing-original'),editCancel=editPreview.querySelector('[data-cancel-edit]');
  let rooms=[],selected=null,state=null,generation=0,saving=false,polling=false,pollAgain=false,timer,failures=0,stopped=false,ackTimer;
  let editing=null;
  const drafts=new Map(),attachments=new Map();
  let temporary=null,openingContact=false;
  const visibleRooms=()=>temporary?[temporary,...rooms.filter(room=>
    room.isGroup||!room.participants.some(person=>person.id===temporary.contactId)
  )]:rooms;
  const groups=groupControls({user,getContacts:()=>[...new Map(rooms.filter(room=>!room.isGroup&&!room.closed).flatMap(room=>room.participants).filter(person=>person.id!==user.id).map(person=>[person.id,person])).values()],onChange:room=>{if(room){if(selected&&!editing)drafts.set(selected.id,input.value);cancel();generation++;selected=null;window.history.replaceState(null,'',`message.html?room=${encodeURIComponent(room)}`);}schedule(0);}});
  const createGroup=document.createElement('button');createGroup.type='button';createGroup.className='create-group';createGroup.innerHTML=icon('plus');bindAttribute(createGroup, 'aria-label', "chat.createGroup");bindAttribute(createGroup, 'title', "chat.createGroup");createGroup.onclick=()=>groups.create();document.querySelector('.sidebar-title').append(createGroup);
  function button(element,label,symbol){element.type='button';bindAttribute(element,'aria-label',label);bindAttribute(element,'title',label);element.innerHTML=icon(symbol);}
  button(attach,"chat.attach",'attach');button(emoji,"chat.chooseEmoji",'smile');button(menuButton,"chat.conversationActions",'more');button(searchButton,"chat.searchLoaded",'search');button(editCancel,'common.cancel','close');
  input.maxLength=5000;bindAttribute(input, 'aria-label', "chat.message");bindAttribute(contactSearch, 'aria-label', "chat.searchConversations");document.querySelector('.search-box').insertAdjacentHTML('afterbegin',icon('search'));
  const editStatus=composer.querySelector('.composer-status'),fileStatus=document.createElement('div');fileStatus.className='attachment-preview';composer.prepend(fileStatus);let previewUrl;
  const searchWrap=document.createElement('div');searchWrap.className='chat-search';const search=document.createElement('input');search.type='search';bindAttribute(search, 'placeholder', "chat.searchMessage");bindAttribute(search, 'aria-label', "chat.searchOnlyLoaded");bindAttribute(search, 'title', "chat.searchOnlyLoaded");search.id='chat-search';search.disabled=true;searchWrap.append(search);searchButton.before(searchWrap);searchButton.setAttribute('aria-controls','chat-search');searchButton.setAttribute('aria-expanded','false');
  const back=document.createElement('button');back.className='action-icon mobile-back';button(back,"chat.back",'back');document.querySelector('.chat-header-main').prepend(back);back.onclick=()=>{messagePopover.reset();document.querySelector('.chat-container').classList.remove('has-selection');contactSearch.focus();};
  const contactInfo=document.querySelector('.contact-info');contactInfo.onclick=()=>{if(selected?.isGroup)pending(null,area,()=>groups.manage(selected.id));};
  const earlier=document.createElement('button');earlier.type='button';bindText(earlier, "chat.loadEarlier");earlier.dataset.loadEarlier='';earlier.hidden=true;history.before(earlier);
  const incoming=document.createElement('button');incoming.type='button';bindText(incoming, "chat.newMessages");incoming.dataset.newMessages='';incoming.hidden=true;history.after(incoming);
  const pollStatus=document.createElement('p');pollStatus.setAttribute('role','status');pollStatus.dataset.pollStatus='';history.after(pollStatus);
  const updateDateTitles=()=>document.querySelectorAll('[data-message-date]').forEach(node=>{node.title=formatDateTime(node.dataset.messageDate);});
  const valid=s=>state===s&&!s.abort.signal.aborted;
  const bottom=()=>history.scrollHeight-history.scrollTop-history.clientHeight<40;
  const mayEdit=room=>!!room&&room.canSend!==false&&!room.closed;
  const messageNode=id=>history.querySelector(`.message[data-message-id="${CSS.escape(id)}"]`);
  const messageFor=id=>state?.records.find(message=>message.id===id);
  const available=id=>availableMessageActions(messageFor(id),user.id,mayEdit(selected)&&!saving&&!editing?.pending);
  const messagePopover=messageActionPopover({history,messageNode,available,onAction:actOnMessage});
  const stopLanguage=onLanguageChange(()=>{updateDateTitles();messagePopover.sync();});
  function renderList(){const visible=visibleRooms().filter(room=>room.name.toLowerCase().includes(contactSearch.value.toLowerCase()));if(!visible.length)stateMessage(list,{ messageKey: "chat.noConversations" });else list.innerHTML=visible.map(room=>renderConversation(room,selected?.id)).join('');}
  function renderHistory(s,{initial=false}={}){
    if(!valid(s))return;
    const wasBottom=bottom(),box=history.getBoundingClientRect();
    const anchor=[...history.querySelectorAll('.message')].find(node=>node.getBoundingClientRect().bottom>box.top);
    const anchorId=anchor?.dataset.messageId,offset=anchor?anchor.getBoundingClientRect().top-box.top:0,oldTop=history.scrollTop;
    const focusedId=document.activeElement?.closest('.message-content')?.closest('.message').dataset.messageId;
    const visible=s.records.filter(record=>!record.removed&&(!search.value||(record.text||'').toLowerCase().includes(search.value.toLowerCase())));
    if(!visible.length)stateMessage(history,{messageKey:search.value?'chat.noMatches':'chat.noMessages'});
    else history.innerHTML=visible.map((record,index)=>{
      const sender=record.sender.id;
      return renderMessage(record,user.id,selected.isGroup,!!sender&&sender===visible[index-1]?.sender.id);
    }).join('');
    earlier.hidden=!s.hasMore;earlier.disabled=s.loading>0;
    if(initial||wasBottom&&!search.value&&!messagePopover.isOpen()){history.scrollTop=history.scrollHeight;incoming.hidden=true;}
    else{
      const next=anchorId&&messageNode(anchorId);
      history.scrollTop=next?oldTop+next.getBoundingClientRect().top-history.getBoundingClientRect().top-offset:oldTop;
    }
    if(focusedId)(messageNode(focusedId)?.querySelector('.message-content[tabindex]')||history).focus({preventScroll:true});
    messagePopover.sync();
    scheduleAck();
  }
  function updateFile(){
    fileStatus.replaceChildren();if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null;}
    const file=selected&&attachments.get(selected.id);if(!file)return;
    const preview=document.createElement('img');previewUrl=URL.createObjectURL(file);preview.src=previewUrl;bindAttribute(preview, 'alt', "chat.attachmentPreview");
    const label=document.createElement('span');label.className='attachment-name';label.textContent=file.name;
    const remove=document.createElement('button');remove.className='icon-button';button(remove,"chat.removeAttachment",'close');remove.onclick=()=>{attachments.delete(selected.id);updateFile();};fileStatus.append(preview,label,remove);
  }
  function header(){
    const contactName=document.querySelector('.contact-name');if(selected){contactName.removeAttribute('data-i18n');contactName.textContent=selected.name;}else bindText(contactName,'chat.chooseConversation');const avatar=document.querySelector('.contact-info .avatar');if(selected?.isGroup)avatar.innerHTML=icon('group');else avatar.textContent=selected?selected.name.slice(0,1):'';
    contactInfo.disabled=!selected?.isGroup;bindAttribute(contactInfo,'aria-label',selected?.isGroup?'chat.groupDetails':'chat.contactDetails',{name:selected?.name||''});
    const contactStatus=document.querySelector('.contact-status');if(!selected){contactStatus.removeAttribute('data-i18n');contactStatus.textContent='';}else bindText(contactStatus,selected.closed?'chat.closed':selected.blocked?'chat.blocked':selected.canSend===false?'chat.cannotSend':selected.keySnapshot?.keyState!=='ready'&&selected.keySnapshot?'chat.updatingKeys':selected.isGroup?'chat.groupConversation':'chat.directConversation');
    updateComposer();searchButton.disabled=!selected||!!selected.contactId;renderMenu();
  }
  function cancel(){if(state){state.abort.abort();chat.release(state.id).catch(()=>{});}state=null;finishEditing();messagePopover.reset();clearTimeout(ackTimer);incoming.hidden=true;}
  async function getPage(s,params,fetchPage=chat.page){
    s.loading++;earlier.disabled=true;
    const request=s.chain.catch(()=>{}).then(()=>{if(!valid(s))throw new DOMException('Selection changed','AbortError');return fetchPage(s.id,{...params,signal:s.abort.signal});});s.chain=request;
    try{return await request;}finally{s.loading--;if(valid(s))earlier.disabled=s.loading>0;else if(selected?.id!==s.id)chat.release(s.id).catch(()=>{});}
  }
  function merge(s,page,{initial=false,older=false}={}){
    if(!valid(s))return;
    const previousRecords=s.records,previous=s.records.length,previousLast=s.records.at(-1)?.sequence,atBottom=bottom()&&!messagePopover.isOpen();
    s.records=mergeMessages(s.records,page.items);
    if(initial)s.revision=page.messageRevision??'0';
    if(initial||older){s.before=page.nextBefore;s.hasMore=page.hasMore;}
    if(!older&&page.nextAfter!=null)s.after=page.nextAfter;
    // An unchanged poll does not rebuild the DOM or disturb selection/scroll.
    if(initial||s.records.length!==previous||s.records.some((record,index)=>record!==previousRecords[index]))renderHistory(s,{initial});
    if(!initial&&!older&&s.records.at(-1)?.sequence!==previousLast&&!atBottom)incoming.hidden=false;
    if(editing?.state===s&&messageFor(editing.message.id)?.deleted)finishEditing();
  }
  function directPeer(room){
    return room.isGroup?null:room.contactId||room.participants.find(person=>person.id!==user.id)?.id;
  }
  function contactDraftKey(room){
    const peer=directPeer(room);
    return peer?`contact:${peer}`:null;
  }
  function rememberTemporaryDraft(room,text){
    if(!room.contactId)return;
    const draftContactId=text.trim()?room.contactId:null;
    if(draftContactId!==(window.history.state?.draftContactId??null))
      window.history.replaceState(draftContactId?{draftContactId}:null,'');
  }
  async function restoreDraft(room,current){
    if(drafts.has(room.id))return;
    let draft=await chat.loadDraft(room.id);
    const contactKey=contactDraftKey(room);
    if(!draft.trim()&&contactKey&&contactKey!==room.id)draft=await chat.loadDraft(contactKey);
    if(current!==generation||drafts.has(room.id))return;
    drafts.set(room.id,draft);input.value=draft;rememberTemporaryDraft(room,draft);
  }
  async function saveDraft(room,text){
    await chat.saveDraft(room.id,text);
    const contactKey=contactDraftKey(room);
    if(contactKey&&contactKey!==room.id)await chat.saveDraft(contactKey,'');
  }
  function draftFailed(room){
    if(selected?.id===room.id)bindText(pollStatus,'chat.draftLocalFailure');
  }
  async function selectRoom(room){
    cancel();const current=++generation;selected=room;
    input.value=drafts.get(room.id)||'';closeSearch();closeMenu();closePicker();
    document.querySelector('.chat-container').classList.add('has-selection');
    window.history.replaceState(null,'',room.contactId?'message.html':`message.html?room=${encodeURIComponent(room.id)}`);
    header();updateFile();renderList();earlier.hidden=true;
    if(room.contactId){
      stateMessage(history,{messageKey:'chat.noMessages'});
      rememberTemporaryDraft(room,input.value);
      await restoreDraft(room,current).catch(()=>draftFailed(room));
      return;
    }
    const s=state={id:room.id,generation:current,records:[],after:'0',before:null,revision:'0',hasMore:false,loading:0,chain:Promise.resolve(),abort:new AbortController(),ack:BigInt(room.lastReadSequence||'0')};
    stateMessage(history,{messageKey:'chat.loading'});
    await restoreDraft(room,current).catch(()=>draftFailed(room));
    if(!valid(s))return;
    try{const page=await getPage(s,{});merge(s,page,{initial:true});}
    catch(error){if(valid(s))stateMessage(history,{messageKey:'chat.operationFailed'},{retry:()=>selectRoom(room)});}
  }
  async function loadEarlier(){const s=state;if(!s||!s.hasMore||s.loading)return;try{merge(s,await getPage(s,{before:s.before}),{older:true});}catch(error){if(valid(s))showError(area,error);}}
  earlier.onclick=loadEarlier;
  function scheduleAck(){clearTimeout(ackTimer);ackTimer=setTimeout(acknowledge,150);}
  async function acknowledge(){
    const s=state;if(!s||!valid(s)||document.visibilityState!=='visible'||s.acking)return;
    const box=history.getBoundingClientRect();let sequence=s.ack;
    for(const node of history.querySelectorAll('.message')){
      const rect=node.getBoundingClientRect(),image=node.querySelector('img');
      if(messageShown(rect,box)&&(!image||(image.complete&&image.naturalWidth)))sequence=BigInt(node.dataset.sequence)>sequence?BigInt(node.dataset.sequence):sequence;
    }
    if(sequence<=s.ack)return;s.acking=true;
    try{const result=await chat.read(s.id,sequence.toString());s.ack=BigInt(result?.lastReadSequence||sequence);window.dispatchEvent(new CustomEvent('polylink-chat-read',{detail:{roomId:s.id,through:s.ack.toString()}}));const room=rooms.find(r=>r.id===s.id);if(room){room.unreadCount=result?.unreadCount??room.unreadCount;room.lastReadSequence=s.ack.toString();renderList();}}
    catch(error){if(valid(s))bindText(pollStatus,'chat.operationFailed');}
    finally{s.acking=false;}
  }
  history.addEventListener('scroll',()=>{if(bottom())incoming.hidden=true;scheduleAck();if(history.scrollTop<50)loadEarlier();});
  history.addEventListener('load',()=>{scheduleAck();messagePopover.sync();},true);incoming.onclick=()=>{history.scrollTop=history.scrollHeight;incoming.hidden=true;scheduleAck();};
  function closeSearch(){searchWrap.classList.remove('is-open');search.disabled=true;searchButton.setAttribute('aria-expanded','false');search.value='';}
  search.oninput=()=>state&&renderHistory(state);searchButton.onclick=()=>{const open=searchWrap.classList.toggle('is-open');search.disabled=!open;searchButton.setAttribute('aria-expanded',String(open));if(open){closeMenu();search.focus();}else{search.value='';if(state)renderHistory(state);}};
  search.onkeydown=event=>{if(event.key==='Escape'){event.stopPropagation();closeSearch();if(state)renderHistory(state);searchButton.focus();}};
  contactSearch.oninput=renderList;
  function clearPollError(){
    failures=0;pollStatus.removeAttribute('data-i18n');pollStatus.textContent='';
  }
  async function refresh(){
    if(stopped||openingContact||document.visibilityState==='hidden')return;if(polling){pollAgain=true;return;}polling=true;const startGeneration=generation;
    try{
      const latest=await chat.list();if(stopped||startGeneration!==generation)return;rooms=latest;renderList();
      if(selected?.contactId){clearPollError();return;}
      const id=selected?.id||new URLSearchParams(location.search).get('room'),target=rooms.find(r=>r.id===id)||(!selected&&!id?rooms[0]:null);
      if(!target){if(selected&&!editing)drafts.set(selected.id,input.value);cancel();selected=null;header();updateFile();stateMessage(history,{messageKey:id?'chat.unavailable':'chat.chooseConversation'});earlier.hidden=true;return;}
      if(!selected||selected.id!==target.id||BigInt(target.historyCutoff||'0')>BigInt(selected.historyCutoff||'0'))await selectRoom(target);
      else{
        const membershipChanged=selected.keySnapshot?.versions.membership!==target.keySnapshot?.versions.membership||selected.closed!==target.closed;
        selected=target;header();const s=state;
        messagePopover.sync();
        if(s&&!s.loading){
          if(membershipChanged){
            await chat.release(s.id);let after=s.records.length?(BigInt(s.records[0].sequence)-1n).toString():'0';
            do{const page=await getPage(s,{after,limit:100});if(!valid(s))return;merge(s,page);if(!page.hasMore)break;if(BigInt(page.nextAfter)<=BigInt(after))throw new Error(t("chat.pageFailure"));after=page.nextAfter;}while(valid(s));
          }
          do{const after=s.after,page=await getPage(s,{after});if(!valid(s))return;merge(s,page);if(!page.hasMore)break;if(BigInt(s.after)<=BigInt(after))throw new Error(t("chat.pageFailure"));}while(valid(s));
          if(BigInt(target.messageRevision??'0')>BigInt(s.revision)){
            const loaded=new Set(s.records.map(message=>message.id));
            for(;;){
              const page=await getPage(s,{after:s.revision},chat.changes);
              if(!valid(s))return;
              merge(s,{items:page.items.filter(message=>loaded.has(message.id))});
              if(BigInt(page.nextRevision)<=BigInt(s.revision))throw new Error(t('chat.pageFailure'));
              s.revision=page.nextRevision;
              if(!page.hasMore)break;
            }
          }
        }
      }
      clearPollError();
    }catch(error){failures++;bindText(pollStatus,'chat.retrying');if(!rooms.length)stateMessage(list,{messageKey:'chat.operationFailed'},{retry:()=>schedule(0)});}
    finally{polling=false;if(!stopped)schedule(pollAgain?0:pollDelay(failures));pollAgain=false;}
  }
  function schedule(delay=0){clearTimeout(timer);if(!stopped&&document.visibilityState!=='hidden')timer=setTimeout(refresh,delay);}
  list.onclick=event=>{const item=event.target.closest('.chat-item'),room=item&&visibleRooms().find(r=>r.id===item.dataset.roomId);if(room)selectRoom(room);};list.onkeydown=event=>{if(['Enter',' '].includes(event.key)){const item=event.target.closest('.chat-item');if(item){event.preventDefault();item.click();}}};
  send.onclick=async()=>{
    if(saving||send.disabled)return;
    if(editing){await saveEdit();return;}
    const room=selected,{id,contactId}=room,text=input.value,file=attachments.get(id);
    let message;
    saving=true;input.disabled=true;attach.disabled=true;
    const saved=await pending(send,area,async()=>{
      message=contactId?await chat.sendDirect(contactId,{text,file}):await chat.send(id,{text,file,directPeer:directPeer(room)});
    });
    if(saved)await saveDraft(room,'').catch(()=>draftFailed(room));
    saving=false;
    if(stopped)return;
    if(saved){
      drafts.delete(id);attachments.delete(id);
      if(contactId){
        temporary=null;
        if(selected?.id===id){
          selected=null;
          const persisted=rooms.find(room=>room.id===message.roomId)??{...room,id:message.roomId,contactId:null};
          if(!rooms.includes(persisted))rooms.unshift(persisted);
          drafts.set(persisted.id,'');
          selectRoom(persisted);
        }else renderList();
      }else{
        if(selected?.id===id)input.value='';
      }
    }
    header();updateFile();schedule(0);
  };
  input.oninput=()=>{
    if(editing){updateComposer();return;}
    if(!selected)return;
    const room=selected,text=input.value;
    drafts.set(room.id,text);rememberTemporaryDraft(room,text);
    saveDraft(room,text).catch(()=>draftFailed(room));
  };
  input.onkeydown=event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();send.click();}};
  const fileInput=document.createElement('input');fileInput.type='file';fileInput.accept='image/png,image/jpeg,image/gif,image/webp';fileInput.hidden=true;document.body.append(fileInput);attach.onclick=()=>fileInput.click();fileInput.onchange=()=>{const file=fileInput.files[0];fileInput.value='';if(!selected||editing||!file)return;try{validateImage(file);attachments.set(selected.id,file);updateFile();}catch(error){showError(area,error);}};
  const picker=document.createElement('div');picker.className='emoji-picker';picker.id='emoji-picker';picker.hidden=true;picker.setAttribute('role','dialog');bindAttribute(picker, 'aria-label', "chat.chooseEmoji");composer.append(picker);emoji.setAttribute('aria-controls',picker.id);emoji.setAttribute('aria-expanded','false');
  const pickerHeading=document.createElement('div');pickerHeading.className='popover-heading';const pickerTitle=document.createElement('span');bindText(pickerTitle,'chat.emojis');pickerHeading.append(pickerTitle);const pickerClose=document.createElement('button');pickerClose.className='icon-button';button(pickerClose,"chat.closeEmojis",'close');pickerHeading.append(pickerClose);picker.append(pickerHeading);
  const tabs=document.createElement('div');tabs.className='emoji-tabs';tabs.setAttribute('role','tablist');bindAttribute(tabs, 'aria-label', "chat.emojiCategories");picker.append(tabs);
  const grid=document.createElement('div');grid.className='emoji-grid';grid.id='emoji-grid';grid.setAttribute('role','tabpanel');picker.append(grid);
  const emojiCategories=[
    ["chat.faces",[['😀',"chat.smile"],['😃',"chat.happy"],['😄',"chat.laugh"],['😁',"chat.bigSmile"],['😊',"chat.shySmile"],['😂',"chat.tearsOfJoy"],['🤣',"chat.rofl"],['😍',"chat.inLove"],['🥰',"chat.affectionate"],['😘',"chat.kiss"],['😎',"chat.cool"],['🤔',"chat.thinking"],['🥺',"chat.pleading"],['😢',"chat.sad"],['😭',"chat.crying"],['😅',"chat.awkwardSmile"],['🙃',"chat.upsideDown"],['😉',"chat.wink"],['😴',"chat.sleeping"],['😮',"chat.surprised"],['🤗',"chat.hug"],['🤩',"chat.starStruck"],['😇',"chat.innocent"],['🤭',"chat.giggle"]]],
    ["chat.gestures",[['👍',"chat.like"],['👎',"chat.dislike"],['👏',"chat.clap"],['🙌',"chat.celebrate"],['👋',"chat.hello"],['🤝',"chat.handshake"],['✌️',"chat.victory"],['👌',"chat.okay"],['🙏',"chat.thanks"],['💪',"chat.strength"],['🤞',"chat.goodLuck"],['🫶',"chat.love"]]],
    ["chat.symbols",[['❤️',"chat.heart"],['💙',"chat.blueHeart"],['💜',"chat.purpleHeart"],['💚',"chat.greenHeart"],['🎉',"chat.party"],['🎊',"chat.confetti"],['🔥',"chat.fire"],['✨',"chat.sparkles"],['⭐',"chat.star"],['✅',"chat.check"],['💯',"chat.hundred"],['🎓',"chat.graduationCap"],['📚',"chat.books"],['💡',"chat.idea"],['☕',"chat.coffee"],['🌸',"chat.flower"],['🎂',"chat.cake"],['🎁',"chat.gift"]]]
  ];
  function showEmojis(index){
    [...tabs.children].forEach((tab,i)=>{tab.setAttribute('aria-selected',String(i===index));tab.tabIndex=i===index?0:-1;});grid.setAttribute('aria-labelledby',`emoji-tab-${index}`);grid.replaceChildren();
    for(const [value,label]of emojiCategories[index][1]){const b=document.createElement('button');b.type='button';b.textContent=value;bindAttribute(b,'aria-label',label);bindAttribute(b,'title',label);b.onclick=()=>{if(!input.disabled&&input.value.length+value.length<=5000){const start=input.selectionStart??input.value.length,end=input.selectionEnd??start;input.setRangeText(value,start,end,'end');input.dispatchEvent(new Event('input'));input.focus();}};grid.append(b);}
  }
  emojiCategories.forEach(([label],index)=>{const tab=document.createElement('button');tab.type='button';tab.id=`emoji-tab-${index}`;bindText(tab,label);tab.setAttribute('role','tab');tab.setAttribute('aria-controls',grid.id);tab.onclick=()=>showEmojis(index);tab.onkeydown=event=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?emojiCategories.length-1:(index+(event.key==='ArrowRight'?1:-1)+emojiCategories.length)%emojiCategories.length;showEmojis(next);tabs.children[next].focus();}};tabs.append(tab);});showEmojis(0);
  function closePicker(){picker.hidden=true;emoji.setAttribute('aria-expanded','false');}
  pickerClose.onclick=()=>{closePicker();emoji.focus();};emoji.onclick=()=>{picker.hidden=!picker.hidden;emoji.setAttribute('aria-expanded',String(!picker.hidden));if(!picker.hidden){closeMenu();tabs.querySelector('[aria-selected=true]').focus();}};
  const dropdown=document.createElement('div');dropdown.className='chat-dropdown';dropdown.id='chat-dropdown';dropdown.hidden=true;dropdown.setAttribute('role','menu');bindAttribute(dropdown, 'aria-label', "chat.conversationActions");document.querySelector('.chat-actions').append(dropdown);menuButton.setAttribute('aria-controls',dropdown.id);menuButton.setAttribute('aria-haspopup','menu');menuButton.setAttribute('aria-expanded','false');
  function closeMenu(){dropdown.hidden=true;menuButton.setAttribute('aria-expanded','false');}
  async function deleteConversation(room){
    closeMenu();
    menuButton.focus({preventScroll:true});
    const confirmed=await confirmAction(
      {messageKey:'chat.confirmDelete',messageParams:{name:room.name}},
      {titleKey:'chat.deleteConversation',confirmKey:'chat.delete',cancelKey:'common.cancel',destructive:true}
    );
    if(!confirmed)return;
    await chat.hide(room.id);
    rooms=rooms.filter(item=>item.id!==room.id);
    drafts.delete(room.id);attachments.delete(room.id);
    const viewingRoom=selected?.id===room.id||!selected&&new URLSearchParams(location.search).get('room')===room.id;
    if(viewingRoom){
      if([menuButton,document.body].includes(document.activeElement))history.focus({preventScroll:true});
      cancel();generation++;selected=null;input.value='';
      window.history.replaceState(null,'','message.html');
      header();updateFile();stateMessage(history,{messageKey:'chat.chooseConversation'});
    }
    renderList();schedule(0);
    await saveDraft(room,'').catch(()=>draftFailed(room));
  }
  async function toggleNotifications(room){
    const {muted}=await chat.mute(room.id,!room.muted);
    const listed=rooms.find(item=>item.id===room.id);
    if(listed)listed.muted=muted;
    if(selected?.id===room.id){selected.muted=muted;renderMenu();}
    schedule(0);
  }
  function renderMenu(){
    const focused=document.activeElement?.dataset.menuAction;dropdown.replaceChildren();if(!selected){menuButton.hidden=true;closeMenu();return;}const room=selected,peer=room.participants?.find(p=>p.id!==user.id);
    const actions=room.contactId?[
      ['person',"chat.viewProfile",()=>{location.href=`user.html?id=${encodeURIComponent(room.contactId)}`;}]
    ]:room.isGroup?room.ownerId!==user.id&&!room.closed?[
      ['leave',"chat.leaveGroup",async()=>{if(!await confirmAction({ messageKey: "chat.confirmLeave" }))return;await chat.leaveGroup(room.id);schedule(0);},false,true]
    ]:[]:[
      ['trash',"chat.deleteConversation",()=>deleteConversation(room),false,true],
      ['block',room.blocked?'chat.unblock':'chat.block',async()=>{await chat.block(peer.id,!room.blocked);schedule(0);},!peer],
      ['person',"chat.viewProfile",()=>{location.href=`user.html?id=${encodeURIComponent(peer.id)}`;},!peer]
    ];
    if(!room.contactId)actions.push(['bell',room.muted?'chat.enableNotifications':'chat.disableNotifications',()=>toggleNotifications(room)]);
    menuButton.hidden=!actions.length;menuButton.disabled=!actions.length;if(!actions.length)closeMenu();
    for(const [symbol,label,action,disabled,danger]of actions){
      const b=document.createElement('button');b.type='button';b.className=`chat-dropdown-item${danger?' danger':''}`;b.innerHTML=icon(symbol);
      const actionLabel=document.createElement('span');bindText(actionLabel,label);b.append(actionLabel);
      b.disabled=!!disabled;b.dataset.menuAction=symbol;b.setAttribute('role','menuitem');
      b.onclick=async()=>{
        if(!await pending(b,area,action)||selected?.id!==room.id||dropdown.hidden)return;
        const active=document.activeElement;
        closeMenu();
        if(active===document.body||dropdown.contains(active))menuButton.focus({preventScroll:true});
      };
      dropdown.append(b);
      if(!dropdown.hidden&&focused===symbol)b.focus();
    }
  }
  menuButton.onclick=()=>{dropdown.hidden=!dropdown.hidden;menuButton.setAttribute('aria-expanded',String(!dropdown.hidden));if(!dropdown.hidden){closePicker();dropdown.querySelector('button:not(:disabled)')?.focus();}};
  dropdown.onkeydown=event=>{if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){event.preventDefault();const items=[...dropdown.querySelectorAll('button:not(:disabled)')],index=items.indexOf(document.activeElement),next=event.key==='Home'?0:event.key==='End'?items.length-1:(index+(event.key==='ArrowDown'?1:-1)+items.length)%items.length;items[next]?.focus();}};
  document.addEventListener('click',event=>{if(!event.target.closest('.chat-actions'))closeMenu();if(!picker.contains(event.target)&&!emoji.contains(event.target))closePicker();});
  document.addEventListener('keydown',event=>{
    if(event.key!=='Escape')return;
    if(!dropdown.hidden){closeMenu();menuButton.focus();return;}
    if(!picker.hidden){closePicker();emoji.focus();return;}
    if(editing&&!editing.pending&&composer.contains(event.target)){event.preventDefault();finishEditing({focus:true});}
  });
  function updateComposer(){
    const mode=editing?'edit':'send';
    if(composer.dataset.mode!==mode){
      composer.dataset.mode=mode;
      button(send,editing?'common.save':'chat.send',editing?'check':'send');
      if(editing){
        const label=document.createElement('span');bindText(label,'common.save');send.append(label);
        input.setAttribute('aria-describedby','editing-message-label');
      }
      else input.removeAttribute('aria-describedby');
    }
    editPreview.hidden=!editing;fileStatus.hidden=!!editing;attach.hidden=!!editing;
    input.disabled=!mayEdit(selected)||saving;
    input.readOnly=!!editing?.pending;
    attach.disabled=input.disabled;emoji.disabled=input.disabled||input.readOnly;
    editCancel.disabled=!!editing?.pending;
    const text=input.value.trim();
    const unchanged=editing&&(text===editing.message.text||(!text&&!editing.message.attachment));
    send.disabled=input.disabled||input.readOnly||!!unchanged;
  }
  function beginEditing(message){
    const pinned=bottom();
    if(editing?.message.id!==message.id){
      const draft=editing?.draft??{text:input.value,start:input.selectionStart,end:input.selectionEnd,direction:input.selectionDirection};
      drafts.set(selected.id,draft.text);
      editing={state,message,draft,pending:false};
      input.value=message.text;
      bindMessage(editOriginal,message.text||message.attachment?.name||{messageKey:'chat.image'});
      bindMessage(editStatus,'');updateComposer();closePicker();
      input.setSelectionRange(input.value.length,input.value.length);
    }
    input.focus({preventScroll:true});
    if(pinned)history.scrollTop=history.scrollHeight;
  }
  function finishEditing({focus=false}={}){
    if(!editing)return;
    const pinned=bottom(),{draft}=editing;editing=null;
    input.value=draft.text;input.setSelectionRange(draft.start,draft.end,draft.direction);
    bindMessage(editOriginal,'');bindMessage(editStatus,'');updateComposer();
    if(focus)(input.disabled?history:input).focus({preventScroll:true});
    if(pinned)history.scrollTop=history.scrollHeight;
  }
  editCancel.onclick=()=>finishEditing({focus:true});
  async function saveEdit(){
    const target=editing,{state:s,message}=target,text=input.value;
    if(!valid(s))return;
    target.pending=true;bindMessage(editStatus,'');updateComposer();
    try{
      const saved=await chat.editMessage(s.id,message,text);
      merge(s,{items:[saved]});
      if(editing===target)finishEditing({focus:composer.contains(document.activeElement)||document.activeElement===document.body});
    }catch(error){
      if(editing===target)showError(composer,error);
    }finally{
      target.pending=false;
      if(editing===target){
        updateComposer();
        if(document.activeElement===document.body)(input.disabled?editCancel:input).focus({preventScroll:true});
      }
      schedule(0);
    }
  }
  async function actOnMessage(action,id){
    if(!available(id).includes(action))return;
    const message=messageFor(id),s=state;
    if(action==='edit')beginEditing(message);
    if(action==='copy'){
      const copied=await pending(null,area,()=>navigator.clipboard.writeText(message.text));
      if(copied&&valid(s))notify({messageKey:'chat.copied'});
    }
    if(action==='delete'){
      await pending(null,area,async()=>merge(s,{items:[await chat.deleteMessage(s.id,id)]}));
      schedule(0);
    }
  }
  const unsubscribe=await chat.subscribe(event=>{if(['chat.send','chat.sendDirect','chat.editMessage','chat.deleteMessage','chat.incoming','chat.read','chat.mute','chat.hide','chat.block','reset'].includes(event.operation))schedule(0);});
  const visibility=()=>{if(document.visibilityState==='hidden')clearTimeout(timer);else{schedule(0);scheduleAck();}};document.addEventListener('visibilitychange',visibility);
  window.addEventListener('pagehide',event=>{
    stopped=true;generation++;clearTimeout(timer);cancel();
    if(temporary){
      drafts.delete(temporary.id);attachments.delete(temporary.id);
      if(selected===temporary){
        selected=null;input.value='';closeMenu();closePicker();
        document.querySelector('.chat-container').classList.remove('has-selection');
        header();updateFile();stateMessage(history,{messageKey:'chat.chooseConversation'});
      }
      temporary=null;renderList();
    }
    if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null;}
    if(!event.persisted){unsubscribe();stopLanguage();}
  });
  async function openContact(id,{draftOnly=false}={}){
    if(!id)return;
    openingContact=true;
    const current=generation;
    try{
      await pending(null,area,async()=>{
        const contact=await openDirectWithUnblock(chat,id,confirmAction);
        if(!contact||stopped||current!==generation)return;
        if(contact.visible){
          window.history.replaceState(null,'',`message.html?room=${encodeURIComponent(contact.roomId)}`);
          return;
        }
        const room={id:`contact:${id}`,name:contact.name,contactId:id,participants:[{id,name:contact.name}]};
        if(draftOnly){
          const draft=await chat.loadDraft(room.id);
          if(stopped||current!==generation)return;
          if(!draft.trim()){window.history.replaceState(null,'');return;}
          drafts.set(room.id,draft);
        }
        temporary=room;
        await selectRoom(room);
      });
    }finally{openingContact=false;}
  }
  window.addEventListener('pageshow',async event=>{
    if(!event.persisted)return;
    stopped=false;selected=null;generation++;
    await openContact(window.history.state?.draftContactId,{draftOnly:true});
    schedule(0);
  });
  header();
  await openContact(contactId||window.history.state?.draftContactId,{draftOnly:!contactId});
  await refresh();
});
