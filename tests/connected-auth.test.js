const {test}=require('node:test');const assert=require('node:assert/strict');const vm=require('node:vm');const fs=require('node:fs');const path=require('node:path');
function setup(replies, config={url:'https://test.invalid',key:'publishable'},tab=new Map(),storage=new Map(),search=''){
 const nodes={},events={},intervals=[];let todayNavigation;const focused=[];const create=()=>({dataset:{},value:'',hidden:false,disabled:false,textContent:'',children:[],classList:{toggle(){}},append(x){this.children.push(x)},after(...nodes){this.following=nodes},replaceChildren(...children){this.children=children},setAttribute(){},querySelectorAll(){return []}});
 const scripts=[];
 const document={hidden:false,body:{append(script){scripts.push(script)}},getElementById(id){return nodes[id]||(nodes[id]=create())},createElement(tag){const element=create();if(tag==='script')element.remove=()=>{};return element;}};const calls=[];
 const context={sessionStorage:{getItem:k=>tab.get(k)||null,setItem:(k,v)=>tab.set(k,v),removeItem:k=>tab.delete(k)},localStorage:{getItem(k){return storage.get(k)||null},setItem(k,v){storage.set(k,v)},removeItem(k){storage.delete(k)}},document,window:{location:{search},mountStudentRecords(){return {ready:Promise.resolve(),dispose(){}};},mountToday(host,api,roles,current,navigate){todayNavigation=navigate;return {refresh(){},dispose(){}};},mountSchoolDesk(){return {ready:Promise.resolve(),focusSection(title){focused.push(title)},dispose(){}};},addEventListener(name,handler){events[name]=handler;},rosterState:require('../connected/roster-state'),attendanceState:require('../connected/attendance-state'),createAttendanceDrafts:require('../connected/drafts.js').createAttendanceDrafts,RUHUKA_CONFIG:config},Intl,Date,AbortSignal,setInterval(fn,ms){intervals.push({fn,ms})},fetch:async(url,options)=>{calls.push({url,options});const r=await replies.shift();if(!r)throw Error('Unexpected request');return {ok:r.ok!==false,status:r.status||200,json:async()=>r.data}}};
 vm.createContext(context);vm.runInContext(fs.readFileSync(path.join(__dirname,'../connected/attendance.js'),'utf8'),context);document.getElementById('email').value='staff@example.test';document.getElementById('password').value='test-password';return {nodes,calls,events,intervals,scripts,window:context.window,navigate:task=>todayNavigation(task),focused};
}
test('failed login keeps real workspace closed and clears password',async()=>{
 const {nodes,calls}=setup([{ok:false,status:400,data:{msg:'Invalid login credentials'}}]);const button={};await nodes['login-form'].onsubmit({preventDefault(){},submitter:button});assert.equal(nodes.workspace.hidden,true);assert.equal(nodes.password.value,'');assert.match(nodes.notice.textContent,/Invalid login/);assert.equal(calls.length,1);assert.equal(button.disabled,false);
});
test('account with a deferred parent role is rejected before school data loads',async()=>{
 const {nodes,calls}=setup([{data:{access_token:'session',user:{id:'u'}}},{data:[{is_active:true,display_name:'Test'}]},{data:[{role:'parent'}]}]);await nodes['login-form'].onsubmit({preventDefault(){},submitter:{}});assert.equal(nodes.workspace.hidden,true);assert.match(nodes.notice.textContent,/no active school staff access/);assert.equal(calls.length,3);
});
test('officer login uses database roles and loads shared overview',async()=>{
 const {nodes,calls}=setup([{data:{access_token:'session',user:{id:'u'}}},{data:[{is_active:true,display_name:'Test Officer'}]},{data:[{role:'discipline_officer'}]},{data:[]},{data:[{class_name:'S1',session_id:null}]}]);await nodes['login-form'].onsubmit({preventDefault(){},submitter:{}});assert.equal(nodes.workspace.hidden,false);assert.equal(nodes['submit-panel'].hidden,true);assert.match(nodes.identity.textContent,/Test Officer/);assert.match(nodes.overview.children[0].children[0].textContent,/Not submitted/);assert.ok(calls.at(-1).url.endsWith('/rpc/main_attendance_overview_v2'));
});
test('expired access token renews once and retries overview using new token',async()=>{
 const {nodes,calls}=setup([{data:{access_token:'old',refresh_token:'refresh-secret',user:{id:'u'}}},{data:[{is_active:true}]},{data:[{role:'discipline_officer'}]},{data:[]},{ok:false,status:401,data:{message:'expired'}},{data:{access_token:'new',refresh_token:'next'}},{data:[]}]);await nodes['login-form'].onsubmit({preventDefault(){},submitter:{}});assert.equal(nodes.workspace.hidden,false);const renewal=calls.find(c=>c.url.endsWith('grant_type=refresh_token'));assert.ok(renewal);assert.equal(JSON.parse(renewal.options.body).refresh_token,'refresh-secret');assert.equal(calls.at(-1).options.headers.Authorization,'Bearer new');
});
test('rejected renewal returns to sign-in and preserves a visible draft reminder',async()=>{
 const {nodes}=setup([{data:{access_token:'old',refresh_token:'refresh-secret',user:{id:'u'}}},{data:[{is_active:true}]},{data:[{role:'discipline_officer'}]},{data:[]},{ok:false,status:401,data:{message:'expired'}},{ok:false,status:400,data:{message:'refresh rejected'}}]);await nodes['login-form'].onsubmit({preventDefault(){},submitter:{}});assert.equal(nodes.workspace.hidden,true);assert.match(nodes.notice.textContent,/session expired.*saved draft/s);
});
test('student login opens own read-only records without staff attendance or explanation requests',async()=>{
 const {nodes,calls}=setup([{data:{access_token:'session',user:{id:'u'}}},{data:[{is_active:true}]},{data:[{role:'student'}]},{data:[]},{data:[]}]);await nodes['login-form'].onsubmit({preventDefault(){},submitter:{}});assert.equal(nodes.workspace.hidden,false);assert.equal(nodes['overview-panel'].hidden,true);assert.equal(nodes['student-records'].hidden,false);assert.equal(nodes['open-attendance'].hidden,true);assert.equal(calls.some(c=>c.url.includes('workflow_items')),false);assert.equal(calls.some(c=>c.url.includes('main_attendance_overview')),false);
});
function teacherReplies(extra){return [{data:{access_token:'session',user:{id:'u'}}},{data:[{is_active:true}]},{data:[{role:'teacher'}]},{data:[{class_name:'S1'}]},{data:[]},...extra];}
test('submission requires totals review, then confirms and saves',async()=>{
 const {nodes,calls}=setup(teacherReplies([{data:[{student_id:'s1',full_name:'One'},{student_id:'s2',full_name:'Two'}]},{data:[]},{data:[{student_id:'s1',full_name:'One'},{student_id:'s2',full_name:'Two'}]},{data:'saved-id'},{data:[]}]));await nodes['login-form'].onsubmit({preventDefault(){},submitter:{}});nodes.class.value='S1';await nodes.load.onclick();nodes.students.querySelectorAll=()=>[{dataset:{student:'s1'},value:'present'},{dataset:{student:'s2'},value:'absent'}];await nodes.register.onsubmit({preventDefault(){}});assert.match(nodes['review-totals'].textContent,/2 students: 1 present, 1 absent/);assert.equal(calls.some(c=>c.url.endsWith('/rpc/submit_main_attendance')),false);await nodes.register.onsubmit({preventDefault(){}});assert.match(nodes.notice.textContent,/submitted to the school/);assert.equal(calls.filter(c=>c.url.endsWith('/rpc/submit_main_attendance')).length,1);
});
test('reconnect detects existing register without uploading or clearing draft',async()=>{
 const {nodes,calls,events}=setup(teacherReplies([{data:[{student_id:'s1',full_name:'One'}]},{data:[]},{data:[{id:'other-register'}]}]));await nodes['login-form'].onsubmit({preventDefault(){},submitter:{}});nodes.class.value='S1';await nodes.load.onclick();await events.online();assert.match(nodes['draft-status'].textContent,/draft is preserved/);assert.equal(nodes.submit.hidden,true);assert.equal(calls.some(c=>c.url.endsWith('/rpc/submit_main_attendance')),false);
});
test('overview displays verified submitter name and corrected record count',async()=>{
 const {nodes}=setup([{data:{access_token:'session',user:{id:'u'}}},{data:[{is_active:true}]},{data:[{role:'discipline_officer'}]},{data:[]},{data:[{class_name:'S1',session_id:'s',submitter_name:'Teacher Test',submitted_at:'2026-11-04T08:00:00Z',recorded:2,absent:1,corrected_records:1}]}]);await nodes['login-form'].onsubmit({preventDefault(){},submitter:{}});assert.match(nodes.overview.children[0].children[1].children[0].textContent,/By Teacher Test · 1 corrected records/);
});
test('officer history renders old/new status, reason and authenticated actor',async()=>{
 const {nodes}=setup([{data:{access_token:'session',user:{id:'u'}}},{data:[{is_active:true}]},{data:[{role:'discipline_officer'}]},{data:[]},{data:[{class_name:'S1',session_id:'s',recorded:1,absent:0}]},{data:[{id:'record',student_id:'student',status:'present',note:'Returned'}]},{data:[{actor_user_id:'officer-id',created_at:'2026-11-04T09:00:00Z',details:{before:{status:'absent'},after:{status:'present',note:'Returned'}}}]}]);await nodes['login-form'].onsubmit({preventDefault(){},submitter:{}});await nodes.overview.children[0].children[2].onclick();const card=nodes.details.children[1];await card.children[2].onclick();assert.match(card.children[3].children[0].children[0].textContent,/absent → present · Returned · By account officer-id/);
});
test('follow-up workflow uses separate endpoint and never checks or overwrites main register',async()=>{
 const {nodes,calls}=setup(teacherReplies([{data:[{student_id:'s1',full_name:'One'}]},{data:[{student_id:'s1',full_name:'One'}]},{data:'follow-id'},{data:[]}]));await nodes['login-form'].onsubmit({preventDefault(){},submitter:{}});nodes.class.value='S1';nodes['attendance-kind'].value='followup';nodes.lesson.value='Afternoon lesson';await nodes.load.onclick();nodes.students.querySelectorAll=()=>[{dataset:{student:'s1'},value:'absent'}];await nodes.register.onsubmit({preventDefault(){}});await nodes.register.onsubmit({preventDefault(){}});const call=calls.find(c=>c.url.endsWith('/rpc/submit_followup_attendance'));assert.ok(call);assert.equal(JSON.parse(call.options.body).lesson,'Afternoon lesson');assert.equal(calls.some(c=>c.url.endsWith('/rpc/submit_main_attendance')),false);assert.equal(calls.some(c=>c.url.includes('/attendance_sessions?')),false);
});
test('official summary renders late and excused separately and missing rate honestly',async()=>{
 const {nodes}=setup([{data:{access_token:'session',user:{id:'u'}}},{data:[{is_active:true}]},{data:[{role:'discipline_officer'}]},{data:[]},{data:[]},{data:[{main_sessions:0,present_marks:0,late_marks:0,excused_marks:0,absent_marks:0,attendance_rate:null}]}]);await nodes['login-form'].onsubmit({preventDefault(){},submitter:{}});await nodes['load-summary'].onclick();assert.match(nodes['summary-result'].children[0].children[0].textContent,/0 late · 0 excused · 0 absent · Attendance Not recorded/);
});

