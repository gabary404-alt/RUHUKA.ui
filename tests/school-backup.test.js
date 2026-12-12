const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {randomBytes}=require('node:crypto');
const {seal,decrypt,main}=require('../scripts/school-backup.cjs');
const {buffer}=require('node:stream/consumers');
test('encrypted school archives round-trip, reject tampering and never overwrite an old copy',async t=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'ldk-fixture-'));
 t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const file=path.join(dir,'sample.ldk'),secret=randomBytes(32).toString('hex');
 const data=Buffer.concat([Buffer.from('Example class list'),randomBytes(132001)]);
 await seal([data],file,secret);
 assert.deepEqual(await buffer(decrypt(file,secret)),data);
 await assert.rejects(seal([data],file,secret),{code:'EEXIST'});
 const raw=await fs.readFile(file);
 assert.equal(raw.includes('Example class list'),false);
 await assert.rejects(buffer(decrypt(file,secret+'x')));
 raw[45]^=1;
 await fs.writeFile(file,raw);
 await assert.rejects(buffer(decrypt(file,secret)));
 await fs.truncate(file,12);
 await assert.rejects(buffer(decrypt(file,secret)));
});
test('refuse backups in the website or repository',async()=>{
 await assert.rejects(main('save','backup.ldk'),/outside the repository/);
});
