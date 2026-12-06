import { registerForVerification } from '../m1/enrollment-fixture.mjs';
import { waitForAsync } from '../m1/browser-wait.mjs';
import assert from 'node:assert/strict';
import {origin,api,password,email,contexts,errors,payloads,sends,context,proof,call,chat,image,downloadCode,exportData} from './browser-support.mjs';

async function mutateMessage(sender,recipients,room,original,label){
  const url=`${origin}/message.html?room=${room}`,message=`[data-message-id="${original.id}"]`;
  for(const page of [sender,...recipients]){
    await page.goto(url);await page.locator(message).waitFor();
  }
  for(const page of recipients){
    await page.locator(`${message} [data-message-menu]`).click();
    assert.deepEqual(await page.locator('#message-actions [role=menuitem]').allTextContents(),['Պատճենել հաղորդագրությունը']);
    await page.keyboard.press('Escape');
  }

  const draft=sender.locator('.message-input textarea');await draft.fill(`${label} draft`);
  const trigger=sender.locator(`${message} [data-message-menu]`),preview=sender.locator('.editing-preview');
  const openEdit=()=>sender.getByRole('menuitem',{name:'Խմբագրել հաղորդագրությունը'}).click();
  await sender.locator(`${message} .message-text`).click({button:'right'});
  await openEdit();await preview.waitFor();
  assert.equal(await draft.inputValue(),`${label} original`);
  assert.equal(await preview.locator('.editing-original').innerText(),`${label} original`);
  await draft.fill('Discard this edit');
  await preview.getByRole('button',{name:'Չեղարկել'}).click();
  assert.equal(await draft.inputValue(),`${label} draft`);
  await trigger.click();await openEdit();
  await draft.fill(`  ${label} revised text\nsecond line  `);
  await sender.getByRole('button',{name:'Պահպանել',exact:true}).click();
  await preview.waitFor({state:'hidden'});
  assert.equal(await draft.inputValue(),`${label} draft`);
  for(const page of [sender,...recipients]){
    await page.locator(`${message} [data-i18n="chat.edited"]`).waitFor();
    assert.equal(await page.locator(`${message} [data-i18n-content]`).textContent(),`${label} revised text\nsecond line`);
  }

  const openDelete=async()=>{await trigger.click();await sender.getByRole('menuitem',{name:'Ջնջել հաղորդագրությունը'}).click();};
  const confirm=sender.locator('#message-actions[role=group]');
  await openDelete();await confirm.getByRole('button',{name:'Չեղարկել'}).click();
  assert.equal(await sender.locator(message).count(),1);
  await openDelete();assert.equal(await sender.locator('dialog[open], [aria-modal=true]').count(),0);
  await confirm.getByRole('button',{name:'Ջնջել',exact:true}).click();
  for(const page of [sender,...recipients])await page.locator(message).waitFor({state:'detached'});
  for(const page of recipients){
    await page.reload();await page.locator('.message-input textarea:not(:disabled)').waitFor();
    assert(!(await chat(page,'messages',room)).some(item=>item.id===original.id));
  }
  await draft.fill('');
}

