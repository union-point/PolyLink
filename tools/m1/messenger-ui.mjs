// Run against the static server: M1_FRONTEND=http://localhost:8001 node tools/m1/messenger-ui.mjs
// Uses isolated mock data in the browser; production configuration is never changed.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { waitForAsync } from './browser-wait.mjs';
const origin=process.env.M1_FRONTEND||'http://localhost:8001';
const browser=await chromium.launch({headless:true,executablePath:process.env.M1_CHROMIUM||undefined});
const context=await browser.newContext({viewport:{width:1440,height:1000}});
await context.route('**/js/config.js',async route=>{
  const response=await route.fetch();
  await route.fulfill({response,body:(await response.text()).replace(/dataMode:\s*['"]http['"]/,"dataMode: 'mock'"),contentType:'application/javascript'});
});
const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
const artifacts=process.env.M1_ARTIFACT_DIR;
async function screenshot(name){if(artifacts){await page.waitForFunction(()=>!document.querySelector('.group-dialog[open][aria-busy=true]')&&![...document.querySelectorAll('.messages > [role=status]')].some(node=>node.textContent==='Բեռնվում է...'));await page.evaluate(()=>document.getAnimations().forEach(animation=>animation.finish()));await mkdir(artifacts,{recursive:true});await page.screenshot({path:`${artifacts}/${name}.png`,fullPage:true});}}
async function ready(){await page.waitForFunction(()=>document.querySelector('.chat-item')&&!document.querySelector('main').inert);}
async function service(work,...args){return page.evaluate(async({work,args})=>{const {chat}=await import('/js/services/index.js');return chat[work](...args);},{work,args});}
try{
  await page.goto(origin+'/message.html');await ready();
  await page.locator('[data-room-id="room-2"]').click();
  const input=page.getByRole('textbox',{name:'Հաղորդագրություն',exact:true});await input.fill('Նոր դիզայնի ստուգում');await page.locator('.send-icon').click();await page.locator('.messages').getByText('Նոր դիզայնի ստուգում',{exact:true}).waitFor();
  await page.locator('.chat-actions .action-icon').first().click();
  const search=page.locator('#chat-search');await search.fill('չգտնվող տեքստ');await page.getByText('Բեռնված հաղորդագրություններում ոչինչ չի գտնվել').waitFor();
  const box=await search.boundingBox(),searchButtonBox=await page.locator('.chat-actions .action-icon').first().boundingBox();assert(box.x<searchButtonBox.x,'Search expands left of its button');
  await screenshot('inline-search');await search.press('Escape');assert.equal(await search.isDisabled(),true);await page.locator('.messages').getByText('Նոր դիզայնի ստուգում',{exact:true}).waitFor();
  await input.fill('Սևագիր');await input.evaluate(node=>node.setSelectionRange(0,0));await page.locator('.emoji-btn').click();await screenshot('emoji-picker');await page.getByRole('button',{name:'Ժպիտ',exact:true}).click();assert.equal(await input.inputValue(),'😀Սևագիր');await page.keyboard.press('Escape');
  await page.locator('input[type=file]').setInputFiles({name:'նկար.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j5N0AAAAASUVORK5CYII=','base64')});
  await page.locator('.attachment-preview img').waitFor();await screenshot('attachment-preview');await page.getByRole('button',{name:'Հեռացնել կցված պատկերը'}).click();assert.equal(await page.locator('.attachment-preview img').count(),0);
  await page.locator('[data-room-id="room-3"]').click();await page.locator('[data-room-id="room-2"]').click();assert.equal(await input.inputValue(),'😀Սևագիր');
  await page.locator('.menu-btn').click();assert.equal(await page.getByRole('menuitem').count(),4);await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Ստեղծել խումբ',exact:true}).click();
  const dialog=page.locator('.group-dialog');await dialog.waitFor();assert.equal(await dialog.locator('.people-list').first().getByRole('button').count(),5);
  assert((await dialog.getByText('Ձեր կոնտակտները').boundingBox()).y<(await dialog.getByRole('searchbox').boundingBox()).y);
  await dialog.getByLabel('Խմբի անունը',{exact:true}).fill('Դիզայնի քննարկում');await dialog.getByRole('button',{name:'Ավելացնել՝ Գևորգ Մանուկյան'}).click();
  assert.equal(await dialog.locator('.person-chip').count(),1);await dialog.getByRole('searchbox').fill('Լիլիթ');await dialog.locator('.people-list').nth(1).getByRole('button',{name:'Ավելացնել՝ Լիլիթ Սարգսյան'}).click();
  await screenshot('create-group-light');await dialog.locator('[data-create]').click();await dialog.waitFor({state:'hidden'});await page.locator('.contact-name').filter({hasText:'Դիզայնի քննարկում'}).waitFor();
  assert.equal(await page.locator('.menu-btn').isVisible(),false,'Owner has no leave menu');
  await page.locator('.contact-info').click();await dialog.waitFor();assert.equal(await dialog.getByText('Խմբի սեփականատեր',{exact:true}).count(),1);assert.equal(await dialog.locator('.people-list').first().locator('.person-name').count(),3);await screenshot('group-members-light');
  await dialog.getByLabel('Խմբի անունը',{exact:true}).fill('Թարմացված քննարկում');await dialog.getByRole('button',{name:'Պահպանել անունը'}).click();await page.locator('.contact-name').filter({hasText:'Թարմացված քննարկում'}).waitFor();
  await dialog.getByRole('button',{name:'Ավելացնել՝ Մարիամ Գրիգորյան'}).click();await dialog.locator('.people-list').first().getByText('Մարիամ Գրիգորյան',{exact:true}).waitFor();
  await dialog.locator('.person-row').filter({hasText:'Մարիամ Գրիգորյան'}).getByRole('button',{name:'Հեռացնել',exact:true}).click();await dialog.getByRole('button',{name:'Ավելացնել՝ Մարիամ Գրիգորյան'}).waitFor();
  await dialog.getByRole('button',{name:'Փակել',exact:true}).last().click();await input.fill('Խմբային հաղորդագրություն');await page.locator('.send-icon').click();await page.locator('.message-author').waitFor();
  await page.evaluate(async()=>{const {setTheme}=await import('/js/shared/ui.js');setTheme('dark');});await screenshot('messenger-dark');
  const contrast=await page.locator('.message-author').first().evaluate(node=>{const rgb=value=>value.match(/[\d.]+/g).slice(0,3).map(Number);const lum=values=>values.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);const a=lum(rgb(getComputedStyle(node).color)),b=lum(rgb(getComputedStyle(node.closest('.messages')).backgroundColor));return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);});assert(contrast>=4.5,`Sender contrast ${contrast}`);
  const roomId=new URL(page.url()).searchParams.get('room');await service('transferOwner',roomId,'6');await page.waitForFunction(()=>!document.querySelector('.menu-btn').hidden);await page.locator('.menu-btn').click();assert.equal(await page.getByRole('menuitem').count(),1);assert.equal(await page.getByRole('menuitem').innerText(),'Լքել խումբը');await screenshot('group-menu-dark');await page.keyboard.press('Escape');
  await page.locator('.contact-info').click();await dialog.waitFor();assert.equal(await dialog.getByRole('button',{name:'Սեփականատեր դարձնել'}).count(),0);await screenshot('group-members-dark');await page.keyboard.press('Escape');
  await page.setViewportSize({width:390,height:844});await screenshot('messenger-mobile-dark');assert(await page.locator('.chat-area').isVisible());await page.locator('.mobile-back').click();assert(await page.locator('.sidebar').isVisible());await page.locator('[data-room-id="room-2"]').click();assert(await page.locator('.chat-area').isVisible());
  await page.evaluate(async()=>{const {setTheme}=await import('/js/shared/ui.js');setTheme('light');});await screenshot('messenger-mobile-light');
  await page.locator('.mobile-back').click();await page.getByRole('button',{name:'Ստեղծել խումբ',exact:true}).click();await screenshot('create-group-mobile');await page.keyboard.press('Escape');
  await page.setViewportSize({width:1440,height:1000});await page.locator('[data-room-id="room-2"]').click();await screenshot('messenger-light');
  for(const width of [320,768,900,1100,1440]){
    await page.setViewportSize({width,height:900});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`No horizontal overflow at ${width}px`);
    const header=await page.locator('.header').boundingBox(),main=await page.locator('main').boundingBox();assert(header.y+header.height<=main.y,`Header clears messenger at ${width}px`);
  }
  await page.locator(`[data-room-id="${roomId}"]`).click();await page.locator('.menu-btn').click();await page.getByRole('menuitem',{name:'Լքել խումբը'}).click();await page.locator('[data-confirm-yes]').click();await page.waitForFunction(id=>![...document.querySelectorAll('.chat-item')].some(node=>node.dataset.roomId===id),roomId);
  await page.evaluate(async()=>{
    const {transaction}=await import('/js/data/mock/store.js');
    await transaction(state=>state.users.push({...state.users[0],id:'99',firstName:'New',lastName:'Contact',name:'New Contact'}),{write:true});
  });
  const connect=page.locator('[data-user-id="99"] .btn-connect'),temporary=page.locator('[data-room-id="contact:99"]');
  async function openContact(){
    await page.goto(origin+'/search.html');
    await connect.click();
    await temporary.waitFor();
    assert.equal(await page.locator('.contact-name').innerText(),'New Contact');
    assert.equal(new URL(page.url()).search,'');
  }
  await openContact();
  assert.equal((await service('directContact','99')).roomId,null);
  const waitForContactDraft=text=>waitForAsync(page,async text=>{
    const {chat}=await import('/js/services/index.js');
    return (await chat.loadDraft('contact:99'))===text;
  },text);
  await input.fill('media:Keep this draft');
  await waitForContactDraft('media:Keep this draft');
  await page.goto(origin+'/search.html');
  await page.goBack();await temporary.waitFor();
  await page.waitForFunction(()=>document.querySelector('.message-input textarea').value==='media:Keep this draft');
  assert.equal((await service('directContact','99')).roomId,null);
  await openContact();
  assert.equal(await input.inputValue(),'media:Keep this draft');
  await input.fill(' ');
  await waitForContactDraft('');
  await page.goto(origin+'/search.html');
  await page.goBack();await ready();
  assert.equal(await temporary.count(),0);
  await openContact();
  assert.equal(await input.inputValue(),'');
  await input.fill('   ');await page.locator('.send-icon').click();
  await page.locator('.chat-area [role=alert]').filter({hasText:/\S/}).waitFor();
  assert.equal((await service('directContact','99')).roomId,null);
  await page.evaluate(async()=>{
    const {mockControls}=await import('/js/data/client.js');
    await (await mockControls()).failNext('chat.sendDirect');
  });
  await input.fill('First direct message');
  await page.locator('.send-icon').click();
  await page.locator('.chat-area [role=alert]').filter({hasText:/\S/}).waitFor();
  assert.equal(await input.inputValue(),'First direct message');
  assert.equal((await service('directContact','99')).roomId,null);
  await screenshot('temporary-conversation');
  await page.locator('.send-icon').click();
  await page.locator('.messages').getByText('First direct message',{exact:true}).waitFor();
  const {roomId:directRoom,visible}=await service('directContact','99');
  assert(visible);
  assert.equal(new URL(page.url()).searchParams.get('room'),directRoom);
  assert.equal(await temporary.count(),0);
  assert.equal((await service('messages',directRoom)).length,1);
  assert.equal(await service('loadDraft','contact:99'),'');
  await page.goto(origin+'/search.html');await connect.click();
  await page.waitForURL('**/message.html?room='+directRoom);
  await page.locator('.messages').getByText('First direct message',{exact:true}).waitFor();
  await screenshot('saved-conversation');
  console.log('Direct chat checks passed: search entry, draft recovery, discard of empty drafts, blank and failed sends, first send, and reopening saved history.');

  const own=page.locator('.message.sent').filter({hasText:'First direct message'}),trigger=own.locator('[data-message-menu]');
  const messageActions=page.locator('#message-actions'),editPreview=page.locator('.editing-preview');
  await input.fill('Keep this draft');
  await input.evaluate(node=>node.setSelectionRange(1,5,'backward'));
  await page.locator('input[type=file]').setInputFiles({name:'draft.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j5N0AAAAASUVORK5CYII=','base64')});
  const draftImage=page.locator('.attachment-preview img');
  await draftImage.waitFor();
  await trigger.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await editPreview.waitFor();
  assert.equal(await input.inputValue(),'First direct message');
  assert.equal(await draftImage.isVisible(),false);
  await input.fill('Revised while keeping my draft');
  const changeLanguage=language=>page.evaluate(async value=>(await import('/js/i18n/preferences.js')).changeLanguage(value),language);
  await changeLanguage('en');
  await editPreview.getByText('Editing message',{exact:true}).waitFor();
  assert.equal(await page.getByRole('textbox',{name:'Message',exact:true}).inputValue(),'Revised while keeping my draft');
  await screenshot('inline-message-edit');
  await changeLanguage('hy');
  await page.evaluate(async()=>{
    const {mockControls}=await import('/js/data/client.js');
    await (await mockControls()).failNext('chat.editMessage');
  });
  const save=page.getByRole('button',{name:'Պահպանել',exact:true});
  await save.focus();await save.press('Enter');
  await page.locator('.composer [role=alert]').filter({hasText:/\S/}).waitFor();
  assert.equal(await input.inputValue(),'Revised while keeping my draft');
  assert(await input.evaluate(node=>node===document.activeElement));
  await input.press('Escape');
  assert.equal(await input.inputValue(),'Keep this draft');
  assert.deepEqual(await input.evaluate(node=>[node.selectionStart,node.selectionEnd,node.selectionDirection]),[1,5,'backward']);
  await draftImage.waitFor();

  await page.setViewportSize({width:390,height:844});
  await page.evaluate(async()=>{const {setTheme}=await import('/js/shared/ui.js');setTheme('dark');});
  const cdp=await context.newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
  const bubble=await own.locator('.message-text').boundingBox();
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:bubble.x+bubble.width/2,y:bubble.y+bubble.height/2}]});
  await messageActions.getByRole('menuitem',{name:'Ջնջել հաղորդագրությունը'}).waitFor();
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await messageActions.getByRole('menuitem',{name:'Ջնջել հաղորդագրությունը'}).click();
  assert.equal(await messageActions.getAttribute('role'),'group');
  assert.equal(await page.locator('dialog[open], [aria-modal=true]').count(),0);
  const popover=await messageActions.boundingBox();
  const history=await page.locator('.messages').boundingBox();
  assert(popover.x>=history.x&&popover.x+popover.width<=history.x+history.width&&popover.y>=history.y&&popover.y+popover.height<=history.y+history.height);
  await screenshot('anchored-message-delete');
  await input.click();
  await messageActions.waitFor({state:'hidden'});
  assert.equal(await input.inputValue(),'Keep this draft');
  assert.equal(await own.count(),1);
  await context.grantPermissions(['clipboard-read','clipboard-write']);
  await trigger.click();
  await messageActions.getByRole('menuitem',{name:'Պատճենել հաղորդագրությունը'}).click();
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'First direct message');
  await cdp.detach();
  await trigger.click();
  await messageActions.getByRole('menuitem',{name:'Խմբագրել հաղորդագրությունը'}).click();
  await service('block','99',true);
  await page.locator('.message-input textarea:disabled').waitFor();
  await editPreview.getByRole('button',{name:'Չեղարկել'}).click();
  assert(await page.locator('.messages').evaluate(node=>node===document.activeElement));
  assert.equal(await input.inputValue(),'Keep this draft');
  await trigger.click();
  assert.deepEqual(await messageActions.getByRole('menuitem').allTextContents(),['Պատճենել հաղորդագրությունը','Ջնջել հաղորդագրությունը']);
  assert.deepEqual(errors,[]);
  console.log('Messenger UI checks passed: contacts, group controls, sending, drafts, search, emoji, images, themes, keyboard editing, touch menu, and non-modal deletion.');
}finally{await browser.close();}