test('Today attendance action opens exactly the teacher class and main register',async()=>{
 const s=setup(teacherReplies([{data:[{class_name:'S1'}]},{data:[{student_id:'s1',full_name:'One'}]}]));await s.nodes['login-form'].onsubmit({preventDefault(){},submitter:{}});await s.navigate({action:'attendance',class_name:'S1'});assert.equal(s.nodes.class.value,'S1');assert.equal(s.nodes['attendance-kind'].value,'main');assert.ok(s.calls.at(-1).url.includes('class_name=eq.S1'));assert.equal(s.nodes.students.children.length,1);
});
test('stale postponed Today action cannot open an explanation route or call its API',async()=>{
 const s=setup([{data:{access_token:'session',user:{id:'u'}}},{data:[{is_active:true}]},{data:[{role:'discipline_officer'}]},{data:[]},{data:[]}]);await s.nodes['login-form'].onsubmit({preventDefault(){},submitter:{}});const before=s.calls.length;await s.navigate({action:'explanations'});assert.equal(s.calls.length,before);assert.equal(s.calls.some(c=>c.url.includes('absence_explanation')),false);
});
test('Today roster and priority actions await School desk and focus the matching section',async()=>{
 const s=setup([{data:{access_token:'session',user:{id:'u'}}},{data:[{is_active:true}]},{data:[{role:'headmaster'}]},{data:[]},{data:[]}]);await s.nodes['login-form'].onsubmit({preventDefault(){},submitter:{}});await s.navigate({action:'roster'});await s.navigate({action:'notices'});assert.deepEqual(s.focused,['Requested student corrections','Your notifications (latest 100)']);assert.equal(s.nodes['school-desk'].hidden,false);
});