try{
  // Recipients publish fully backed-up identities once, then go offline.
  const a=await context(1),offline=[];let unconfiguredId;
  for(let i=1;i<=4;i++){
    const entry=i===1?a:await context(i);const challenge=await registerForVerification(entry.p,{email:email(i),password,firstName:'M6',lastName:`User${i}`,role:'graduate'});
    await call(entry.p,'auth','verifyEmail',[{challengeId:challenge.challengeId,code:await proof(email(i))}]);
    if(i<4){await call(entry.p,'auth','login',[{email:email(i),password}]);const user=await call(entry.p,'auth','me');offline.push(user.id);}
    else{const people=await call(a.p,'search','people',[{q:'M6 User4'}]);unconfiguredId=people[0].id;}
    if(i>1)await entry.ctx.close();
  }
  const [au,bu,cu]=offline;
  await a.p.goto(origin+'/message.html');await a.p.locator('.create-group').click();
  const dialog=a.p.locator('.group-dialog');await dialog.locator('input:not([type=search])').fill('M6 offline study');await dialog.locator('input[type=search]').fill('M6 User2');
  await dialog.locator('.people-list button.person-row').filter({hasText:'M6 User2'}).first().click();assert.equal(await dialog.locator('input:not([type=search])').inputValue(),'M6 offline study');
  await dialog.locator('[data-create]').click();await dialog.waitFor({state:'hidden'});
  await a.p.waitForFunction(()=>new URLSearchParams(location.search).has('room'));const room=new URL(a.p.url()).searchParams.get('room');
  await chat(a.p,'send',room,{text:'M6 secret before addition'});await a.p.locator('.message-input textarea').fill('M6 draft survives membership changes');
  await a.p.locator('.contact-info').click();
  await dialog.locator('input[type=search]').fill('M6 User4');await dialog.locator('.people-list button.person-row').filter({hasText:'M6 User4'}).first().click();await dialog.getByRole('status').filter({hasText:'գաղտնագրված հաշվի կարգավորումը'}).waitFor();assert.equal((await chat(a.p,'participants',room)).participants.length,2);
  await dialog.locator('input[type=search]').fill('M6 User3');await dialog.locator('.people-list button.person-row').filter({hasText:'M6 User3'}).first().click();await waitForAsync(a.p,async room=>{const {chat}=await import('/js/services/index.js');return (await chat.participants(room)).participants.length===3;},room);
  await dialog.locator('input:not([type=search])').fill('M6 renamed group');await dialog.getByRole('button',{name:'Պահպանել անունը',exact:true}).click();
  await waitForAsync(a.p,async room=>{const {chat}=await import('/js/services/index.js');return (await chat.participants(room)).name==='M6 renamed group';},room);
  await a.p.waitForFunction(()=>[...document.querySelectorAll('.group-dialog button')].some(button=>button.textContent==='Փակել'&&!button.disabled));
  if(process.env.M6_SCREENSHOT)await a.p.screenshot({path:process.env.M6_SCREENSHOT});
  await dialog.locator('.dialog-footer').getByRole('button',{name:'Փակել',exact:true}).click();assert.equal(await a.p.locator('.message-input textarea').inputValue(),'M6 draft survives membership changes');
  const b=await context(2),c=await context(3);assert.equal((await chat(b.p,'messages',room)).length,1);assert.equal((await chat(c.p,'messages',room)).length,0);
  const directMessage=await chat(a.p,'sendDirect',bu,{text:'M6 direct original'});
  await mutateMessage(a.p,[b.p],directMessage.roomId,directMessage,'M6 direct');
  const groupMessage=await chat(a.p,'send',room,{text:'M6 group original'});
  await chat(c.p,'send',room,{text:'M6 secret after addition'});assert.equal((await chat(b.p,'messages',room)).length,3);
  await mutateMessage(a.p,[b.p,c.p],room,groupMessage,'M6 group');
  assert.equal((await chat(b.p,'messages',room)).length,2);
  const oldImage=await image(b.p,room);const oldRequest=sends.at(-1);assert.equal((await exportData(c.p,password)).messages.length,1);
  let lost=false;await a.ctx.route(api+`/chat/rooms/${room}/participants/${bu}`,async route=>{if(route.request().method()==='DELETE'&&!lost){const response=await route.fetch();assert.equal(response.status(),200);lost=true;await route.abort('failed');}else await route.continue();});
  await assert.rejects(chat(a.p,'removeParticipant',room,bu));assert(lost);await a.ctx.close();
  await assert.rejects(chat(b.p,'messages',room));await c.p.goto(origin+'/message.html?room='+room);
  await waitForAsync(c.p,async room=>{const {chat}=await import('/js/services/index.js');return (await chat.participants(room)).keySnapshot.keyState==='ready';},room);
  const back=await context(1);const receipt=await chat(back.p,'removeParticipant',room,bu);assert.equal(receipt.membershipVersion,'3');
  await chat(back.p,'addParticipant',room,bu);assert.equal((await chat(b.p,'messages',room)).length,0);assert.equal(await downloadCode(b.p,oldImage.attachmentId),'NOT_FOUND');
  const replay=await b.p.evaluate(async({room,request})=>{const {loadTransport}=await import('/js/data/http/transport.js');const api=await loadTransport();await api.restore();try{await api.request({method:'post',url:`/chat/rooms/${room}/messages`,data:request});return 'allowed';}catch(e){return e.code;}},{room,request:oldRequest});assert.equal(replay,'NOT_FOUND');
  assert.equal((await exportData(b.p,password)).messages.length,0);
  await chat(b.p,'block',au,true);await chat(b.p,'send',room,{text:'M6 group ignores direct block'});const ownImage=await image(b.p,room);const exported=await exportData(b.p,password);assert.equal(exported.messages.length,2);assert(exported.messages.at(-1).attachment.path);assert(!JSON.stringify(exported).includes('privateKey'));assert(!JSON.stringify(exported).includes('sealedPacket'));
  await chat(back.p,'transferOwner',room,cu);await chat(back.p,'leaveGroup',room);assert.equal((await chat(c.p,'participants',room)).ownerId,cu);
  await call(c.p,'settings','deleteAccount',[{password}]);assert.equal((await chat(b.p,'participants',room)).ownerId,bu);assert.equal((await chat(b.p,'messages',room)).length,2);
  await chat(b.p,'send',room,{text:'M6 surviving single member'});
  // A lost create response never creates a second room, even after a reload.
  const d=await context(4);await call(d.p,'auth','login',[{email:email(4),password}]);
  let lostCreate=false;await b.ctx.route(api+'/chat/groups',async route=>{if(!lostCreate){const response=await route.fetch();assert.equal(response.status(),200);lostCreate=true;await route.abort('failed');}else await route.continue();});
  const draft={name:'M6 durable create',userIds:[unconfiguredId]};await assert.rejects(chat(b.p,'createGroup',draft));await b.p.reload();const created=await chat(b.p,'createGroup',draft);assert(created.roomId);assert.equal((await chat(b.p,'list')).filter(r=>r.name==='M6 durable create').length,1);
  await call(d.p,'settings','deactivate',[{password}]);assert.equal(await call(d.p,'auth','me'),null);
  assert(!payloads.some(body=>body.includes('M6 secret ')||body.includes('revised text')||body.includes(password)||body.includes('private-image-name.png')));assert.equal(errors.length,0,errors.join('\n'));
  console.log('M6 browser acceptance passed: direct and group message changes, offline create/add, owner controls, missing keys, draft retention, removal/rejoin, rotation resumption, durable lost replies, own image export, deletion succession and deactivation.');
}catch(error){for(const ctx of contexts)for(const p of ctx.pages())console.error('M6 page:',p.url(),'alerts:',await p.locator('[role=alert]').allTextContents().catch(()=>[]));console.error('Page errors:',errors);throw error;}
finally{for(const ctx of contexts)await ctx.close();}
