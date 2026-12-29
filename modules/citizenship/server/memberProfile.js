import {createHash,createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
const invalid=()=>Object.assign(Error('Invalid member profile'),{status:400});
export function validateMemberProfile(body){
 if(!body||typeof body.name!=='string'||body.name.trim().length>60||typeof body.avatar!=='string'||body.avatar.length>90000)throw invalid();
 const avatar=body.avatar;
 if(avatar){
  if(!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(avatar))throw invalid();
  const bytes=Buffer.from(avatar.slice(23),'base64');
  if(bytes.length<4||bytes.length>65536||bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)throw invalid();
 }
 return {name:body.name.trim(),avatar};
}
// This per-account envelope uses the existing server-only settings table (unique
// key, RLS enabled). It never enters auth metadata or JWTs, and deletion removes it.
export function createMemberProfileStore({db,secret}){
 const key=secret&&createHash('sha256').update('immigra-member-profile-v1:'+secret).digest();
 const rowKey=id=>'member-profile-v1:'+id;
 const available=()=>{if(!db||!key)throw Error('Profile unavailable');};
 const fail=error=>{if(error)throw Error('Profile unavailable');};
 const seal=(id,profile)=>{const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(Buffer.from(rowKey(id)));const bytes=Buffer.concat([cipher.update(JSON.stringify(profile)),cipher.final()]);return {encrypted:Buffer.concat([iv,cipher.getAuthTag(),bytes]).toString('base64url')};};
 const read=(id,value)=>{const bytes=Buffer.from(value.encrypted,'base64url'),decipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));decipher.setAAD(Buffer.from(rowKey(id)));decipher.setAuthTag(bytes.subarray(12,28));return validateMemberProfile(JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]).toString()));};
 return {
  async get(id){available();const {data,error}=await db.from('app_settings').select('value').eq('key',rowKey(id)).maybeSingle();fail(error);return data?read(id,data.value):{name:'',avatar:''};},
  async set(id,body){available();const profile=validateMemberProfile(body);const {error}=await db.from('app_settings').upsert({key:rowKey(id),value:seal(id,profile),updated_at:new Date().toISOString()},{onConflict:'key'});fail(error);return profile;},
  async remove(id){available();const {error}=await db.from('app_settings').delete().eq('key',rowKey(id));fail(error);}
 };
}
export function isFeedbackOwner(account,env=process.env){
 const owner=env.IMMIGRA_FEEDBACK_OWNER_EMAIL?.trim().toLowerCase();
 return Boolean(owner&&account?.emailVerified===true&&!account.emailTrial&&account.email?.trim().toLowerCase()===owner);
}
