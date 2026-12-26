import {voiceAction} from './voice.js'
import {questions} from '../public/briefing.js'
import {createHash,randomBytes,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {TOTP,Secret} from 'otpauth'
import QRCode from 'qrcode'

const hash = s => createHash('sha256').update(s).digest('hex')
const random = () => randomBytes(32).toString('hex')
const derive = (password,salt) => promisify(scrypt)(password,salt,64,{N:131072,r:8,p:1,maxmem:192*1024*1024})
const cookie='__Host-li-team'
const ttl=1800
const issue = (id,seconds) => cookie+'='+id+'; Max-Age='+seconds+'; Path=/; Secure; HttpOnly; SameSite=Strict'
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Type':'application/json'}
const answer=(data,status=200,token)=>new Response(JSON.stringify(data),{status,headers:token?{...headers,'Set-Cookie':token}:headers})
const fail=(status,error)=>answer({error},status)
const rejected=()=>fail(401,'Sign-in failed. Check both factors and use a fresh code.')
const otpFor=secret=>new TOTP({issuer:'L’Infini Studio',label:'Team',secret,period:30,digits:6,algorithm:'SHA1'})
const keyPattern=/^[a-f0-9]{64}$/
const idPattern=/^[0-9a-f-]{36}$/
const text=(s,n)=>typeof s==='string'&&s.trim().length>0&&s.length<=n
const modelPattern=/^(gpt-|claude-)[a-z0-9.-]{1,55}$/
function validTeam(data){
  return Array.isArray(data.roster)&&data.roster.length===7&&data.roster.every(m=>
    m&&['name','role','quote','bio','focus','handoff','voice','example','scenario'].every(k=>text(m[k],1200))
    &&text(m.alias,24)&&text(m.instructions,9000)&&text(m.portrait,220000)&&m.portrait.startsWith('UklGR'))&&text(data.audio,1000000)&&text(data.portable,200000)
}
async function consume(store,secret,code,now){
  if(typeof code!=='string'||!/^\d{6}$/.test(code))return false
  const offset=otpFor(secret).validate({token:code,timestamp:now,window:1})
  if(offset===null)return false
  const step=Math.floor(now/30000)+offset
  // A conditional write lets exactly one request redeem this authenticator step.
  return (await store.set('used/'+step,'1',{onlyIfNew:true})).modified===true
}
async function rate(store,ip,now){
  const key='attempts/'+hash(ip).slice(0,24)
  const rec=await store.getWithMetadata(key,{type:'json'})
  const times=(rec?.data||[]).filter(t=>now-t<300000)
  if(times.length>=8)return false
  return (await store.setJSON(key,[...times,now],rec?{onlyIfMatch:rec.etag}:{onlyIfNew:true})).modified===true
}
export async function team(request,{store,ip,activation,models,run,voice,now=Date.now()}){
  const origin=new URL(request.url).origin
  if(request.method!=='POST'||request.headers.get('origin')!==origin||
    request.headers.get('content-type')?.split(';')[0]!=='application/json')return fail(403,'Same-site requests only.')
  const body=await request.text()
  if(body.length>2000000)return fail(413,'File is too large.')
  let b
  try{b=JSON.parse(body)}catch{return fail(400,'Invalid request.')}
  if(!b||typeof b.action!=='string')return fail(400,'Invalid request.')
  const get=k=>store.get(k,{type:'json'})
  const id=request.headers.get('cookie')?.split(/;\s*/).find(t=>t.startsWith(cookie+'='))?.slice(cookie.length+1)
  const session=keyPattern.test(id||'')?'session/'+hash(id):null
  if(b.action==='logout'){
    if(session)await store.delete(session)
    return answer({},200,issue('',0))
  }
  if(['setup','activate','login'].includes(b.action)){
    if(!await rate(store,ip,now))return fail(429,'Please wait five minutes before trying again.')
    const owner=await get('owner')
    const enrolling=b.action!=='login'
    let secret=owner?.secret
    if(enrolling){
      if(owner||!text(b.key,100)||hash(b.key)!==activation)return fail(403,'Invalid or already used enrollment file.')
      if(b.action==='setup'){
        const challenge=random()
        secret=new Secret({size:20}).base32
        await store.setJSON('pending',{secret,until:now+600000,proof:hash(challenge),origin})
        return answer({challenge,secret,qr:await QRCode.toDataURL(otpFor(secret).toString(),{width:240})})
      }
      const pending=await get('pending')
      if(!pending||pending.until<=now||pending.origin!==origin||!text(b.challenge,100)||pending.proof!==hash(b.challenge))
        return fail(403,'Enrollment expired. Select the file again.')
      if(!validTeam(b))return fail(400,'Invalid team file.')
      secret=pending.secret
    }
    if(!secret||!text(b.password,256)||b.password.length<14)return rejected()
    const salt=owner?.salt||random()
    const pw=await derive(b.password,salt)
    if(owner&&!timingSafeEqual(pw,Buffer.from(owner.password,'hex')))return rejected()
    if(!await consume(store,secret,b.code,now))return rejected()
    if(enrolling){
      const record={salt,password:pw.toString('hex'),secret}
      await store.setJSON('profiles',{roster:b.roster,audio:b.audio,portable:b.portable},{onlyIfNew:true})
      if(!(await store.setJSON('owner',record,{onlyIfNew:true})).modified)return rejected()
      await store.delete('pending')
    }
    const token=random()
    await store.setJSON('session/'+hash(token),{until:now+ttl*1000,origin})
    return answer({ok:true},200,issue(token,ttl))
  }
  const login=session&&await get(session)
  if(!login||login.origin!==origin||login.until<=now)return fail(401,'Sign in to open the studio.')
  if(['clip','scope','live','narrate'].includes(b.action))return voiceAction(b,{store,get,answer,fail,voice,models,session,now})
  if(b.action==='open')return answer({...await get('profiles'),scope:await get('voice-scope')||'off',models,until:login.until})
  if(b.action==='jobs'){
    const {blobs}=await store.list({prefix:'job/'})
    const jobs=(await Promise.all(blobs.map(x=>get(x.key)))).filter(Boolean)
    return answer({jobs:jobs.sort((x,y)=>y.created-x.created)})
  }
  if(!text(b.id,36)||!idPattern.test(b.id))return fail(400,'Invalid assignment.')
  const key='job/'+b.id
  if(b.action==='decide'){
    const rec=await store.getWithMetadata(key,{type:'json'})
    const job=rec?.data
    if(job?.status!=='Complete')return fail(409,'Assignment no longer available.')
    const item=Number.isInteger(b.index)&&questions(job.result)[b.index]
    if(!item||item.question!==b.question||!item.options.includes(b.choice))return fail(400,'Invalid decision.')
    if(job.answers?.[b.index])return fail(409,'Decision already recorded. Reopen the briefing.')
    const answers={...job.answers,[b.index]:{question:item.question,choice:b.choice,at:now}}
    const saved=await store.setJSON(key,{...job,answers},{onlyIfMatch:rec.etag})
    if(!saved.modified)return fail(409,'Assignment changed. Reopen the briefing.')
    return answer({answers})
  }
  if(b.action==='remove'){
    const job=await get(key)
    if(job?.status==='Running'&&now-job.created<90000)return fail(409,'Wait until this assignment finishes.')
    await store.delete(key)
    return answer({ok:true})
  }
  if(b.action!=='run'||b.confirm!==true||!text(b.project,80)||!text(b.brief,16000)||
    !Number.isInteger(b.member)||b.member<0||b.member>6||!['OpenAI','Claude'].includes(b.provider))
    return fail(400,'Check the assignment and confirm dispatch.')
  const model=models[b.provider]
  if(!model||!modelPattern.test(model)||model!==b.model)return fail(503,'Provider not configured or model changed. Reload the board.')
  const profile=(await get('profiles')).roster[b.member]
  const job={id:b.id,member:b.member,project:b.project,brief:b.brief,created:now,model,provider:b.provider,status:'Running'}
  const reservation=await store.setJSON(key,job,{onlyIfNew:true})
  if(!reservation.modified)return fail(409,'Already submitted. Refresh the board.')
  try{
    const result=await run(job,profile)
    if(!text(result,24000))throw Error()
    job.result=result
    job.status='Complete'
  }catch{
    job.status='Failed'
    job.result='No complete response. Check the model, provider access and usage before submitting again.'
  }
  await store.setJSON(key,job,{onlyIfMatch:reservation.etag})
  return answer(job)
}
