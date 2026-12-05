// Run against a static server: M1_FRONTEND=http://localhost:8001 node tools/m1/i18n-ui.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { isolateDecorativeAssets } from './browser-assets.mjs';

const origin = process.env.M1_FRONTEND || 'http://localhost:8001';
const browser = await chromium.launch({ headless: true, executablePath: process.env.M1_CHROMIUM || undefined });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await isolateDecorativeAssets(context);
await context.route('**/js/config.js', async route => {
  const response = await route.fetch();
  await route.fulfill({ response, body: (await response.text()).replace(/dataMode:\s*['"]http['"]/, "dataMode: 'mock'"), contentType: 'application/javascript' });
});
const page = await context.newPage(), errors = [];
page.on('pageerror', error => errors.push(error.message));
const languageControl = '[data-language-switcher], [data-setting="language"]';
async function ready(target = page) {
  try { await target.locator('[data-language-style]').waitFor({ state: 'attached' }); }
  catch (error) {
    console.error('Localization startup failure', await target.evaluate(() => ({url:location.href,body:document.body.outerHTML.slice(0,1200)})));
    throw error;
  }
  await target.waitForFunction(() => !document.querySelector('body > [inert]'));
  await target.waitForFunction(() => [...document.querySelectorAll('link[rel=stylesheet]')].every(link => link.disabled || link.sheet),null,{timeout:10000});
  await target.evaluate(() => document.fonts.ready);
}
async function switchTo(language, target = page) {
  const control = target.locator(languageControl);
  if (await control.count()) await control.selectOption(language);
  else await target.evaluate(async value => {
    const { changeLanguage } = await import('/js/i18n/preferences.js');
    await changeLanguage(value);
  }, language);
  await target.waitForFunction(value => document.documentElement.lang === value, language);
}
async function validateBindings(target = page) {
  assert.deepEqual(await target.evaluate(async () => {
    const { catalogs } = await import('/js/i18n/runtime.js');
    return [...document.querySelectorAll('*')].flatMap(element => [...element.attributes]
      .filter(attribute => ['data-i18n','data-i18n-placeholder','data-i18n-title','data-i18n-aria-label','data-i18n-alt','data-i18n-data-placeholder'].includes(attribute.name))
      .map(attribute => attribute.value).filter(key => !catalogs.en[key]));
  }), [], 'Every authored binding has an English translation');
}
try {
  // All ten member pages, then six public authentication pages. Enrollment has its own restricted session.
  const memberPages = ['profile.html','user.html?id=2','search.html','settings.html','message.html?room=room-2',
    'events.html','post.html?id=1','forum.html','new-topic.html','topic.html?id=topic-1'];
  const authEntryPages = ['login.html','register.html'];
  const authPagesWithSwitcher = ['forgot.html','verify-code.html','reset-password.html','2fa-verify.html'];
  for (const path of [...memberPages, ...authEntryPages, ...authPagesWithSwitcher]) {
    await page.goto(`${origin}/${path}`); await ready();
    assert.equal(await page.locator('[data-language-switcher]').count(), authPagesWithSwitcher.includes(path) ? 1 : 0, path);
    await switchTo('hy');
    const draft = page.locator('input[type=search]:enabled, input[type=text]:enabled:not([readonly]), textarea:enabled').filter({ visible: true }).first();
    const hasDraft = await draft.count();
    if (hasDraft) await draft.fill('Unchanged draft Հայերեն');
    const before = hasDraft ? await draft.inputValue() : null;
    await switchTo('en'); await validateBindings();
    if (hasDraft) assert.equal(await draft.inputValue(), before, `${path}: retain input`);
    assert.equal(await page.locator('[data-setting=language] option[value=ru]').count(), 0);
    await switchTo('hy');
  }
  for (const width of [390,768]) {
    await page.setViewportSize({width,height:900});
    for (const path of memberPages) {
      await page.goto(`${origin}/${path}`); await ready(); await switchTo('en');
      assert.equal(await page.locator('.header').locator(languageControl).count(), 0, `${path} ${width}: no language control in navigation`);
      const layout = await page.evaluate(() => {
        const header=document.querySelector('.header').getBoundingClientRect();
        const body=document.querySelector('body > .settings-container,body > .profile-container,body > main.container,body > .container,main');
        return { header:header.bottom,content:body.getBoundingClientRect().top,width:innerWidth,scroll:document.documentElement.scrollWidth };
      });
      if (layout.scroll > layout.width+1) console.error('Overflow elements', await page.evaluate(() => [...document.querySelectorAll('body *')].filter(node=>node.getBoundingClientRect().right>innerWidth+1).slice(0,10).map(node=>({tag:node.tagName,className:node.className,text:node.textContent.slice(0,60),bounds:node.getBoundingClientRect().toJSON()}))));
      assert(layout.content >= layout.header-1,`${path} ${width}: header clears page content ${JSON.stringify(layout)}`);
      assert(layout.scroll <= layout.width+1,`${path} ${width}: translated layout does not overflow ${JSON.stringify(layout)}`);
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of authEntryPages) {
    await page.goto(`${origin}/${path}`); await ready();
    assert.equal(await page.locator(languageControl).count(), 0, `${path}: no language selector on mobile`);
  }
  await page.setViewportSize({width:1280,height:900});
  await page.goto(`${origin}/settings.html`); await ready();
  for (const [language, discussion, peer, backups] of [
    ['en', /forum topics/, /other members/, /Backups/],
    ['hy', /ֆորումի/, /այլ օգտատերերի/, /պահուստային/i],
  ]) {
    await switchTo(language);
    assert.match(await page.locator('[data-i18n="settings.deleteDescription"]').innerText(), discussion);
    await page.locator('.danger-zone .btn-danger').click();
    const confirmation = page.locator('#confirm-text');
    await confirmation.waitFor();
    const text = await confirmation.innerText();
    for (const phrase of [discussion, peer, backups]) assert.match(text, phrase);
    assert.equal(await page.locator('#confirm-password-delete').evaluate(input => input === document.activeElement), true);
    await page.keyboard.press('Escape');
    await confirmation.waitFor({state:'hidden'});
  }
  assert.equal(await page.evaluate(async () => {
    const { transaction } = await import('/js/data/mock/store.js');
    await transaction(state => { state.settings[state.sessionUserId].language='ru'; state.users[0].description='Unchanged Հայերեն content'; },{write:true});
    const { settings } = await import('/js/services/index.js');
    const result = await settings.get();
    const content = await transaction(state => state.users[0].description);
    return result.language === 'hy' && content === 'Unchanged Հայերեն content';
  }), true, 'Legacy mock language conversion retains user content');
  await switchTo('hy');
  const peer = await context.newPage();
  await peer.goto(`${origin}/settings.html`); await ready(peer);
  await peer.locator('#edit-email-btn').click();
  await peer.locator('#new-email').fill('retained@polytechnic.am');
  await switchTo('en');
  await peer.waitForFunction(() => document.documentElement.lang === 'en');
  assert.equal(await peer.locator('#new-email').inputValue(),'retained@polytechnic.am');
  assert.equal(await peer.locator('[data-setting=language]').inputValue(),'en');
  await peer.close();
  await switchTo('hy');
  await page.evaluate(async () => {
    const {settings} = await import('/js/services/index.js');
    window.restoreSettingsUpdate=settings.update;
    settings.update=async()=>{throw new Error('offline');};
  });
  const previousHeaderHeight=await page.locator('.header').evaluate(header=>header.getBoundingClientRect().height);
  await page.locator('[data-setting=language]').selectOption('en');
  await page.locator('[data-language-status]').waitFor({state:'visible'});
  assert.equal(await page.locator('html').getAttribute('lang'),'hy');
  assert.equal(await page.locator('[data-setting=language]').inputValue(),'hy');
  assert.equal(await page.locator('.header').evaluate(header=>header.getBoundingClientRect().height),previousHeaderHeight,'Save failure feedback must not resize navigation');
  await page.evaluate(async()=>{const {settings}=await import('/js/services/index.js');settings.update=window.restoreSettingsUpdate;});
  await switchTo('en');
  for (const path of authEntryPages) {
    await page.goto(`${origin}/${path}`); await ready();
    assert.equal(await page.locator('html').getAttribute('lang'), 'en', `${path}: keeps the language saved in Settings`);
  }
  await page.locator('#firstname').fill('Demo');
  await page.locator('#lastname').fill('Graduate');
  await page.locator('#email').fill('new.graduate@polytechnic.am');
  await page.locator('#password').fill('DemoPass123!');
  await page.locator('#confirm').fill('DemoPass123!');
  await page.locator('#submit-btn').click();
  await page.waitForURL('**/profile_info.html'); await ready();
  assert.equal(await page.evaluate(async () => {
    const {transaction}=await import('/js/data/mock/store.js');
    return transaction(state=>state.settings[state.enrollmentUserId].language);
  }), 'en', 'Registration initializes the account with the active language');
  // Keep a known enabled form field and the underlying official option value across switching.
  const enrollmentInput = page.locator('#profile-info-form input:not([type]):enabled:not([readonly])').first();
  const enrollmentBefore = await enrollmentInput.inputValue();
  await switchTo('hy'); await switchTo('en'); await validateBindings();
  assert.equal(await enrollmentInput.inputValue(), enrollmentBefore);

  // Independent fixture makes preference races deterministic without network or clock delays.
  const fixture = await context.newPage();
  await fixture.route(`${origin}/i18n-fixture`, route => route.fulfill({ contentType:'text/html', body:'<!doctype html><html lang="hy"><body><p id="status"></p></body></html>' }));
  await fixture.goto(`${origin}/i18n-fixture`);
  assert.equal(await fixture.evaluate(async () => {
    const { settings } = await import('/js/services/index.js');
    const locale = await import('/js/i18n/runtime.js');
    const preferences = await import('/js/i18n/preferences.js');
    preferences.mountLanguageSwitcher();
    let resolve;
    settings.get = () => new Promise(done => { resolve = done; });
    const pending = preferences.initializeAccountLanguage({id:'race'});
    window.dispatchEvent(new StorageEvent('storage',{key:'polylink.language.account.race',newValue:'en'}));
    resolve({language:'hy'}); await pending;
    return locale.getLanguage();
  }), 'en', 'An old GET must not overwrite a newer preference from another tab');
  assert.deepEqual(await fixture.evaluate(async () => {
    const { settings } = await import('/js/services/index.js');
    const locale = await import('/js/i18n/runtime.js');
    const preferences = await import('/js/i18n/preferences.js');
    settings.get = async () => ({language:'hy'}); await preferences.initializeAccountLanguage({id:'failure'});
    settings.update = async () => { throw new Error('offline'); };
    try { await preferences.changeLanguage('en'); } catch {}
    return [locale.getLanguage(),localStorage.getItem('polylink.language.account.failure')];
  }), ['hy','hy'], 'Failed saves retain both active and cached language');
  await fixture.evaluate(async () => {
    const { confirmAction } = await import('/js/shared/ui.js');
    const parent = document.createElement('dialog'); parent.id='parent'; parent.innerHTML='<input value="retained">';
    document.body.append(parent); parent.showModal();
    confirmAction({messageKey:'common.confirmAction'}).then(value=>{window.confirmationResult=value;});
  });
  await fixture.locator('[data-confirm-no]').waitFor(); await fixture.keyboard.press('Escape');
  assert.deepEqual(await fixture.evaluate(() => [window.confirmationResult,document.querySelector('#parent').open,document.querySelector('#parent input').value]), [false,true,'retained']);
  await fixture.close();

  // Browser choice must survive excluded Armenian documents without falsely labelling their language.
  await page.goto(`${origin}/login.html`); await ready(); await switchTo('en');
  for (const path of ['help.html','terms.html','privacy.html']) {
    await page.goto(`${origin}/${path}`);
    await page.waitForFunction(() => document.documentElement.lang === 'hy');
    assert.equal(await page.locator('[data-language-switcher]').count(), 0);
    assert.equal(await page.evaluate(() => { window.dispatchEvent(new StorageEvent('storage',{key:'polylink.language',newValue:'en'})); return document.documentElement.lang; }), 'hy', 'Excluded documents ignore language updates from other tabs');
  }
  await page.goto(`${origin}/login.html`); await ready();
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');

  const blocked = await browser.newContext({viewport:{width:390,height:844}});
  await isolateDecorativeAssets(blocked);
  await blocked.addInitScript(() => { Object.defineProperty(window,'localStorage',{get(){throw new Error('Storage denied');}}); });
  const noStorage = await blocked.newPage();
  await noStorage.goto(`${origin}/login.html`); await ready(noStorage); await switchTo('en',noStorage);
  await noStorage.locator('#email').fill('retained@polytechnic.am'); await switchTo('hy',noStorage);
  assert.equal(await noStorage.locator('#email').inputValue(),'retained@polytechnic.am');
  assert.equal(await noStorage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await blocked.close();
  assert.deepEqual(errors, []);
  console.log('Localization browser acceptance passed: 17 pages, draft retention, complete bindings, cross-tab synchronization, legacy mock conversion, registration inheritance, stale preference race, failed save, nested confirmation, excluded pages, and blocked storage.');
} finally { await context.close(); await browser.close(); }
