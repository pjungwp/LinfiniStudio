'use strict'
const $=id=>document.getElementById(id)
function node(tag,value,cls){
  const el=document.createElement(tag)
  if(value!=null)el.textContent=value
  if(cls)el.className=cls
  return el
}
function button(label,fn,cls){
  const el=node('button',label,cls)
  el.type='button'
  el.onclick=fn
  return el
}
let team=[],models={},audio,portable,kit,challenge,until,timer,refreshing=false
const selected=new Set()
function lock(){
  clearInterval(timer)
  $('panel').close()
  for(const id of ['team','panelBody','jobs','providers'])$(id).replaceChildren()
  team=[]; models={}; audio=null; portable=null; $('names').value=''; $('aliasNote').textContent=''; kit=null; challenge=null; selected.clear()
  $('desk').hidden=true
  $('logout').hidden=true
  $('gate').hidden=false
  $('notice').textContent=''
  mode(false)
}
async function api(action,fields={}){
  const response=await fetch('/api/team',{method:'POST',credentials:'same-origin',cache:'no-store',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({...fields,action})})
  const data=await response.json().catch(()=>({error:'Service unavailable.'}))
  if(!response.ok||data.error){
    if(response.status===401&&team.length)lock()
    throw Error(data.error||'Service unavailable.')
  }
  return data
}
function mode(enroll){
  $('signin').reset(); kit=null; challenge=null
  $('authError').textContent='';$('secret').textContent='';$('qr').removeAttribute('src')
  $('enroll').hidden=!enroll;$('credentials').hidden=enroll;$('scan').hidden=true
  $('loginTitle').textContent=enroll?'Set up your studio':'Sign in'
  $('switch').textContent=enroll?'Back to sign in':'First visit? Set up access'
  $('passLabel').textContent=enroll?'Create a password (14+ characters)':'Studio team password'
  $('password').autocomplete=enroll?'new-password':'current-password'
  $('loginButton').textContent=enroll?'Activate studio':'Unlock studio →'
}
$('switch').onclick=()=>mode($('enroll').hidden)
$('kit').onchange=async()=>{
  try{
    const file=$('kit').files[0]
    if(!file||file.size>2000000)throw Error('Select the private enrollment file.')
    kit=JSON.parse(await file.text())
    const data=await api('setup',{key:kit.key})
    challenge=data.challenge;$('qr').src=data.qr;$('secret').textContent=data.secret
    $('credentials').hidden=false;$('scan').hidden=false;$('authError').textContent=''
  }catch(e){$('authError').textContent=e.message}
}
$('signin').onsubmit=async e=>{
  e.preventDefault()
  $('loginButton').disabled=true
  try{
    await api(kit?'activate':'login',{...kit,challenge,password:$('password').value,code:$('otp').value})
    mode(false)
    await openDesk()
  }catch(err){$('authError').textContent=err.message;$('otp').value=''}
  finally{$('loginButton').disabled=false}
}
$('logout').onclick=async()=>{
  lock()
  try{await api('logout')}catch{$('authError').textContent='Sign-out could not be verified. Close this browser and clear site data.'}
}
function show(...children){
  $('panelBody').replaceChildren(...children)
  if(!$('panel').open)$('panel').showModal()
  $('panel').scrollTop=0
}
$('close').onclick=()=>$('panel').close()
$('panel').onclose=()=>$('panelBody').replaceChildren()
function portrait(m){
  const img=node('img');img.src='data:image/webp;base64,'+m.portrait;img.alt=m.name
  return img
}
function dossier(i){
  const m=team[i]
  show(portrait(m),node('small','FICTIONAL PROFILE  /  '+m.age),node('h2',m.name),node('b',m.role+' · '+handles(m).map(a=>'@'+a).join(' / ')),
    node('p',m.quote),node('h3','Background'),node('p',m.bio),node('h3','Responsibilities'),node('p',m.focus),
    node('h3',m.scenario),node('p',m.example),node('h3','Deliverable'),node('p',m.handoff),node('p',m.voice,'note'))
  const instructions=node('details')
  instructions.append(node('summary','Role instructions sent with a brief'),node('p',m.instructions))
  $('panelBody').append(instructions)
  if(i===0){
    const player=node('audio');player.src='data:audio/mpeg;base64,'+audio;player.controls=true
    $('panelBody').append(node('h3','Sample briefing'),player)
  }
  $('panelBody').append(button('Assign a brief',()=>compose([i]),'primary'))
}
function handles(m){
  const short=m.alias.slice(0, [1,2].includes(team.indexOf(m)) ? 4 : 3)
  return [...new Set([m.alias,short])]
}
$('mentions').onsubmit=e=>{
  e.preventDefault()
  const names=$('names').value.toLowerCase().trim().split(/[\s,]+/).filter(Boolean)
  const ids=new Set(names.map(n=>team.findIndex(m=>handles(m).includes(n.replace(/^@/,'')))))
  if(ids.has(-1)||ids.size>3){
    $('aliasNote').textContent='Choose up to three. '+team.map(m=>handles(m).map(x=>'@'+x).join(' / ')).join(' · ')
    return
  }
  selected.clear()
  ids.forEach(i=>selected.add(i))
  $('names').value=''
  $('aliasNote').textContent=ids.size?'Assigned for your next brief. Nothing sent.':''
  drawTeam()
}
$('download').onclick=()=>{
  const link=node('a')
  link.href='data:application/zip;base64,'+portable
  link.download='LInfini-Team.zip'
  link.click()
}
function drawTeam(){
  $('team').replaceChildren()
  team.forEach((m,i)=>{
    const card=node('article',null,'person'),face=button('',()=>dossier(i),'face')
    face.append(portrait(m));face.setAttribute('aria-label','View '+m.name)
    const label=node('label'),check=node('input'),info=node('span')
    check.type='checkbox';check.checked=selected.has(i)
    check.onchange=()=>{
      if(check.checked&&selected.size===3){check.checked=false;$('count').textContent='3 selected · maximum';return}
      check.checked?selected.add(i):selected.delete(i)
      updateCount()
    }
    info.append(node('strong',m.name),document.createTextNode(m.role),node('div','@'+m.alias,'handle'))
    if(!i)info.append(node('q',m.quote))
    label.append(check,info);card.append(face,label);$('team').append(card)
  })
  updateCount()
}
function updateCount(){
  $('count').textContent=selected.size?selected.size+' selected':'7 members'
}
function compose(ids=[...selected],prior=null){
  show($('compose').content.cloneNode(true))
  $('panelBody').querySelector('h2').textContent=prior?'Review assignment':'New assignment'
  if(prior){
    $('project').value=prior.project
    $('brief').value=('Review this earlier response. Identify errors and propose improvements.\n\n'+prior.brief+'\n\nPrior response:\n'+prior.result)
  }
  const options=team.map((m,i)=>{
    const row=node('label'),check=node('input'),provider=node('select')
    check.type='checkbox';check.checked=ids.includes(i)
    provider.setAttribute('aria-label','Provider for '+m.name)
    for(const key of ['OpenAI','Claude']){
      const opt=new Option(key+' · '+(models[key]||'offline'),key)
      opt.disabled=!models[key];provider.add(opt)
    }
    if(prior)provider.value=prior.provider==='OpenAI'?'Claude':'OpenAI'
    provider.disabled=!check.checked
    check.onchange=()=>{
      if(options.filter(o=>o.check.checked).length>3)check.checked=false
      provider.disabled=!check.checked
      tally()
    }
    provider.onchange=tally
    row.append(check,document.createTextNode(m.name),provider)
    const info=node('details')
    info.append(node('summary','View role instructions'),node('p',m.instructions))
    $('pick').append(row,info)
    return {check,provider,member:i}
  })
  function choices(){return options.filter(o=>o.check.checked).map(o=>({member:o.member,provider:o.provider.value,model:models[o.provider.value]}))}
  function tally(){
    $('approve').checked=false
    const list=choices()
    $('send').textContent='Dispatch ('+list.length+')'
    $('sendError').textContent=list.some(o=>!o.model)?'Provider offline. Choose another or copy the brief.':''
  }
  tally()
  $('assignment').oninput=event=>{if(event.target!==$('approve'))$('approve').checked=false}
  $('copy').onclick=async()=>{
    const content=[$('project').value,...choices().map(o=>team[o.member].role+': '+team[o.member].focus),$('brief').value].join('\n\n')
    try{await navigator.clipboard.writeText(content);$('copy').textContent='Copied'}
    catch{$('sendError').textContent='Clipboard unavailable. Select your brief to copy it.'}
  }
  $('assignment').onsubmit=async e=>{
    e.preventDefault()
    const list=choices(),project=$('project').value.trim(),brief=$('brief').value.trim()
    if(!project||!brief||brief.length>16000||!list.length||list.length>3||list.some(o=>!o.model)){
      $('sendError').textContent='Enter a project and a brief up to 16,000 characters. Choose 1–3 available assignments.';return
    }
    $('send').disabled=true
    const calls=list.map(o=>api('run',{...o,id:crypto.randomUUID(),project,brief,confirm:true}))
    $('panel').close();selected.clear();drawTeam()
    $('notice').textContent='Submitting assignments…'
    const results=await Promise.allSettled(calls)
    if(!team.length)return
    const failed=results.find(r=>r.status==='rejected')
    $('notice').textContent=failed?'Check assignments before retrying. '+failed.reason.message:''
    await refresh()
  }
}
$('new').onclick=()=>compose()
function details(job){
  const m=team[job.member]
  const actions=node('div',null,'actions')
  if(job.status==='Complete')actions.append(button('Review with '+(job.provider==='Claude'?'OpenAI':'Claude'),()=>compose([job.member],job),'primary'))
  actions.append(button('Copy handoff',async e=>{
    try{await navigator.clipboard.writeText([job.project,job.brief,job.result].join('\n\n'));e.target.textContent='Copied'}
    catch{e.target.textContent='Select text to copy'}
  }))
  actions.append(button('Delete',async()=>{
    if(!confirm('Permanently delete this assignment and its reply?'))return
    try{await api('remove',{id:job.id});$('panel').close();await refresh()}catch(e){alert(e.message)}
  }))
  show(node('small',m.name+' / '+job.model),node('h2',job.project),node('p',job.brief),node('h3',statusLabel(job)),
    node('p',job.result||'No reply recorded yet. Reopen to see updates.'),actions)
}
function statusLabel(job){return job.status==='Running'&&Date.now()-job.created>90000?'Unconfirmed':job.status}
async function refresh(){
  if(refreshing||!team.length)return
  refreshing=true
  try{
    const {jobs}=await api('jobs')
    if(!team.length)return
    const area=$('jobs');area.replaceChildren()
    if(!jobs.length){
      const box=node('div',null,'empty')
      box.append(node('div','✦','star'),node('h3','Ready for a brief'),node('p','Choose your team and send the same question to different models.'),button('Create assignment',()=>compose(),'primary'))
      area.append(box)
    }
    jobs.forEach(job=>{
      const card=node('article',null,'job'),line=node('div',null,'line')
      line.append(node('b',team[job.member].name),node('span',statusLabel(job),'tag '+job.status))
      card.append(line,node('h3',job.project),node('div',job.model+' · '+new Date(job.created).toLocaleString(),'meta'),button('View assignment →',()=>details(job)))
      area.append(card)
    })
  }catch(e){$('notice').textContent=e.message}finally{refreshing=false}
}
$('refresh').onclick=refresh
async function openDesk(){
  const data=await api('open')
  team=data.roster;portable=data.portable;models=data.models;audio=data.audio;until=data.until
  $('gate').hidden=true;$('desk').hidden=false;$('logout').hidden=false;$('notice').textContent=''
  $('providers').replaceChildren(...Object.entries(models).map(([k,v])=>node('span',k+' · '+(v||'offline'),'tag'+(v?' on':''))))
  drawTeam()
  timer=setInterval(()=>{if(Date.now()>=until)lock();else if(!document.hidden)refresh()},10000)
  await refresh()
}
window.addEventListener('pagehide',lock)
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&team.length&&Date.now()>=until)lock()})
openDesk().catch(e=>{lock();if(!e.message.startsWith('Sign in'))$('authError').textContent=e.message})
