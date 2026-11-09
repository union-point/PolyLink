import { bindText, bindAttribute } from '../i18n/runtime.js';
import { chat, search } from '../services/index.js';
import { icon } from './icons.js';

// Directory names are untrusted; only static icons use innerHTML.
export function groupControls({user,onChange,getContacts=()=>[]}){
  const make=(tag,className,text)=>{const node=document.createElement(tag);node.className=className;if(text?.messageKey)bindText(node,text.messageKey,text.messageParams);else if(text)node.textContent=text;return node;};
  const dialog=make('dialog','group-dialog');dialog.setAttribute('aria-labelledby','group-dialog-title');document.body.append(dialog);
  const heading=make('div','dialog-header'),avatar=make('div','avatar'),headingText=make('div','dialog-heading'),title=make('h2',''),subtitle=make('p','');
  title.id='group-dialog-title';avatar.innerHTML=icon('group');headingText.append(title,subtitle);heading.append(avatar,headingText);
  const form=make('form','group-form'),body=make('div','dialog-body'),nameLabel=make('label','dialog-field'),name=make('input',''),queryLabel=make('label','dialog-field'),query=make('input','');
  const contactsTitle=make('h3','section-label',{ messageKey: "chat.yourContacts" }),contacts=make('div','people-list'),selection=make('div','selected-people'),results=make('div','people-list'),membersTitle=make('h3','section-label'),members=make('div','people-list'),status=make('p','dialog-status'),actions=make('div','dialog-footer');
  name.maxLength=100;name.required=true;bindAttribute(name, 'placeholder', "chat.groupNameExample");nameLabel.append(make('span','',{ messageKey: "chat.groupName" }),name);
  query.type='search';bindAttribute(query, 'placeholder', "chat.nameSearch");queryLabel.append(make('span','',{ messageKey: "chat.searchPeople" }),query);status.setAttribute('role','status');
  body.append(nameLabel,selection,contactsTitle,contacts,queryLabel,results,membersTitle,members,status);form.append(body,actions);dialog.append(heading,form);
  form.noValidate=true;
  const clearStatus=()=>{status.removeAttribute('data-i18n');status.textContent='';};
  const failure=error=>bindText(status,error.messageKey==='chat.groupNameRequired'?'chat.groupNameRequired':error.code==='RECIPIENT_UNCONFIGURED'?'chat.recipientUnconfigured':'chat.operationFailed');
  function validName(){if(!name.value.trim()){name.focus();throw Object.assign(new Error('Group name required'),{messageKey:'chat.groupNameRequired'});}return true;}
  let room,draftName='',selected=new Map(),people=[],generation=0,busy=false,searchTimer;
  const personName=person=>person.name||[person.firstName,person.lastName].filter(Boolean).join(' ');
  function button(label,work,parent=actions,className='dialog-button'){const b=make('button',className,label);b.type='button';b.onclick=()=>run(work);parent.append(b);return b;}
  const close=button('',()=>dialog.close(),heading,'icon-button');close.innerHTML=icon('close');bindAttribute(close, 'aria-label', "chat.close");
  function availability(){
    dialog.querySelectorAll('button,input').forEach(node=>node.disabled=busy);
    name.disabled=busy||!!room&&!room.canManage;query.disabled=busy||!!room&&!room.canManage;
    const create=actions.querySelector('[data-create]');if(create)create.disabled=busy||!name.value.trim()||!selected.size;
    dialog.setAttribute('aria-busy',String(busy));
  }
  async function run(work){if(busy)return;busy=true;bindText(status, "chat.saving");availability();try{await work();clearStatus();}catch(error){failure(error);}finally{busy=false;availability();}}
  async function reload(){room=await chat.participants(room.id);render();onChange();}
  function personRow(person){
    const row=make('div','person-row'),picture=make('div','avatar',personName(person).slice(0,1)),details=make('div','person-details');
    details.append(make('span','person-name',personName(person)));row.append(picture,details);return row;
  }
  function selectable(person,parent){
    const row=personRow(person),b=make('button','person-row');b.type='button';b.append(...row.childNodes);const mark=make('span','selection-mark');mark.innerHTML=icon(selected.has(person.id)?'check':'plus');b.append(mark);
    b.setAttribute('aria-pressed',String(selected.has(person.id)));bindAttribute(b,'aria-label',selected.has(person.id)?'chat.removePerson':'chat.addPerson',{name:personName(person)});
    b.onclick=()=>run(async()=>{if(room){await chat.addParticipant(room.id,person.id);await reload();}else{if(selected.has(person.id))selected.delete(person.id);else if(selected.size<99)selected.set(person.id,person);render();}});parent.append(b);
  }
  function renderPeople(){
    const existing=person=>person.id!==user.id&&!room?.participants.some(member=>member.id===person.id);
    contacts.replaceChildren();const known=getContacts().filter(existing);contactsTitle.hidden=contacts.hidden=!!room&&!room.canManage;
    if(!contacts.hidden){for(const person of known)selectable(person,contacts);if(!known.length)contacts.append(make('p','people-empty',{ messageKey: "chat.emptyContacts" }));}
    results.replaceChildren();if(query.value.trim()){const found=people.filter(existing);for(const person of found)selectable(person,results);if(!found.length)results.append(make('p','people-empty',{ messageKey: "chat.noPeople" }));}
    results.hidden=!query.value.trim()||!!room&&!room.canManage;
  }
  function render(){
    bindText(title,room?'chat.aboutGroup':'chat.createGroup');bindText(subtitle,room?'chat.participantCount':'chat.createInstructions',room?{count:room.participants.length}:{});
    name.value=room?.name||draftName;queryLabel.hidden=!!room&&!room.canManage;selection.replaceChildren();members.replaceChildren();actions.replaceChildren();
    if(room)body.replaceChildren(nameLabel,membersTitle,members,contactsTitle,contacts,queryLabel,results,status);
    else body.replaceChildren(nameLabel,selection,contactsTitle,contacts,queryLabel,results,membersTitle,members,status);
    membersTitle.hidden=members.hidden=!room;if(room)bindText(membersTitle, "chat.members");
    if(room){
      for(const person of room.participants){const row=personRow(person),details=row.querySelector('.person-details');details.append(make('span','person-role',{messageKey:person.id===room.ownerId?'chat.owner':person.id===user.id?'chat.you':'chat.member'}));members.append(row);
        if(room.canManage&&person.id!==user.id){const controls=make('div','person-actions');row.append(controls);
          button({ messageKey: "chat.makeOwner" },async()=>{await chat.transferOwner(room.id,person.id);await reload();},controls,'text-button');
          button({ messageKey: "chat.remove" },async()=>{await chat.removeParticipant(room.id,person.id);await reload();},controls,'text-button danger');
        }
      }
      if(room.canManage)button({ messageKey: "chat.saveName" },async()=>{if(!validName())return;await chat.renameGroup(room.id,name.value);await reload();},actions,'dialog-button primary');
    }else{
      for(const [id,person] of selected){const chip=button('',()=>{selected.delete(id);render();},selection,'person-chip');chip.append(make('span','',personName(person)));chip.insertAdjacentHTML('beforeend',icon('close'));bindAttribute(chip,'aria-label','chat.removePerson',{name:personName(person)});}
      const create=button({messageKey:selected.size?'chat.createGroupCount':'chat.createGroup',messageParams:{count:selected.size+1}},async()=>{if(!validName()||!selected.size)return;const result=await chat.createGroup({name:name.value,userIds:[...selected.keys()]});dialog.close();onChange(result.roomId);},actions,'dialog-button primary');create.dataset.create='';
    }
    button({ messageKey: "chat.close" },()=>dialog.close());renderPeople();availability();
  }
  name.oninput=()=>{if(!room)draftName=name.value;availability();};
  query.oninput=()=>{
    results.replaceChildren();people=[];clearTimeout(searchTimer);const revision=++generation;
    if(!query.value.trim()){renderPeople();return;}results.hidden=false;results.append(make('p','people-empty',{ messageKey: "chat.searching" }));
    searchTimer=setTimeout(async()=>{try{const found=await search.people({q:query.value});if(revision!==generation||!dialog.open)return;people=found;renderPeople();availability();}catch(error){if(revision===generation&&dialog.open)failure(error);}},200);
  };
  form.onsubmit=event=>{event.preventDefault();actions.querySelector('[data-create]')?.click();};dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});dialog.addEventListener('close',()=>{generation++;clearTimeout(searchTimer);});
  return {
    create(){room=null;draftName='';selected.clear();people=[];generation++;query.value='';clearStatus();render();dialog.showModal();name.focus();},
    async manage(id){const revision=++generation;const details=await chat.participants(id);if(revision!==generation)return;room=details;selected.clear();people=[];query.value='';clearStatus();render();if(!dialog.open)dialog.showModal();close.focus();}
  };
}
