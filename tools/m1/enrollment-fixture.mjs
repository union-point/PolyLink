import assert from 'node:assert/strict';

export async function checkAccountEmailCopy(page, origin) {
  for (const file of ['login', 'forgot', 'register']) {
    await page.goto(`${origin}/${file}.html`);
    await page.waitForFunction(() => typeof document.querySelector('form').onsubmit === 'function');
    assert.equal(await page.locator('#email').getAttribute('placeholder'), 'name@example.com');
    for (const [language, label] of [['en', 'Email'], ['hy', 'Էլ. փոստ']]) {
      await page.evaluate(async language => {
        const { setLanguage } = await import('/js/i18n/runtime.js');
        setLanguage(language, { persist: false });
      }, language);
      assert.equal(await page.locator('label[for=email]').textContent(), label);
      if (file === 'forgot') {
        const instructions = language === 'en' ? 'Enter the email address on your account.' : 'Մուտքագրեք Ձեր հաշվի էլ. փոստի հասցեն։';
        assert((await page.locator('.info-text').textContent()).startsWith(instructions));
      }
    }
  }
}

// Explicit synthetic registry enrollment for disposable browser acceptance databases.
export async function registerForVerification(page,data) {
  return page.evaluate(async data=>{
    const {auth}=await import('/js/services/index.js');
    await auth.register(data);
    const state=await auth.enrollment(),options=await auth.enrollmentOptions(),graduate=data.role==='graduate';
    const profile={revision:state.revision,role:data.role,firstName:data.firstName,lastName:data.lastName,instituteId:options.institutes[0].id,
      ...(graduate?{diplomaNumber:data.email,specializationId:options.specializations[0].id,startYear:2021,endYear:2025}:{departmentId:options.departments[0].id,professionId:options.professions[0].id})};
    const saved=await auth.saveEnrollment(profile);
    return auth.submitEnrollment({revision:saved.revision});
  },data);
}