test('staff and admin navigation uses the database role and changes real workspace panels',async()=>{for(const [role,title]of [['teacher','Staff Portal'],['discipline_staff','Staff Portal'],['discipline_officer','Admin Portal'],['headmaster','Admin Portal'],['dean','Admin Portal']]){const s=setup([{data:{access_token:'session',user:{id:'u'}}},{data:[{is_active:true}]},{data:[{role}]},{data:[]},{data:[]},{data:[]},{data:[]}]);await s.nodes['login-form'].onsubmit({preventDefault(){},submitter:{}});assert.equal(s.nodes['portal-title'].textContent,title);assert.equal(s.nodes['today-desk'].hidden,false);await s.nodes['open-attendance'].onclick();assert.equal(s.nodes['attendance-view'].hidden,false);assert.equal(s.nodes['today-desk'].hidden,true);}});

test('server-revoked or disabled access clears private panels while retaining device drafts',async()=>{const s=setup([{data:{access_token:'session',user:{id:'u'}}},{data:[{is_active:true}]},{data:[{role:'teacher'}]},{data:[]},{data:[]},{data:null}]);await s.nodes['login-form'].onsubmit({preventDefault(){},submitter:{}});await s.intervals.find(x=>x.ms===30000).fn();assert.equal(s.nodes.workspace.hidden,true);assert.match(s.nodes.notice.textContent,/access changed or your session ended/);assert.equal(s.calls.at(-1).url.endsWith('/rpc/school_access_state'),true);});
test('role changes require sign-in again rather than retaining stale controls',async()=>{const s=setup([{data:{access_token:'session',user:{id:'u'}}},{data:[{is_active:true}]},{data:[{role:'discipline_officer'}]},{data:[]},{data:[]},{data:{roles:['teacher']}}]);await s.nodes['login-form'].onsubmit({preventDefault(){},submitter:{}});await s.intervals.find(x=>x.ms===30000).fn();assert.equal(s.nodes.workspace.hidden,true);assert.equal(s.nodes['open-attendance'].hidden,true);});

