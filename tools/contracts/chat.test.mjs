import test from 'node:test';
import assert from 'node:assert/strict';
import { createEncryptedChat } from '../../js/chat/encrypted-client.js';
import { sodium, seal, open, aad } from '../../js/crypto/sodium.js';
const s=await sodium(),room='10000000-0000-4000-8000-000000000001';
const b64=bytes=>s.to_base64(bytes,s.base64_variants.URLSAFE_NO_PADDING);
function fixture(bindingRoom=room){
  const pair=s.crypto_box_keypair(),key=s.randombytes_buf(32),vaultKey=s.randombytes_buf(32);
  const session={user:{id:'1'},versions:{vaultKey:'1'}},vault={identities:[{version:'1',publicKey:b64(pair.publicKey),privateKey:b64(pair.privateKey)}]};
  const tuple=['PLK1','room-key',bindingRoom,'1','1','1','1',b64(key)];
  const bundle={snapshot:{roomId:room,versions:{membership:'1',roomKey:'1'},keyState:'ready',recipients:[{userId:'1',identityVersion:'1',publicKey:b64(pair.publicKey)},{userId:'2',identityVersion:'1',publicKey:b64(pair.publicKey)}]},envelopes:[{keyVersion:'1',membershipVersion:'1',envelope:{userId:'1',identityVersion:'1',sealedPacket:b64(s.crypto_box_seal(JSON.stringify(tuple),pair.publicKey))}}]};
  const records=new Map(),store={async get(id){return structuredClone(records.get(id));},async put(value){records.set(value.id,structuredClone(value));},async remove(id){records.delete(id);}};
  const identity={withKeys:work=>work({session,vault,vaultKey})};
  return {bundle,store,identity,records,key};
}
test('bound envelopes and durable storage must succeed before any send HTTP request',async()=>{
  for(const mode of ['foreign-envelope','storage-failure']){
    const f=fixture(mode==='foreign-envelope'?'20000000-0000-4000-8000-000000000001':room);let posts=0;
    if(mode==='storage-failure')f.store.put=async()=>{throw new Error('Storage blocked');};
    const client=createEncryptedChat({request:async request=>{if(request.method==='post'){posts++;throw new Error('Unexpected post');}return f.bundle;}},f.identity,f.store);
    await assert.rejects(client.send(room,{text:'Do not send this'}));assert.equal(posts,0);
  }
});
test('ambiguous send retains encrypted original bytes and retries before reading fresh keys',async()=>{
  const f=fixture();let lost=true,posts=[],keyReads=0;
  const client=createEncryptedChat({request:async request=>{
    if(request.method==='get'){keyReads++;if(keyReads>1)throw new Error('Replay must not refresh/re-encrypt keys');return f.bundle;}
    posts.push(structuredClone(request.data));if(lost){lost=false;throw Object.assign(new Error('Lost reply'),{code:'NETWORK'});}
    return {id:'saved',sequence:'1'};
  }},f.identity,f.store);
  await assert.rejects(client.send(room,{text:'Persistent secret canary'}));assert.equal(f.records.size,1);
  assert(!JSON.stringify([...f.records.values()]).includes('Persistent secret canary'));
  assert.equal((await client.send(room,{text:'Persistent secret canary'})).sequence,'1');
  assert.deepEqual(posts[0],posts[1]);assert.equal(f.records.size,0);
});
test('decrypted render models authenticate sender and operation bindings',async()=>{
  const f=fixture(),operationId='20000000-0000-4000-8000-000000000001';
  const packet=await seal(JSON.stringify({text:'Authenticated text',attachment:null}),f.key,aad('message',room,'1',operationId,'1','1'));
  const message={id:'saved',roomId:room,sequence:'1',operationId,keyVersion:'1',membershipVersion:'1',sender:{id:'2',name:'Substituted sender'},packet};
  const client=createEncryptedChat({request:async request=>request.url.endsWith('/keys')?f.bundle:{items:[message],nextAfter:'1',hasMore:false}},f.identity,f.store);
  await assert.rejects(client.messages(room),error=>error.code==='DATA_INTEGRITY');
  message.sender.id='1';assert.equal((await client.messages(room))[0].text,'Authenticated text');
});
test('blocked outbox storage permits authenticated password-based reads and prevents a new send',async()=>{
  const f=fixture(),operationId='20000000-0000-4000-8000-000000000002';let posts=0;
  f.store.get=async()=>{throw new Error('IndexedDB blocked');};
  const packet=await seal(JSON.stringify({text:'Password access remains available',attachment:null}),f.key,aad('message',room,'1',operationId,'1','1'));
  const message={id:'saved',roomId:room,sequence:'1',operationId,keyVersion:'1',membershipVersion:'1',sender:{id:'1',name:'Sender'},packet};
  const client=createEncryptedChat({request:async request=>{
    if(request.method==='post'){posts++;throw new Error('Unexpected send');}
    return request.url.endsWith('/keys')?f.bundle:{items:[message],nextAfter:'1',hasMore:false};
  }},f.identity,f.store);
  assert.equal((await client.messages(room))[0].text,'Password access remains available');
  await assert.rejects(client.send(room,{text:'Requires durable outbox'}),error=>error.code==='STORAGE_UNAVAILABLE');assert.equal(posts,0);
});
test('recovery reconciliation activates complete recipient envelopes without sending messages',async()=>{
  const f=fixture();f.bundle.snapshot.keyState='stale';let activation;
  const client=createEncryptedChat({request:async request=>{
    if(request.url==='/chat/rooms')return {items:[{id:room,canSend:true,keySnapshot:f.bundle.snapshot}],nextCursor:null};
    if(request.url.endsWith('/keys'))return structuredClone(f.bundle);
    if(request.url.endsWith('/keys/activate')){activation=request.data;f.bundle.snapshot.keyState='ready';return f.bundle.snapshot;}
    throw new Error('Rotation must not send or alter message history');
  }},f.identity,f.store);
  await client.resumeRotation();
  for(let i=0;i<30&&!activation;i++)await new Promise(resolve=>setTimeout(resolve,10));
  assert(activation);assert.equal(activation.newKeyVersion,'2');assert.equal(activation.envelopes.length,2);
  assert.deepEqual(activation.envelopes.map(e=>e.userId),['1','2']);assert.equal(f.records.size,0);
});

