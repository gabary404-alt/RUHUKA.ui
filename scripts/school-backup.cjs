'use strict';
// Run on a trusted backup machine. PostgreSQL uses its usual PG* connection settings.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {spawn} = require('node:child_process');
const {pipeline} = require('node:stream/promises');
const {Readable} = require('node:stream');
const {createInterface} = require('node:readline');

const magic = Buffer.from('LDK1');
const headerSize = magic.length + 16 + 12;
const tagSize = 16;

function keyFor(secret, header) {
  if (!secret || secret.length < 24) throw Error('A separate backup passphrase of at least 24 characters is required.');
  return crypto.scryptSync(secret, header.subarray(4,20), 32);
}

async function seal(input, file, secret) {
  const header = Buffer.concat([magic, crypto.randomBytes(28)]);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyFor(secret,header), header.subarray(20));
  cipher.setAAD(header);
  const handle = await fs.promises.open(file,'wx',0o600);
  try {
    await handle.writeFile(header);
    for await (const chunk of input) await handle.writeFile(cipher.update(chunk));
    await handle.writeFile(cipher.final());
    await handle.writeFile(cipher.getAuthTag());
    await handle.sync();
  } finally { await handle.close(); }
}

async function* decrypt(file, secret) {
  const handle = await fs.promises.open(file,'r');
  try {
    const {size} = await handle.stat();
    if (size <= headerSize+tagSize) throw Error('Incomplete backup.');
    const header = Buffer.alloc(headerSize), tag = Buffer.alloc(tagSize);
    await handle.read(header,0,headerSize,0);
    if (!header.subarray(0,4).equals(magic)) throw Error('Unrecognised backup format.');
    await handle.read(tag,0,tagSize,size-tagSize);
    const decipher = crypto.createDecipheriv('aes-256-gcm',keyFor(secret,header),header.subarray(20));
    decipher.setAAD(header);
    decipher.setAuthTag(tag);
    const buffer=Buffer.alloc(65536);
    for (let offset=headerSize;offset<size-tagSize;) {
      const {bytesRead}=await handle.read(buffer,0,Math.min(buffer.length,size-tagSize-offset),offset);
      if(!bytesRead) throw Error('Truncated backup.');
      offset+=bytesRead;
      yield decipher.update(buffer.subarray(0,bytesRead));
    }
    yield decipher.final();
  } finally { await handle.close(); }
}

function postgres(program,args) {
  const env = {...process.env};
  delete env.LDK_BACKUP_PASSPHRASE;
  const child=spawn(program,args,{env,windowsHide:true,stdio:['pipe','pipe','inherit']});
  const done=new Promise((resolve,reject)=>{
    child.once('error',reject);
    child.once('close',code=>code===0?resolve():reject(Error(program+' failed.')));
  });
  return {child,done};
}
async function verify(file,secret) {
  // Authenticate the full archive before passing anything to PostgreSQL tools.
  for await (const chunk of decrypt(file,secret)) void chunk;
  // Read every table block. Listing the index alone can close stdin early on large archives.
  // No connection is opened and no SQL is executed or written to disk.
  const {child,done}=postgres('pg_restore',['--data-only','--file=-']);
  const required=new Set(['profiles','students','attendance_records','academic_records','discipline_events','user_roles']);
  const lines=createInterface({input:child.stdout});
  lines.on('line',line=>{
    const row=line.match(/^COPY public\.(\w+) \(/);
    if(row)required.delete(row[1]);
  });
  await Promise.all([pipeline(Readable.from(decrypt(file,secret)),child.stdin),done]);
  if(required.size)throw Error('Missing school tables: '+[...required].join(', '));
}

async function main(mode,filename) {
  const secret=process.env.LDK_BACKUP_PASSPHRASE;
  if(!['save','verify','unpack'].includes(mode)||!filename)throw Error('Use save, verify or unpack with an archive path.');
  const file=path.resolve(filename);
  const dir=fs.realpathSync(path.dirname(file));
  const repo=fs.realpathSync(path.resolve(__dirname,'..'));
  if(!path.relative(repo,dir).startsWith('..'+path.sep)&&!path.isAbsolute(path.relative(repo,dir)))
    throw Error('Choose a restricted backup folder outside the repository.');
  if(!secret || secret.length<24)throw Error('Use a backup passphrase of at least 24 characters.');
  if(mode==='save'){
    if(!process.env.PGHOST||!process.env.PGDATABASE||!process.env.PGUSER||!['verify-full','verify-ca'].includes(process.env.PGSSLMODE))
      throw Error('Set PGHOST, PGDATABASE, PGUSER and certificate verification first.');
    const temp=file+'.'+crypto.randomUUID()+'.partial';
    const {child,done}=postgres('pg_dump',['-w','--format=custom','--schema=public','--schema=private','--no-owner','--no-privileges']);
    child.stdin.end();
    const writing=seal(child.stdout,temp,secret);
    try {
      await Promise.all([writing,done]);
      await verify(temp,secret);
      await fs.promises.link(temp,file);
    } finally {
      child.kill();
      await Promise.allSettled([writing,done]);
      await fs.promises.rm(temp,{force:true});
    }
  } else {
    await verify(file,secret);
    if(mode==='unpack') {
      const destination=file+'.dump';
      const out=await fs.promises.open(destination,'wx',0o600);
      try { await pipeline(Readable.from(decrypt(file,secret)),out.createWriteStream()); }
      catch(error){await out.close();await fs.promises.rm(destination,{force:true});throw error;}
    }
  }
  console.log('School archive checked. A full restore still needs an isolated database trial.');
}
if(require.main===module)main(...process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={seal,decrypt,main};
