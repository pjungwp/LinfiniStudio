import {turn,withAnswers,cast,evelynSample,evelynModels} from './briefing.js'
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
  seen.clear()
  $('record').checked=$('readReport').checked=false
  stopMeeting()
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
  if(call?.audition)hangup()
  $('panelBody').replaceChildren(...children)
  if(!$('panel').open)$('panel').showModal()
  $('panel').scrollTop=0
}
$('close').onclick=()=>$('panel').close()
$('panel').onclose=()=>{
  if(call?.audition)hangup()
  $('panelBody').replaceChildren()
}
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
  if(i===5)voiceComparison()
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
    $('brief').value=('Review this earlier response. Identify errors and propose improvements.\n\n'+prior.brief+'\n\nPrior response:\n'+withAnswers(prior))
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
    try{await navigator.clipboard.writeText([job.project,job.brief,withAnswers(job)].join('\n\n'));e.target.textContent='Copied'}
    catch{e.target.textContent='Select text to copy'}
  }))
  actions.append(button('Delete',async()=>{
    if(!confirm('Permanently delete this assignment and its reply?'))return
    try{await api('remove',{id:job.id});$('panel').close();await refresh()}catch(e){alert(e.message)}
  }))
  show(node('small',m.name+' / '+job.model),node('h2',job.project),node('p',job.brief),node('h3',statusLabel(job)),
    node('p',withAnswers(job)||'No reply recorded yet. Reopen to see updates.'),actions)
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
  team=data.roster; scope=data.scope; $("scope").value=scope;portable=data.portable;models=data.models;audio=data.audio;until=data.until
  $('gate').hidden=true;$('desk').hidden=false;$('logout').hidden=false;$('notice').textContent=''
  $('providers').replaceChildren(...Object.entries(models).map(([k,v])=>node('span',k+' · '+(v||'offline'),'tag'+(v?' on':''))))
  drawTeam()
  timer=setInterval(()=>{if(Date.now()>=until)lock();else if(!document.hidden)refresh()},10000)
  await refresh()
}
window.addEventListener('pagehide',lock)
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&team.length&&Date.now()>=until)lock()})
queueMicrotask(()=>openDesk().catch(e=>{lock();if(!e.message.startsWith('Sign in'))$('authError').textContent=e.message}))