test('attendance refresh discovers a newly available class without signing in again',async()=>{const s=setup([{data:{access_token:'session',user:{id:'u'}}},{data:[{is_active:true}]},{data:[{role:'teacher'}]},{data:[]},{data:[]},{data:[{class_name:'New class'}]},{data:[]}]);await s.nodes['login-form'].onsubmit({preventDefault(){},submitter:{}});assert.equal(s.nodes.load.disabled,true);await s.nodes['open-attendance'].onclick();assert.equal(s.nodes.class.value,'New class');assert.equal(s.nodes.load.disabled,false);assert.equal(s.nodes['summary-class'].value,'New class');});
test('refreshing class choices preserves an in-progress register for the same class',async()=>{const s=setup(teacherReplies([{data:[{student_id:'s1',full_name:'One'}]},{data:[{class_name:'S2'},{class_name:'S1'}]},{data:[]}]));await s.nodes['login-form'].onsubmit({preventDefault(){},submitter:{}});s.nodes.class.value='S1';await s.nodes.load.onclick();const row=s.nodes.students.children[0],mark=row.children[0];mark.value='absent';s.nodes.students.querySelectorAll=()=>[mark];mark.onchange();await s.nodes['open-attendance'].onclick();assert.equal(s.nodes.class.value,'S1');assert.equal(s.nodes.students.children[0],row);assert.equal(mark.value,'absent');assert.equal(s.nodes.submit.hidden,false);});

