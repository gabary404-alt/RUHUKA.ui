// No third-party dependencies. Admin credentials stay inside the Edge Function.
Deno.serve(async(req)=>{
 const origin=req.headers.get('Origin')||'';
 const handoverOrigin='https://ruhukaui-git-codex-ldk-handover-izere-osees-projects.vercel.app';
 const allowed=origin===handoverOrigin||origin==='https://ruhukaui.vercel.app'||/^https:\/\/ruhuka-[a-z0-9-]+-izere-osees-projects\.vercel\.app$/.test(origin);
 const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin',...(allowed?{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'POST, OPTIONS'}:{})};
 const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return reply(405,{message:'Use POST.'});
 const authorization=req.headers.get('Authorization');if(!authorization?.startsWith('Bearer '))return reply(401,{message:'Sign in again.'});
 if(Number(req.headers.get('content-length')||0)>8192)return reply(413,{message:'Request is too large.'});
 try{
 const url=Deno.env.get('SUPABASE_URL'),key=Deno.env.get('SUPABASE_ANON_KEY'),admin=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 const userHeaders={apikey:key,Authorization:authorization,'Content-Type':'application/json'};
 const adminHeaders={apikey:admin,Authorization:'Bearer '+admin,'Content-Type':'application/json'};
 const call=async(path,body,privileged=false)=>{const r=await fetch(url+path,{method:'POST',signal:AbortSignal.timeout(20000),headers:privileged?adminHeaders:userHeaders,body:JSON.stringify(body)});let data;try{data=await r.json()}catch{data=null}return{ok:r.ok,status:r.status,data}};
 // Validates the live auth session, not just the signature of a cached JWT.
 const identity=await fetch(url+'/auth/v1/user',{headers:userHeaders,signal:AbortSignal.timeout(10000)});if(!identity.ok)return reply(401,{message:'Sign in again.'});
 const directory=await call('/rest/v1/rpc/staff_directory',{});if(!directory.ok)return reply(403,{message:'Headmaster access required.'});
 const raw=await req.text();if(raw.length>8192)return reply(413,{message:'Request is too large.'});const input=JSON.parse(raw);

 const linkMode = input?.action === 'invite_link';
 const productionOrigin = 'https://ruhukaui.vercel.app';
 const previewOrigin = origin===handoverOrigin || /^https:\/\/ruhuka-[a-z0-9-]+-izere-osees-projects\.vercel\.app$/.test(origin);
 const matchingWorkspace =
   (origin === productionOrigin && url === 'https://jsqiqxflgokfdooogcst.supabase.co') ||
   (previewOrigin && url === 'https://utbgxbweuustxmacpcuj.supabase.co');
 if (!matchingWorkspace) return reply(403, { message: 'Open Staff access from the school portal or its isolated test preview.' });
 if(input?.action==='availability'&&Object.keys(input).length===1){
   return reply(200,{emailEnabled:Deno.env.get('RUHUKA_STAFF_INVITES_ENABLED')==='true'});
 }
 if(input?.action==='delete'){
   const id=input.target_user;
   if(Object.keys(input).length!==2||typeof id!=='string'||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)){
     return reply(400,{message:'Choose a staff account.'});
   }
   const target=Array.isArray(directory.data)&&directory.data.find(row=>row.id===id);
   if(target?.can_delete!==true)return reply(403,{message:'This account cannot be deleted.'});
   // The caller-scoped RPC verifies roles again, revokes sessions and records the audit event.
   const removed=await call('/rest/v1/rpc/staff_account_delete',{target_user:id});
   if(!removed.ok||removed.data?.deleted!==true)return reply(409,{message:'Refresh staff accounts and check access before retrying.'});
   // Retain the original user ID for historical references. Never hard-delete a school identity.
   let emailReleased=false;
   try{
     const response=await fetch(url+'/auth/v1/admin/users/'+id,{
       method:'DELETE',headers:adminHeaders,signal:AbortSignal.timeout(10000),
       body:JSON.stringify({should_soft_delete:true})
     });
     if(response.ok){
       // Supabase may return an anonymised address. Check the original address instead.
       if(target.email){
         const check=await call('/rest/v1/rpc/staff_email_lookup',{email_address:target.email});
         emailReleased=check.ok&&check.data===null;
       }
     }
   }catch{/* Access has already been revoked. Report the incomplete release separately. */}
   return reply(200,{deleted:true,emailReleased});
 }
 if(!input||!['invite','invite_link'].includes(input.action)||Object.keys(input).some(k=>!['action','email','display_name','roles'].includes(k)))return reply(400,{message:'Invalid staff invitation.'});
 if (!linkMode && Deno.env.get('RUHUKA_STAFF_INVITES_ENABLED') !== 'true') {
   return reply(503, { code: 'staff_email_unavailable', message: 'Automatic invitation emails are not enabled. Create a setup link manually.' });
 }
 const email=typeof input.email==='string'?input.email.trim().toLowerCase():'';const name=typeof input.display_name==='string'?input.display_name.trim():'';const roles=input.roles;
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254||name.length<1||name.length>160||!Array.isArray(roles)||roles.length<1||roles.length>4||new Set(roles).size!==roles.length||roles.some(r=>!['teacher','discipline_staff','discipline_officer','dean'].includes(r)))return reply(400,{message:'Provide a name, email and valid staff role.'});
 const lookup=await call('/rest/v1/rpc/staff_email_lookup',{email_address:email});if(!lookup.ok)return reply(403,{message:'Account access changed. Sign in again.'});
 // An existing staff invitation can be renewed only for the same active roles.
 const existingId=lookup.data;
 if(existingId){
   const account=Array.isArray(directory.data)?directory.data.find(row=>row.id===existingId):null;
   const sameRoles=Array.isArray(account?.roles)&&account.roles.length===roles.length&&roles.every(role=>account.roles.includes(role));
   if(!account?.is_active||account.can_delete!==true||!sameRoles||!/^[0-9a-f-]{36}$/i.test(existingId)){
     return reply(409,{message:'An account already uses this email. Review its current access in Staff access before sending another invitation.'});
   }
   const authUserResponse=await fetch(url+'/auth/v1/admin/users/'+existingId,{headers:adminHeaders,signal:AbortSignal.timeout(10000)});
   if(!authUserResponse.ok)return reply(502,{message:'Could not check the existing invitation. Refresh Staff access before trying again.'});
   const authResult=await authUserResponse.json();
   const authUser=authResult.user??authResult;
   if(authUser.id!==existingId||!authUser.invited_at||authUser.email_confirmed_at||authUser.confirmed_at){
     return reply(409,{message:'This account has already completed setup or is not a pending staff invitation. Use account recovery if the staff member cannot sign in.'});
   }
 }
 const callback = (previewOrigin&&!linkMode?handoverOrigin:origin) + '/connected/account.html';
 const path = linkMode ? '/auth/v1/admin/generate_link' : '/auth/v1/invite';
 const generated = await call(path + '?redirect_to=' + encodeURIComponent(callback),
   { ...(linkMode ? { type: 'invite' } : {}), email, data: { display_name: name } }, true);
 if (!generated.ok && !linkMode && generated.data?.error_code === 'email_address_not_authorized') {
   return reply(503,{code:'staff_email_unavailable',message:'The school email sender is not configured for this address.'});
 }
 if(!generated.ok&&!linkMode&&generated.status===429){
   return reply(429,{code:'staff_email_limit',message:'Too many emails. Wait or create a private link.'});
 }
 if(!generated.ok&&!linkMode&&generated.status>=500){
   return reply(503,{code:'staff_email_uncertain',message:'Email delivery could not be confirmed. Check the staff list before creating a private link.'});
 }
 if (!generated.ok) return reply(generated.status === 429 ? 429 : 400, {
   message: linkMode ? 'Could not create a setup link. Refresh the staff list before trying again.' : 'Invitation could not be sent. Check school email delivery settings and try again.'
 });
 const id = generated.data?.user?.id ?? generated.data?.id;
 const token = generated.data?.properties?.hashed_token ?? generated.data?.hashed_token;
 if (!id || (existingId && id!==existingId) || (linkMode && (typeof token !== 'string' || !/^[a-z0-9_-]{16,200}$/i.test(token)))) {
   return reply(502, { message: 'Invitation setup could not be confirmed. Ask the administrator to review this account before retrying.' });
 }
 const saved = existingId ? {ok:true} : await call('/rest/v1/rpc/staff_account_save',
   { target_user: id, display_name: name, staff_roles: roles, enabled: true });
 if (!saved.ok) return reply(409, { message: linkMode
   ? 'An account was created, but school access could not be assigned. Ask the administrator to review the account.'
   : 'The invitation was sent, but school access was not granted. Ask the administrator to review this account. Do not send another invitation.'
 });
 if (linkMode) return reply(200, {
   saved: true,
   setup_url: callback + '#type=invite&token_hash=' + encodeURIComponent(token),
   message: 'Setup link created. Send it privately to the intended staff member.'
 });
 return reply(200, { saved: true, message: 'Invitation sent. The staff member chooses their own password.' });
 }catch{return reply(400,{message:'The request could not be completed. Refresh staff accounts before retrying; do not assume an invitation was not sent.'});}
});
