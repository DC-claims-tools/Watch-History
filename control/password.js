import {A,F,auth,db,doc,get,gatePath,ownerLogin,random,message,icon,$} from './common.js';

const enc=new TextEncoder(), context=enc.encode('Watch History / owner login / v1');
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const address=id=>'whUnlock/'+id;
const metadata='whAdmin/password';
const pinMode=salt=>typeof salt==='string'&&salt.startsWith('pin1-');
const validPIN=value=>/^[0-9]{6}$/.test(value);
const denied=()=>Error('Couldn’t unlock. Try again.');

// The public gate contains only the random salt. Use separate keys for the
// exact document address and the sealed email. Neither is a Firebase session.
async function lookupKeys(password,salt){
 if(!crypto.subtle)throw Error('Open Watch History over HTTPS to unlock.');
 const subtle=crypto.subtle;
 const material=await subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
 const root=await subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:enc.encode(salt)},material,256);
 const source=await subtle.importKey('raw',root,'HKDF',false,['deriveBits']);
 const keys=new Uint8Array(await subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt:enc.encode(salt),info:context},source,512));
 const id=hex(keys.subarray(0,32));
 const key=await subtle.importKey('raw',keys.subarray(32),'AES-GCM',false,['encrypt','decrypt']);
 keys.fill(0);
 new Uint8Array(root).fill(0);
 // The PIN is never used as the Firebase password. The random IV is only
 // available with the matching login record. Keep the prior password format readable.
 async function credential(iv){
  if(!pinMode(salt))return password;
  const bits=await subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt:iv,info:enc.encode('Watch History / Firebase sign-in / v1')},source,256);
  return hex(new Uint8Array(bits))+'!Aa1';
 }
 return {id,key,credential};
}
async function verifyOwner(user){
 if(!user?.emailVerified||!user.email||user.isAnonymous||user.uid!==auth.currentUser?.uid)throw denied();
 const owner=(await get('whAdmin/controller')).data()?.owner;
 if(!owner||owner!==user.uid)throw denied();
 return user;
}
async function unlock(password){
 const salt=(await get(gatePath)).data()?.passwordSalt;
 if(!salt)throw Error('Reload to set your PIN.');
 if(pinMode(salt)&&!validPIN(password))throw Error('Enter exactly six digits.');
 const {id,key,credential}=await lookupKeys(password,salt);
 const record=(await get(address(id))).data();
 if(!record||record.salt!==salt)throw denied();
 let email;
 try{
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:record.iv.toUint8Array(),additionalData:context},key,record.box.toUint8Array());
  email=new TextDecoder().decode(plain);
 }catch{throw denied()}
 // Only the Firebase password sign-in and the server's owner check grant access.
 const result=await A.signInWithEmailAndPassword(auth,email,await credential(record.iv.toUint8Array()));
 await verifyOwner(result.user);
}
async function setPin(user,password){
 if(!validPIN(password))throw Error('Enter exactly six digits.');
 const salt='pin1-'+random(16);
 const {id,key,credential}=await lookupKeys(password,salt);
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const box=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:context},key,enc.encode(user.email));
 const previous=(await get(metadata)).data()?.id;
 if(auth.currentUser?.uid!==user.uid)throw denied();
 const secret=await credential(iv);
 await A.updatePassword(user,secret);
 try{
  const result=await A.signInWithEmailAndPassword(auth,user.email,secret);
  if(result.user.uid!==user.uid)throw denied();
  await verifyOwner(result.user);
  const batch=F.writeBatch(db);
  if(previous&&previous!==id&&/^[0-9a-f]{64}$/.test(previous))batch.delete(doc(address(previous)));
  batch.set(doc(address(id)),{salt,iv:F.Bytes.fromUint8Array(iv),box:F.Bytes.fromUint8Array(new Uint8Array(box))});
  batch.update(doc(gatePath),{passwordSalt:salt});
  batch.set(doc(metadata),{id});
  await batch.commit();
 }catch{
  throw Error('Setup was interrupted. Use Google to set your PIN again.');
 }
}