test('changed roster at confirmation keeps existing marks, adds an unmarked student and requires a fresh review',async()=>{
 const latest=[{student_id:'s1',full_name:'One'},{student_id:'s2',full_name:'New student'}];const s=setup(teacherReplies([{data:[latest[0]]},{data:[]},{data:latest},{data:latest}]));await s.nodes['login-form'].onsubmit({preventDefault(){},submitter:{}});s.nodes.class.value='S1';await s.nodes.load.onclick();s.nodes.students.querySelectorAll=()=>[{dataset:{student:'s1'},value:'late'}];await s.nodes.register.onsubmit({preventDefault(){}});await s.nodes.register.onsubmit({preventDefault(){}});assert.match(s.nodes.notice.textContent,/roster changed: 1 added/);assert.equal(s.calls.some(c=>c.url.endsWith('/rpc/submit_main_attendance')),false);assert.equal(s.nodes.students.children[0].children[0].value,'late');assert.equal(s.nodes.students.children[1].children[0].value,'');assert.equal(s.nodes.submit.textContent,'Review attendance');
});

test('sign-out removes temporary print copies even when server logout fails',async()=>{const s=setup([{data:{access_token:'session',user:{id:'u'}}},{data:[{is_active:true}]},{data:[{role:'discipline_officer'}]},{data:[]},{data:[]},{ok:false,status:503,data:{}}]);await s.nodes['login-form'].onsubmit({preventDefault(){},submitter:{}});let removed=0;s.nodes['ruhuka-report-print'].remove=()=>removed++;await s.nodes.signout.onclick();assert.equal(removed,1);assert.equal(s.nodes.workspace.hidden,true);assert.match(s.nodes.notice.textContent,/revocation could not be confirmed/);});


test('a delayed register response cannot put yesterday’s records under today’s date', async()=>{
 let finish;
 const pending=new Promise(resolve=>{finish=resolve;});
 const {nodes}=setup([
  {data:{access_token:'session',user:{id:'u'}}},
  {data:[{is_active:true}]},
  {data:[{role:'discipline_officer'}]},
  {data:[]},
  {data:[{class_name:'S1',session_id:'old-register'}]},
  pending,
  {data:[]}
 ]);
 await nodes['login-form'].onsubmit({preventDefault(){},submitter:{}});
 const oldButton=nodes.overview.children[0].children[2];
 const opening=oldButton.onclick();
 nodes.day.value='2026-10-01';
 nodes.day.onchange();
 finish({data:[{id:'old-record',student_id:'old-student',status:'absent'}]});
 await opening;
 assert.equal(nodes.details.children.length,0);
 await oldButton.onclick();
 assert.equal(nodes.details.children.length,0);
});

test('a successful attendance save stays confirmed when overview refresh fails', async()=>{
 const roster=[{student_id:'s1',full_name:'One'}];
 const {nodes,calls}=setup(teacherReplies([
  {data:roster},{data:[]},{data:roster},{data:'saved-id'},
  {ok:false,status:503,data:{message:'Overview unavailable'}}
 ]));
 await nodes['login-form'].onsubmit({preventDefault(){},submitter:{}});
 await nodes.load.onclick();
 nodes.students.querySelectorAll=()=>[{dataset:{student:'s1'},value:'present'}];
 await nodes.register.onsubmit({preventDefault(){}});
 await nodes.register.onsubmit({preventDefault(){}});
 assert.match(nodes.notice.textContent,/Attendance was submitted/);
 assert.equal(nodes['draft-status'].textContent,'Submitted to the school.');
 assert.equal(nodes.submit.hidden,true);
 assert.equal(calls.filter(c=>c.url.endsWith('/rpc/submit_main_attendance')).length,1);
});

