const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {randomBytes}=require('node:crypto');

// This test never uses a configured database. It runs in its own local cluster on Linux.
test('encrypted school database restores into an empty database with roles and history',{
 skip:process.platform!=='linux'||(!process.env.GITHUB_ACTIONS&&!process.env.LDK_RUN_RESTORE)
},t=>{
 const dir=fs.mkdtempSync('/tmp/ldk-restore-');
 const bin=execFileSync('pg_config',['--bindir'],{encoding:'utf8'}).trim();
 const env={PATH:bin+':'+process.env.PATH,HOME:dir,LANG:'C.UTF-8',PGHOST:dir,PGUSER:'postgres',PGDATABASE:'postgres',PGSSLMODE:'verify-full',LDK_BACKUP_PASSPHRASE:randomBytes(32).toString('hex')};
 const run=(exe,args,input)=>execFileSync(exe,args,{env,input,encoding:'utf8',stdio:['pipe','pipe','pipe'],maxBuffer:12e6,timeout:60000});
 const data=path.join(dir,'cluster'),file=path.join(dir,'school.ldk');
 let started=false; t.after(()=>{if(started)run('pg_ctl',['-D',data,'-m','fast','-w','stop']);fs.rmSync(dir,{recursive:true,force:true});});
 run('initdb',['-D',data,'-U','postgres','--auth-local=trust','--auth-host=reject','--encoding=UTF8']);
 run('pg_ctl',['-D',data,'-l',dir+'/log','-o',"-c listen_addresses='' -k "+dir,'-w','start']);
 started=true;
 const sql=(db,input)=>run('psql',['-X','-qAt','-v','ON_ERROR_STOP=1','-d',db],input);
 sql('postgres','create role anon; create role authenticated; create role service_role; create database source; create database restored;');
 const platform=`
 create schema auth;
 create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb);
 create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id),not_after timestamptz);
 create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb) $$;
 create function auth.uid() returns uuid language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),auth.jwt()->>'sub')::uuid $$;
 grant usage on schema auth to anon,authenticated,service_role;
 create extension pgcrypto;
 `;
 for(const db of ['source','restored'])sql(db,platform);
 const schema=run('python3',['supabase/operations/build_schema_replay.py','--hosted-test'])
 .replace(/^create extension if not exists pg_cron;.*$/gmi,'').replace(/^select cron\.schedule.*$/gmi,'');
 sql('source',schema);
 const fixture=fs.readFileSync('supabase/tests/attendance_transactions.sql','utf8').split('select set_config')[0].replace(/^\s*begin;/,'');
 sql('source',fixture);
 sql('restored',fixture.split('insert into public.profiles')[0]);
 env.PGDATABASE='source';
 for(const task of ['save','verify','unpack'])run(process.execPath,['scripts/school-backup.cjs',task,file]);
 // Keep the existing public schema and its extensions, but restore its permissions.
 const list=run('pg_restore',['--list',file+'.dump']).split('\n').filter(line=>!/^\d+; \d+ \d+ SCHEMA - public /.test(line));
 fs.writeFileSync(dir+'/restore.list',list.join('\n'));
 run('pg_restore',['--use-list',dir+'/restore.list','--exit-on-error','--single-transaction','--no-owner','-d','restored',file+'.dump']);
 const check=`select count(*) from pg_tables where schemaname in ('public','private');
 select schemaname,tablename,tableowner,rowsecurity from pg_tables where schemaname in ('public','private') order by 1,2;
 select count(*) from pg_policies where schemaname in ('public','private');
 select count(*) from private.student_enrolment_history;
 select role from public.user_roles join auth.users on users.id=user_id order by role;
 select status from public.attendance_records;
 select has_function_privilege('authenticated','public.staff_account_delete(uuid)','execute');
 select has_function_privilege('anon','public.staff_account_delete(uuid)','execute');`;
 const restored=sql('restored',check);
 assert.equal(restored,sql('source',check));
 assert.match(restored,/teacher\nabsent\nt\nf/);
 sql('restored',fs.readFileSync('supabase/tests/staff_account_delete.sql','utf8'));
});