test('the first direct send seals a room and message together and replays the same operation',async()=>{
  const f=fixture();
  const posts=[];
  const client=createEncryptedChat({request:async ({method,url,params,data})=>{
    if(method==='get'){
      assert.equal(url,'/chat/direct/2');
      assert.equal(posts.length,0,'retry sends the existing operation before looking up a room');
      return {roomId:null,visible:false,snapshot:{...f.bundle.snapshot,roomId:params.roomId,keyState:'missing',versions:{membership:'1',roomKey:'0'}}};
    }
    assert.equal(url,'/chat/direct/2/messages');
    posts.push(structuredClone(data));
    if(posts.length===1)throw Object.assign(new Error('Lost reply'),{code:'NETWORK'});
    return {id:'saved',roomId:data.roomId,sequence:'1'};
  }},f.identity,f.store);

  await assert.rejects(client.sendDirect('2',{text:'  '}),{code:'VALIDATION'});
  await assert.rejects(client.sendDirect('2',{text:'First encrypted message'}),{code:'NETWORK'});
  assert.equal(f.records.size,1);
  assert.equal((await client.send(posts[0].roomId,{text:'First encrypted message',directPeer:'2'})).sequence,'1');
  assert.deepEqual(posts[0],posts[1]);
  assert.equal(f.records.size,0);

  const {roomId,activation,message}=posts[0];
  const {vault}=await f.identity.withKeys(context=>context);
  const own=vault.identities[0];
  const from=value=>s.from_base64(value,s.base64_variants.URLSAFE_NO_PADDING);
  const sealed=activation.envelopes.find(envelope=>envelope.userId==='1');
  const decode=bytes=>JSON.parse(new TextDecoder().decode(bytes));
  const keyEnvelope=decode(s.crypto_box_seal_open(from(sealed.sealedPacket),from(own.publicKey),from(own.privateKey)));
  assert.deepEqual(keyEnvelope.slice(0,7),['PLK1','room-key',roomId,'1','1','1','1']);
  const plain=await open(message.packet,from(keyEnvelope[7]),aad('message',roomId,'1',message.operationId,'1','1'));
  assert.deepEqual(decode(plain),{text:'First encrypted message',attachment:null});
});