function formError(e,setting){
 if(e?.code==='auth/too-many-requests')return 'Too many attempts. Wait a few minutes and try again.';
 if(e?.code==='auth/requires-recent-login')return 'Use Google again to confirm the change.';
 if(['auth/weak-password','auth/password-does-not-meet-requirements'].includes(e?.code))return 'Couldn’t set the PIN. Use Google and retry setup.';
 if(e?.code==='permission-denied'||/^auth\/(invalid-|user-|wrong-password)/.test(e?.code))return setting?'Only the verified library owner can set the PIN.':denied().message;
 if(e?.code&&!['unavailable','resource-exhausted','auth/network-request-failed','auth/popup-closed-by-user','auth/popup-blocked','auth/cancelled-popup-request','auth/operation-not-allowed'].includes(e.code))return 'Sign-in is unavailable. Please try again.';
 return message(e);
}
const inputBox=(creating,pin)=>`
 <form id="unlockForm" class="stack" method="post">
  <div class="stack small">
   <label class="caption" for="libraryPassword">${creating?'Choose a six-digit PIN':pin?'Six-digit PIN':'Password'}</label>
   <span class="pwbox">
    <input id="libraryPassword" name="password" type="password" autocomplete="${creating?'new-password':'current-password'}" required ${pin?'inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" title="Enter exactly six digits"':'maxlength="256"'} autocapitalize="none" spellcheck="false" enterkeyhint="go">
    <button id="showPassword" type="button" aria-controls="libraryPassword">Show</button>
   </span>
  </div>
  <button type="submit" class="primary full" id="pwSubmit">${creating?'Save PIN':'Unlock'} ${icon('forward',17)}</button>
 </form>`;

// Both entry points use one form. Nothing is written to browser storage.
export function mountLogin({root,salt,onOwner,onPair,onPublic}){
 const configured=!!salt,pin=pinMode(salt);
 let setupUser=null,busy=false,expiry;
 function draw(){
  const creating=!!setupUser;
  const setupButton='<button class="full '+(configured?'':'primary')+'" id="makePassword">'+(configured?(pin?'Reset PIN with Google':'Switch to PIN'):'Set PIN')+'</button>';
  root.innerHTML=`
   ${creating||configured?inputBox(creating,creating||pin):'<p>Confirm your account with Google once. After that, enter your six-digit PIN.</p>'+setupButton}
   <p id="loginAlert" role="alert" class="notice warn" hidden></p>
   ${creating?'<button id="cancelPassword" class="ghost full">Cancel</button>':`
    <details class="login-options">
     <summary>More options</summary>
     <div class="stack small">
      ${configured?setupButton:''}
      <button class="full" id="ownerBtn">Continue with Google</button>
      ${onPair?'<button id="pairBtn" class="full">'+icon('devices')+' Pair this browser</button>':''}
     </div>
    </details>`}
  `;
  if(onPublic)$('join').hidden=creating;
  const input=$('libraryPassword');
  if(input){
   $('showPassword').onclick=()=>{
    input.type=input.type==='password'?'text':'password';
    $('showPassword').textContent=input.type==='password'?'Show':'Hide';
   };
   $('unlockForm').onsubmit=e=>{
    e.preventDefault();
    if(busy)return;
    if((creating||pin)&&!validPIN(input.value)){
     showError('Enter exactly six digits.');return;
    }
    run(async()=>{
     const password=input.value;
     input.value='';
     if(creating)await setPin(setupUser,password);
     else await unlock(password);
     await onOwner();
    },creating);
   };
  }
  if(creating){
   $('cancelPassword').onclick=()=>run(cancel);
   input.focus();
   return;
  }
  $('makePassword').onclick=()=>run(async()=>{
   setupUser=await verifyOwner(await ownerLogin());
   draw();
   expiry=setTimeout(()=>{if(!busy&&setupUser&&root.isConnected)run(cancel)},240000);
  },true);
  $('ownerBtn').onclick=()=>run(async()=>{await ownerLogin();await onOwner()});
  if(onPair)$('pairBtn').onclick=()=>run(onPair);
  if(onPublic)$('join').onclick=()=>run(onPublic);
 }
 function showError(text){
  const alert=$('loginAlert');
  if(alert){alert.textContent=text;alert.hidden=false}
 }
 async function cancel(){
  clearTimeout(expiry);
  setupUser=null;
  await A.signOut(auth);
  draw();
 }
 async function run(task,setting=false){
  if(busy)return;
  busy=true;
  $('loginAlert').hidden=true;
  const form=$('unlockForm'),submit=$('pwSubmit');
  if(submit)submit.textContent=setupUser?'Saving…':'Unlocking…';
  if(form)form.setAttribute('aria-busy','true');
  const controls=[...root.querySelectorAll('input,button'),$('join')].filter(b=>b&&!b.disabled);
  controls.forEach(b=>b.disabled=true);
  try{await task()}
  catch(e){
   if(root.isConnected){
    await cancel().catch(()=>draw());
    showError(formError(e,setting));
    $('libraryPassword')?.focus();
   }
  }finally{
   busy=false;
   controls.forEach(b=>b.disabled=false);
   if(!root.isConnected){clearTimeout(expiry);setupUser=null}
  }
 }
 draw();
}