// A briefing uses one board snapshot, so changes never reorder an active turn.
const meeting=$('meeting'),seen=new Map(),meetingTurns=new Map(),player=new Audio()
let scope='off',snapshot=[],current=0,slide,advance,paused=false,muted=false,revision=0,call
function interrupt(){
  revision++
  clearTimeout(advance)
  player.onended=player.onerror=null
  player.pause()
  player.removeAttribute('src')
}
function hangup(){
  if(call){
    clearTimeout(call.limit)
    call.stream?.getTracks().forEach(t=>t.stop())
    call.context?.close()
    call.peer?.close()
    if(call.audition){
      call.button.textContent='Play sample · paid'
      call.select.disabled=false
      call.scope.disabled=false
    }
    call.output.srcObject=null
    call=null
  }
  $('soundNote').textContent=''
  voiceControls()
}
function stopMeeting(){
  interrupt()
  hangup()
  meeting.close()
  meetingTurns.clear()
  snapshot=[];slide=null
  for(const id of ['speaker','speakers','bullets','choices','accent'])$(id).replaceChildren()
  $('step').textContent=''
}
meeting.oncancel=e=>{e.preventDefault();stopMeeting()}
$('endMeeting').onclick=stopMeeting
$('startMeeting').onclick=async()=>{
  $('startMeeting').disabled=true
  try{
    const {jobs}=await api('jobs')
    if(!team.length)return
    snapshot=jobs
    meeting.showModal()
    showTurn(0)
  }catch(e){$('notice').textContent=e.message}
  finally{$('startMeeting').disabled=false}
}
function pauseTurn(){
  paused=true
  clearTimeout(advance)
  player.pause()
  $('pause').textContent='Resume'
}
function schedule(){
  if(paused||current===team.length-1||!meeting.open)return
  clearTimeout(advance)
  advance=setTimeout(()=>showTurn(current+1),Math.max(5000,slide.line.split(/\s+/).length*430))
}
function voiceControls(){
  $('talk').hidden=scope==='off'||scope==='alex'&&current!==0
  $('talk').textContent=call?'End call':'Talk · paid'
  $('narrate').textContent=muted?'Unmute briefing':'Mute briefing'
}
async function playCue(){
  interrupt()
  const token=revision
  if(muted||!slide||call)return schedule()
  $('soundNote').textContent='Checking saved audio…'
  const {kind,variant,line}=slide
  const narrate=$('readReport').checked&&(kind!=='quiet'||current===0)
  try{
    const clip=await api('clip',{member:current,kind,variant,confirm:$('record').checked})
    if(token!==revision)return
    const play=async(audio,label,done)=>{
      if(token!==revision)return
      player.src='data:audio/mpeg;base64,'+audio
      $('soundNote').textContent=label
      player.onended=done
      player.onerror=()=>{$('soundNote').textContent='Clip unavailable';schedule()}
      await player.play()
    }
    const summary=async()=>{
      if(token!==revision)return
      if(!narrate)return schedule()
      $('soundNote').textContent='Preparing AI narration…'
      try{
        const response=await api('narrate',{member:current,summary:line,confirm:true})
        await play(response.audio,'AI voice · temporary report',schedule)
      }catch(e){
        if(token===revision){$('soundNote').textContent=e.message;schedule()}
      }
    }
    if(clip.audio)await play(clip.audio,'AI voice · saved cue',summary)
    else{
      $('soundNote').textContent='Text only · cue not yet recorded'
      await summary()
    }
  }catch(e){
    if(token!==revision)return
    $('soundNote').textContent=e.name==='NotAllowedError'?'Tap the speaker portrait to replay.':e.message
    schedule()
  }
}
function decisionCard({question,options,job,i}){
  const box=node('section',null,'decision')
  const pick=node('select')
  pick.setAttribute('aria-label',question)
  pick.add(new Option('Select an answer…',''))
  options.forEach(x=>pick.add(new Option(x,x)))
  const note=node('div','Records your choice only. No action runs.','meta')
  const save=button('Save choice',async()=>{
    if(!pick.value)return
    save.disabled=true;pick.disabled=true
    try{
      const result=await api('decide',{id:job.id,index:i,question,choice:pick.value})
      job.answers=result.answers
      if(!meeting.open||!box.isConnected)return
      box.replaceChildren(node('strong','Saved · '+pick.value))
      if(!$('choices').querySelector('select')){
        $('next').textContent=current===team.length-1?'Finish':'Next →'
        $('pause').disabled=false
      }
      renderNotes()
      refresh()
    }catch(e){note.textContent=e.message;save.disabled=false;pick.disabled=false}
  },'primary')
  save.disabled=true
  pick.onchange=()=>{save.disabled=!pick.value}
  box.append(node('small',job.project),node('h3',question),pick,save,note)
  return box
}
function renderNotes(){
  const notes=$('bullets')
  notes.replaceChildren()
  const rows=current?slide.own:snapshot
  $('notes').hidden=!rows.length
  for(const job of rows){
    const list=node('ul')
    const lines=(current||!job.member?withAnswers(job):'').split(/\n+/).filter(Boolean)
    for(const s of [job.brief,...lines])list.append(node('li',s.replace(/^\s*[-•*]\s+/,'')))
    notes.append(node('h3',job.project+' · '+statusLabel(job)),node('div',team[job.member].name+' · '+new Date(job.created).toLocaleString(),'meta'),list)
  }
}
function showTurn(i){
  interrupt();hangup()
  current=i
  const member=team[i]
  slide=turn(i,snapshot,statusLabel,seen.get(i))
  if(!seen.has(i)||!meetingTurns.has(i))meetingTurns.set(i,slide)
  else if(!slide.decisions.length&&!meetingTurns.get(i).decisions.length)slide=meetingTurns.get(i)
  seen.set(i,slide.stamp)
  const needs=slide.decisions.length>0
  paused=needs
  $('step').textContent='STAFF BRIEFING   /   0'+(i+1)+' OF 0'+team.length
  $('speakers').replaceChildren(...team.map((m,j)=>{
    const tab=button('',()=>showTurn(j))
    if(i===j)tab.onclick=()=>{if(!call)playCue()}
    tab.title=m.name
    tab.setAttribute('aria-current',String(i===j))
    tab.append(portrait(m))
    return tab
  }))
  const text=node('div')
  text.append(node('small',member.role),node('h2',member.name))
  if(i&&slide.own.length)text.append(node('div',slide.own[0].project,'meta'))
  text.append(node('p',slide.line))
  $('speaker').replaceChildren(portrait(member),text)
  $('choices').replaceChildren(...slide.decisions.map(decisionCard))
  $('notes').open=false
  $('settings').open=false
  renderNotes()
  $('back').disabled=!i
  $('pause').disabled=needs
  $('pause').textContent=paused?'Resume':'Pause'
  $('next').textContent=needs?'Decide later':i===team.length-1?'Finish':'Next →'
  $('accent').textContent=cast[i][0]+' · “'+slide.cue+'”'+(i===5?' · Live chat uses Noeul on '+evelynModel()+'. Recorded summaries use Marin.':'')
  voiceControls()
  meeting.scrollTop=0
  playCue()
}
$('next').onclick=()=>current===team.length-1?stopMeeting():showTurn(current+1)
$('back').onclick=()=>showTurn(current-1)
$('pause').onclick=()=>{
  if(!paused)return pauseTurn()
  hangup()
  $('notes').open=$('settings').open=false
  paused=false;$('pause').textContent='Pause'
  if(player.src&&!player.ended&&!muted)player.play().catch(schedule)
  else schedule()
}
for(const id of ['settings','notes'])$(id).ontoggle=()=>{if($(id).open)pauseTurn()}
for(const id of ['record','readReport'])$(id).onchange=()=>{
  if(call)return
  if($(id).checked){muted=false;voiceControls();playCue()}
  else interrupt()
}
$('narrate').onclick=()=>{
  muted=!muted;voiceControls();$('soundNote').textContent=''
  if(!call)playCue()
}
$('scope').onchange=async()=>{
  hangup();pauseTurn()
  $('scope').disabled=true
  try{scope=(await api('scope',{scope:$('scope').value})).scope}
  catch(e){$('scope').value=scope;$('soundNote').textContent=e.message}
  finally{$('scope').disabled=false;voiceControls()}
}
function evelynModel(){
  const choice=localStorage.getItem('studio-evelyn-live')
  return evelynModels.includes(choice)?choice:'gpt-live-1.2'
}
function voiceComparison(){
  const select=node('select'),mode=$('scope').cloneNode(true),status=node('p','','meta')
  select.setAttribute('aria-label','Evelyn live model')
  mode.id='sampleScope'
  mode.setAttribute('aria-label','Live chat access')
  mode.value=scope
  status.setAttribute('role','status')
  for(const id of evelynModels)select.add(new Option(id.replace('gpt-live-','GPT-Live '),id))
  select.value=evelynModel()
  select.onchange=()=>{localStorage.setItem('studio-evelyn-live',select.value);status.textContent='Saved for Evelyn’s live calls on this device.'}
  const play=button('Play sample · paid',()=>startVoice({select,button:play,status,scope:mode}),'primary')
  play.disabled=scope!=='all'
  mode.onchange=async()=>{
    mode.disabled=play.disabled=true
    $('scope').value=mode.value
    await $('scope').onchange()
    mode.value=scope
    mode.disabled=false
    play.disabled=scope!=='all'
    status.textContent=scope==='all'?'Ready to audition.':'All team access is required for Evelyn.'
  }
  const controls=node('div',null,'actions')
  controls.append(play)
  $('panelBody').append(node('h3','Evelyn · Noeul voice test'),node('p','“'+evelynSample+'”'),
    node('p','Select All team to allow live access. The sample uses silent input, no microphone or project data. The model selection also applies to Evelyn’s live calls on this device.','meta'),
    node('label','Live chat access'),mode,node('label','Live model'),select,controls,status)
}
$('talk').onclick=()=>startVoice()
async function startVoice(audition){
  if(call){hangup();if(audition)audition.status.textContent='Stopped.';return}
  const member=audition?5:current
  const model=member===5?evelynModel():'gpt-live-1.2'
  if(!audition){pauseTurn();interrupt()}
  const question=audition?'Play a paid Noeul sample on '+model+' for up to 20 seconds? Your microphone stays off.':'Start a paid AI call with '+team[member].name+'? OpenAI receives your microphone and the displayed summary. No private records.'
  if(!confirm(question))return
  const output=new Audio(),status=audition?.status||$('soundNote')
  const active=call={output,audition:!!audition,...audition}
  if(audition){
    audition.button.textContent='Stop sample'
    audition.select.disabled=audition.scope.disabled=true
  }
  voiceControls()
  status.textContent='Connecting…'
  function end(message){
    if(call===active){hangup();status.textContent=message}
  }
  active.limit=setTimeout(()=>end(audition?'Sample session ended.':'Call ended.'),Math.min(audition?20000:180000,until-Date.now()))
  try{
    let stream
    if(audition){
      const ctx=active.context=new AudioContext()
      const silent=ctx.createMediaStreamDestination()
      const source=ctx.createConstantSource()
      source.offset.value=0
      source.connect(silent)
      source.start()
      stream=silent.stream
      await ctx.resume()
    }else stream=await navigator.mediaDevices.getUserMedia({audio:true})
    if(call!==active){stream.getTracks().forEach(t=>t.stop());return}
    active.stream=stream
    const peer=active.peer=new RTCPeerConnection()
    peer.ontrack=e=>{
      if(call!==active)return
      active.output.srcObject=new MediaStream([e.track])
      active.output.play().catch(()=>end('Audio playback blocked.'))
    }
    peer.onconnectionstatechange=()=>{
      if(call!==active)return
      if(peer.connectionState==='connected')status.textContent=audition?'Noeul · '+model+' · microphone off':'Live AI · microphone on'
      if(['failed','closed','disconnected'].includes(peer.connectionState))end('Call disconnected.')
    }
    stream.getTracks().forEach(t=>peer.addTrack(t,stream))
    peer.createDataChannel('oai-events').onmessage=e=>{
      const event=JSON.parse(e.data)
      if(event.type==='error')end('Voice session ended.')
    }
    await peer.setLocalDescription(await peer.createOffer())
    if(peer.iceGatheringState!=='complete')await new Promise(resolve=>{
      const done=()=>{clearTimeout(timeout);peer.onicegatheringstatechange=null;resolve()}
      const timeout=setTimeout(done,3000)
      peer.onicegatheringstatechange=()=>{if(peer.iceGatheringState==='complete')done()}
    })
    if(call!==active)return
    const {sdp}=await api('live',{member,model,audition:!!audition,confirm:true,sdp:peer.localDescription.sdp,summary:audition?undefined:slide.line})
    if(call===active)await peer.setRemoteDescription({type:'answer',sdp})
  }catch(e){end(e.message||'Microphone unavailable.')}
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&call?.audition)hangup()
  if(document.hidden&&meeting.open){hangup();pauseTurn()}
})