test('the losing submission shows a duplicate warning and keeps the existing draft', async()=>{
 const roster=[{student_id:'s1',full_name:'One'}];
 const {nodes,calls}=setup(teacherReplies([
  {data:roster},{data:[]},{data:roster},
  {ok:false,status:409,data:{code:'23505',message:'Duplicate'}}
 ]));
 await nodes['login-form'].onsubmit({preventDefault(){},submitter:{}});
 await nodes.load.onclick();
 const mark=nodes.students.children[0].children[0];
 mark.value='absent';
 nodes.students.querySelectorAll=()=>[mark];
 mark.onchange();
 await nodes.register.onsubmit({preventDefault(){}});
 await nodes.register.onsubmit({preventDefault(){}});
 assert.match(nodes.notice.textContent,/already been submitted/);
 assert.match(nodes['draft-status'].textContent,/draft is preserved/);
 assert.equal(mark.value,'absent');
 assert.equal(nodes.submit.hidden,true);
 assert.equal(calls.filter(c=>c.url.endsWith('/rpc/submit_main_attendance')).length,1);
});


test('a slow on-demand tool does not mount after navigation and can retry a failed load',async()=>{
 const s=setup(teacherReplies([]));
 await s.nodes['login-form'].onsubmit({preventDefault(){},submitter:{}});
 assert.equal(s.scripts.length,0);
 const opening=s.nodes['open-reports'].onclick();
 assert.equal(s.scripts[0].src,'reports.js');
 s.nodes['open-today'].onclick();
 let mounts=0;
 s.window.mountReports=()=>{mounts++;return {ready:Promise.resolve(),dispose(){}};};
 s.scripts[0].onload();
 await opening;
 assert.equal(mounts,0);
 await s.nodes['open-reports'].onclick();
 assert.equal(mounts,1);
 const academics=s.nodes['open-academics'].onclick();
 s.scripts[1].onerror();
 await academics;
 assert.match(s.nodes.notice.textContent,/Check your connection and try again/);
 const retry=s.nodes['open-academics'].onclick();
 assert.equal(s.scripts[2].src,'academics.js');
 s.window.mountAcademics=()=>({ready:Promise.resolve(),dispose(){}});
 s.scripts[2].onload();
 await retry;
 assert.equal(s.nodes.academics.hidden,false);
});

test('an unconfigured preview hides sign-in and starts no school requests',()=>{
 const {nodes,calls,intervals}=setup([],null);
 assert.equal(nodes['login-form'].hidden,true);
 assert.match(nodes.notice.textContent,/School sign-in is unavailable/);
 assert.equal(calls.length,0);
 assert.equal(intervals.length,0);
});

test('refresh restores the same attendance register and its saved marks without a password',async()=>{
 const storage=new Map(),tab=new Map();
 const fixture=[{student_id:'s1',full_name:'One'}];
 const first=setup([
  {data:{access_token:'first',refresh_token:'renew-on-reload',user:{id:'u'}}},
  {data:[{is_active:true}]},{data:[{role:'teacher'}]},{data:[{class_name:'S1'}]},{data:[]},
  {data:[{class_name:'S1'}]},{data:[]},{data:fixture},{data:[]}
 ],undefined,tab,storage);
 await first.nodes['login-form'].onsubmit({preventDefault(){},submitter:{}});
 await first.nodes['open-attendance'].onclick();
 first.nodes.day.value='2026-11-19';
 await first.nodes.load.onclick();
 const mark=first.nodes.students.children[0].children[0];
 mark.value='absent';
 first.nodes.students.querySelectorAll=()=>[mark];
 mark.onchange();
 first.events.pagehide();
 assert.ok(!JSON.stringify([...tab]).includes('test-password'));

 const reloaded=setup([
  {data:{access_token:'restored',refresh_token:'rotated',user:{id:'u'}}},
  {data:[{is_active:true}]},{data:[{role:'teacher'}]},{data:{roles:['teacher']}},
  {data:[{class_name:'S1'}]},{data:fixture},{data:[]},{data:[]},{status:204}
 ],undefined,tab,storage);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(reloaded.nodes.workspace.hidden,false);
 assert.equal(reloaded.nodes['attendance-view'].hidden,false);
 assert.equal(reloaded.nodes.day.value,'2026-11-19');
 assert.equal(reloaded.nodes.students.children[0].children[0].value,'absent');
 assert.match(reloaded.nodes['draft-status'].textContent,/Draft restored/);
 assert.equal(JSON.parse(reloaded.calls[0].options.body).refresh_token,'renew-on-reload');
 assert.match([...tab.values()][0],/rotated/);
 await reloaded.nodes.signout.onclick();
 assert.equal(tab.size,0);
 assert.equal(reloaded.nodes.workspace.hidden,true);
});

