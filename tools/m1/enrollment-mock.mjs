import { chromium } from 'playwright';
import { isolateDecorativeAssets } from './browser-assets.mjs';
import { checkAccountEmailCopy } from './enrollment-fixture.mjs';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,executablePath:process.env.M1_CHROMIUM||undefined});
try{
  for(const role of ['graduate','lecturer']){
    const context=await browser.newContext();await isolateDecorativeAssets(context);
    await context.route('**/js/config.js',async route=>{const response=await route.fetch();await route.fulfill({response,body:(await response.text()).replace(/dataMode:\s*['"](?:mock|http)['"]/,'dataMode: "mock"').replace(/mockDatabase:\s*['"][^'"]+['"]/,`mockDatabase: "enrollment-${role}-${Date.now()}"`),contentType:'application/javascript'});});
    const page=await context.newPage();
    if (role === 'graduate') await checkAccountEmailCopy(page, process.env.M1_FRONTEND);
    else await page.goto(process.env.M1_FRONTEND+'/login.html');
    const result=await page.evaluate(async role=>{
      const {auth,search,settings,profiles}=await import('/js/services/index.js');
      const {transaction}=await import('/js/data/mock/store.js');
      const seedDiscussions=(state,owner,prefix)=>{
        const peer=state.users.find(user=>user.id!==owner && user.status==='active').id;
        const owned=prefix+'-owned', surviving=prefix+'-surviving';
        const parents=[{id:owned,userId:owner},{id:surviving,userId:peer}];
        state.posts.push(...parents);
        state.topics.push(...parents);
        const contributions=[
          {id:prefix+'-peer-in-owned',parent:owned,userId:peer},
          {id:prefix+'-own-in-surviving',parent:surviving,userId:owner},
          {id:prefix+'-kept',parent:surviving,userId:peer},
        ];
        for (const {id,parent,userId} of contributions) {
          state.comments.push({id,postId:parent,userId});
          state.replies.push({id,topicId:parent,userId,likes:[owner]});
          state.forumRequests.push({op:'reply',id,user:userId});
          state.activity.push({kind:'POST_COMMENT',postId:parent,commentId:id});
        }
      };
      const remainingDiscussions=prefix=>transaction(state=>[
        state.posts.filter(item=>item.id.startsWith(prefix)).map(item=>item.id),
        state.topics.filter(item=>item.id.startsWith(prefix)).map(item=>item.id),
        state.comments.filter(item=>item.id.startsWith(prefix)).map(item=>item.id),
        state.replies.filter(item=>item.id.startsWith(prefix)).map(item=>[item.id,item.likes]),
        state.forumRequests.filter(item=>item.id.startsWith(prefix)).map(item=>item.id),
        state.activity.filter(item=>item.commentId?.startsWith(prefix)).map(item=>item.commentId),
      ]);
      const email=role==='graduate'?'new.graduate@mail.example.test':'new.lecturer@polytechnic.am',password='Demo enrollment!4',firstName='Demo',lastName=role==='graduate'?'Graduate':'Lecturer';
      const registered=await auth.register({email,password,firstName,lastName,role});
      const before=await auth.me();let denied;try{await search.people();}catch(error){denied=error.code;}
      const state=await auth.enrollment();const options=await auth.enrollmentOptions();
      const data={revision:state.revision,role,firstName:'Wrong',lastName,instituteId:options.institutes[0].id,...(role==='graduate'?{diplomaNumber:'DEMO-2025',specializationId:options.specializations[0].id,startYear:2021,endYear:2025}:{departmentId:options.departments[0].id,professionId:options.professions[0].id})};
      const wrong=await auth.saveEnrollment(data);let mismatch;try{await auth.submitEnrollment({revision:wrong.revision});}catch(error){mismatch=error.code;}
      const saved=await auth.saveEnrollment({...data,revision:wrong.revision,firstName});const challenge=await auth.submitEnrollment({revision:saved.revision});
      await auth.verifyEmail({challengeId:challenge.challengeId,code:'123456'});const admittedWithoutSession=await auth.me();
      const login=await auth.login({email,password});const exported=await settings.get();
      const education=await profiles.education.list();if(education.length!==1||education[0].institution!=='Հայաստանի ազգային պոլիտեխնիկական համալսարան'||education[0].institute!==options.institutes[0].name)throw new Error('Enrollment education was not persisted');
      const privateFields=Object.keys(login.user).filter(key=>['enrollment','registryClaim','diplomaNumber'].includes(key));
      const newEmail = `changed.${role}@other.example.test`;
      const change = await settings.changeEmail({ email: newEmail, password });
      const completed = await settings.verifyEmailChange({ requestId: change.requestId, code: '123456' });
      if (completed.email !== newEmail) throw new Error('Mock email change did not use the external address');
      await auth.logout();
      await auth.login({ email: newEmail, password });
      await transaction(state=>seedDiscussions(state,login.user.id,'current'),{write:true});
      await settings.deleteAccount({password});
      const current=await remainingDiscussions('current');
      await transaction(state=>{
        const id='legacy-deleted';
        state.users.push({id,status:'deleted'});
        delete state.accountContentCleanupApplied;
        seedDiscussions(state,id,'legacy');
      },{write:true});
      await auth.me();
      const legacy=await remainingDiscussions('legacy');
      return {registered:registered.status,before,denied,mismatch,admittedWithoutSession,role:login.user.role,onboarded:login.user.onboardingComplete,privateFields,settings:!!exported,current,legacy};
    },role);
    const surviving=prefix=>[
      [prefix+'-surviving'],[prefix+'-surviving'],[prefix+'-kept'],
      [[prefix+'-kept',[]]],[prefix+'-kept'],[prefix+'-kept'],
    ];
    assert.deepEqual(result,{registered:'enrollment',before:null,denied:'UNAUTHORIZED',mismatch:'REGISTRY_MISMATCH',admittedWithoutSession:null,role,onboarded:true,privateFields:[],settings:true,current:surviving('current'),legacy:surviving('legacy')});
    await context.close();
  }
  console.log('Enrollment mock browser acceptance passed: both registries, restricted access, editable mismatches, email admission, private fields and deletion.');
}finally{await browser.close();}
