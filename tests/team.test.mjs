import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash,randomUUID} from 'node:crypto'
import {TOTP} from 'otpauth'
import {team} from '../server/team.js'
function fixture(){
 const db=new Map()
 const store={
  get:async k=>db.get(k)?.data??null,getWithMetadata:async k=>db.get(k),
  setJSON(k,v,opt={}){return this.set(k,v,opt)},
  async set(k,v,opt={}){
   if(opt.onlyIfNew&&db.has(k)||opt.onlyIfMatch&&db.get(k)?.etag!==opt.onlyIfMatch)return {modified:false}
   const etag=randomUUID()
   db.set(k,{etag,data:structuredClone(v)});return {etag,modified:true}
  },
  delete:async k=>db.delete(k),list:async({prefix})=>({blobs:[...db.keys()].filter(key=>key.startsWith(prefix)).map(key=>({key}))})
 }
 const key=randomUUID(),password=randomUUID(),origin='https://example.test'
 const opts={ip:'test',now:1800000000000,store,activation:createHash('sha256').update(key).digest('hex'),
  models:{OpenAI:'gpt-test',Claude:'claude-test'},run:async j=>'review '+j.provider}
 const call=(body,cookie='',source=origin)=>team(new Request(origin+'/api/team',{method:'POST',headers:{origin:source,cookie,'content-type':'application/json'},body:JSON.stringify(body)}),opts)
 async function activate(){
   const setup=await (await call({action:'setup',key})).json()
   const code=new TOTP({secret:setup.secret}).generate({timestamp:opts.now})
   const roster=Array(7).fill(Object.fromEntries('name role alias instructions quote focus handoff voice example bio scenario portrait'.split(' ').map(k=>[k,'UklGRmock'])))
   const res=await call({action:'activate',challenge:setup.challenge,key,password,code,roster,audio:'mock',portable:'mock'})
   assert.equal(res.status,200)
   const token=res.headers.get('set-cookie')
   assert.match(token,/Secure; HttpOnly; SameSite=Strict/)
   return {code,password,cookie:token.split(';')[0],secret:setup.secret}
 }
 return {key,call,activate,opts}
}
test('studio shell never grants access to private data or dispatch',async()=>{
 const {call}=fixture()
 for(const action of ['open','jobs','run','remove'])assert.equal((await call({action})).status,401)
 assert.equal((await call({action:'setup',key:'wrong'})).status,403)
 assert.equal((await call({action:'open'},'','https://other.test')).status,403)
})
test('enrollment is single use, password and fresh OTP required, sessions expire and revoke',async()=>{
 const {call,key,activate,opts}=fixture()
 const {cookie,password,code,secret}=await activate()
 assert.equal((await call({action:'setup',key})).status,403)
 assert.equal((await call({action:'open'},cookie)).status,200)
 assert.equal((await call({action:'login',password,code})).status,401)
 opts.now+=1801000
 assert.equal((await call({action:'open'},cookie)).status,401)
 const valid=new TOTP({secret}).generate({timestamp:opts.now})
 assert.equal((await call({action:'login',password:'bad'+password,code:valid})).status,401)
 assert.equal((await call({action:'login',password})).status,401)
 const res=await call({action:'login',password,code:valid})
 assert.equal(res.status,200)
 const id=res.headers.get('set-cookie').split(';')[0]
 await call({action:'logout'},id)
 assert.equal((await call({action:'open'},id)).status,401)
})
test('throttle repeated authentication attempts',async()=>{
 const {call}=fixture()
 for(let i=0;i<8;i++)await call({action:'login'})
 assert.equal((await call({action:'login'})).status,429)
})
test('explicit, idempotent provider calls with persisted results and sanitized errors',async()=>{
 const {call,activate,opts}=fixture(),{cookie}=await activate()
 const job={action:'run',member:1,id:randomUUID(),brief:'Test',project:'Demo',provider:'OpenAI',model:'gpt-test'}
 assert.equal((await call(job,cookie)).status,400)
 job.confirm=true
 const responses=await Promise.all([call(job,cookie),call(job,cookie)])
 assert.deepEqual(responses.map(r=>r.status).sort(),[200,409])
 assert.equal((await (await call({action:'jobs'},cookie)).json()).jobs[0].result,'review OpenAI')
 await call({action:'remove',id:job.id},cookie)
 assert.equal((await (await call({action:'jobs'},cookie)).json()).jobs.length,0)
 opts.run=()=>{throw Error('sensitive')}
 const failed=await (await call({...job,id:randomUUID(),provider:'Claude',model:'claude-test'},cookie)).json()
 assert.equal(failed.status,'Failed');assert.ok(!failed.result.includes('sensitive'))
})

test('provider SDKs send only the assigned text and role, with no tools or real network',async()=>{
 const {dispatch}=await import('../netlify/functions/team.mjs')
 const original=globalThis.fetch
 const fields=['OPENAI_API_KEY','OPENAI_BASE_URL','ANTHROPIC_API_KEY','ANTHROPIC_BASE_URL']
 const before=fields.map(k=>process.env[k])
 try{
   for(const k of fields)process.env[k]=k.endsWith('KEY')?'test':'https://example.invalid/v1'
   const calls=[]
   globalThis.fetch=async(url,opts)=>{
     calls.push(JSON.parse(opts.body))
     return Response.json(calls.length===1?
       {object:'response',status:'completed',output:[{type:'message',content:[{type:'output_text',text:'OpenAI reply'}]}]}:
       {stop_reason:'end_turn',content:[{type:'text',text:'Claude reply'}]})
   }
   for(const provider of ['OpenAI','Claude']){
     const result=await dispatch({provider,model:'test',brief:'public brief',project:'test'},
       {role:'Review',instructions:'test instructions',portrait:'private image',handoff:'Report'})
     assert.equal(result,provider+' reply')
     const sent=JSON.stringify(calls.at(-1))
     assert.ok(sent.includes('public brief')&&sent.includes('test instructions')&&!sent.includes('private image'))
     assert.equal(calls.at(-1).tools,undefined)
   }
 }finally{
   globalThis.fetch=original
   fields.forEach((k,i)=>{if(before[i]===undefined)delete process.env[k];else process.env[k]=before[i]})
 }
})