test('an unavailable connection during refresh keeps the session for retry',async()=>{
 const tab=new Map([['ruhuka-school-session-v1:https://test.invalid',JSON.stringify({userId:'u',refreshToken:'existing'})]]);
 const portal=setup([{ok:false,status:503,data:{}}],undefined,tab);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(tab.size,1);
 assert.match(portal.nodes.notice.textContent,/Reconnect and reload/);
});

test('revoked school access prevents restoring private workspace',async()=>{
 const tab=new Map([['ruhuka-school-session-v1:https://test.invalid',JSON.stringify({userId:'u',refreshToken:'existing'})]]);
 const portal=setup([
  {data:{access_token:'restored',refresh_token:'rotated',user:{id:'u'}}},
  {data:[{is_active:true}]},{data:[{role:'teacher'}]},{data:null}
 ],undefined,tab);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(tab.size,0);
 assert.equal(portal.nodes.workspace.hidden,true);
 assert.match(portal.nodes.notice.textContent,/Sign in again/);
});

test('login stays hidden until the saved session is checked, even with a slow response',async()=>{
 const html=fs.readFileSync('connected/index.html','utf8');
 assert.match(html,/<section id="login" hidden>/);
 assert.match(html,/<section id="workspace" hidden>/);
 const tab=new Map([['ruhuka-school-session-v1:https://test.invalid',JSON.stringify({userId:'u',refreshToken:'existing',view:'attendance-view'})]]);
 let resume;
 const portal=setup([new Promise(resolve=>{resume=resolve}),{data:[{is_active:true}]},{data:[{role:'headmaster'}]},{data:{roles:['headmaster']}},{data:[]},{data:[]}],undefined,tab);
 assert.equal(portal.nodes.login.hidden,true);
 assert.equal(portal.nodes.workspace.hidden,true);
 assert.doesNotMatch(portal.nodes['portal-label'].textContent,/sign in/i);
 resume({data:{access_token:'session',refresh_token:'new',user:{id:'u'}}});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(portal.nodes.login.hidden,true);
 assert.equal(portal.nodes.workspace.hidden,false);
 assert.equal(portal.nodes['attendance-view'].hidden,false);
 assert.equal(portal.nodes['today-desk'].hidden,true);
});
test('expired session displays sign-in again and clears stale credentials',async()=>{
 const tab=new Map([['ruhuka-school-session-v1:https://test.invalid',JSON.stringify({userId:'u',refreshToken:'expired'})]]);
 const portal=setup([{ok:false,status:400}],undefined,tab);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(portal.nodes.login.hidden,false);
 assert.equal(portal.nodes.workspace.hidden,true);
 assert.equal(tab.size,0);
});
test('student return link selects ID login and clearly distinguishes practice from live',async()=>{
 const portal=setup([{ok:false,status:401,data:{message:'Check your details.'}}],{url:'https://test.invalid',key:'public',testWorkspace:true},new Map(),new Map(),'?student=1');
 assert.equal(portal.nodes['sign-in-kind'].value,'student');
 assert.equal(portal.nodes.email.type,'text');
 assert.match(portal.nodes['login-context'].textContent,/Practice site/);
 portal.nodes.email.value='00123';
 await portal.nodes['login-form'].onsubmit({preventDefault(){},submitter:{}});
 assert.match(portal.calls[0].url,/student-access$/);
 assert.equal(JSON.parse(portal.calls[0].options.body).student_id,'00123');
 assert.match(setup([]).nodes['login-context'].textContent,/Live school site/);
 assert.match(fs.readFileSync('connected/account.html','utf8'),/href="index.html\?student=1">Student sign in/);
});
