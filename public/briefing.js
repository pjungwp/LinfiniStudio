// Parse choices as display data only. No model output is executable.
export function questions(result=''){
  const lines=result.split(/\r?\n/).map(s=>s.replace(/[*_]{2}/g,'').replace(/^\s*(?:#+|[-•])\s+/,'').trim()).filter(Boolean)
  const found=[]
  for(let i=0;i<lines.length;i++){
    const line=lines[i]
    const prompt=line.match(/^(?:decision(?: required| needed)?|approval(?: required| needed)?|permission(?: required| needed)?|options?)\s*:\s*(.*)$/i)
    const request=/^(?:should (?:we|I)|would you (?:like|prefer)|do you (?:approve|want|prefer)|may I|can I|which (?:one|option)|please (?:choose|approve|confirm))\b/i.test(line)
    if(!prompt&&!request)continue
    let question=prompt?prompt[1]:line
    const inline=/^options?:/i.test(line)
    const choices=inline?question:lines[i+1]?.match(/^options?\s*:\s*(.*)/i)?.[1]
    if(inline)question='Which option do you prefer?'
    if(!inline&&choices!=null)i++
    let options=choices?choices.split('|').map(x=>x.trim()).filter(Boolean):[]
    if(!options.length){
      while(i+1<lines.length&&/^(?:option\s+)?(?:[a-z]|\d+)[.):]\s+/i.test(lines[i+1]))options.push(lines[++i])
    }
    if(!options.length&&/^(?:would you prefer|do you prefer|would you like)\b/i.test(question)){
      const pair=question.replace(/^(?:would you like|would you prefer|do you prefer)\s+/i,'').replace(/\?$/,'').split(/ or /i)
      if(pair.length===2)options=pair
    }
    if(!options.length&&!inline&&!/^which\b/i.test(question))options=['Approve','Decline']
    if(question&&options.length>1)found.push({question,options})
  }
  return found
}
export function report(index,jobs,status){
  const own=jobs.filter(j=>j.member===index)
  const pending=jobs.flatMap(job=>questions(job.result).map((item,i)=>({...item,job,i}))).filter(x=>!x.job.answers?.[x.i])
  const decisions=pending.filter(x=>x.job.member===index)
  const count=(list,label)=>list.filter(j=>status(j)===label).length
  let line
  if(index===0){
    const counts=['Complete','Running','Failed','Unconfirmed'].map(s=>[count(jobs,s),s.toLowerCase()]).filter(([n])=>n).map(x=>x.join(' '))
    line=jobs.length?'On the board, '+counts.join(', ')+'.':'The board is clear.'
    line+=' '+(pending.length?pending.length+' decision'+(pending.length===1?' needs':'s need')+' your attention.':'No decisions pending.')
  }else if(!own.length)line='I have no assignments on the board.'
  else{
    const latest=own[0]
    const label=status(latest)
    line={Running:'My latest assignment is still running.',Failed:'My latest assignment failed to return a complete reply.',Unconfirmed:'I can’t confirm whether my latest assignment finished.'}[label]
    if(!line){
      const first=latest.result.replace(/[*#\x60]/g,'').trim().split(/\n/)[0].split(/(?<=[.!?])\s+/)[0]
      line=first.length>=12&&first.length<=170?first:'My latest response is ready for review.'
    }
  }
  return {line,own,decisions}
}
export function withAnswers(job){
  return [job.result,...Object.values(job.answers||{}).map(a=>'Producer decision — '+a.question+' → '+a.choice)].join('\n\n')
}

export const cast=[
  ['Soft southern English, mature and wry','ballad','vesper'],
  ['Light Pacific Northwest American, low and relaxed','cedar','meridian'],
  ['Light Indian English from Mumbai, crisp and bright','shimmer','aabha'],
  ['Subtle French inflection in English, expressive','coral','halo'],
  ['Light Nigerian English from Lagos, warm and direct','sage','marin'],
  ['Speak English with a clearly audible, natural Seoul Korean accent. Keep Korean vowel sounds and sentence rhythm throughout, warm and patient','marin','noeul'],
  ['Subtle Spanish inflection in English, reflective','ash','stone']
]
const quiet=[
  ['All quiet at the studio.','Nothing new to report.','A remarkably quiet board.','No changes since we last met.','The studio has no fresh news.'],
  ['No engineering changes to report.','Nothing new from engineering.','No fresh work on my side.','My engineering queue is unchanged.','No new technical updates.'],
  ['No fresh test results.','Nothing new from QA.','No new checks to report.','My testing queue is unchanged.','No updates on the testing front.'],
  ['No new design updates.','Nothing fresh on the canvas.','No changes from design.','My design queue is quiet.','Nothing new on the interface.'],
  ['Nothing new from my desk.','No fresh privacy reviews.','No new equity or privacy updates.','My review queue is unchanged.','No new findings to share.'],
  ['No new teaching updates.','Nothing fresh from education.','My education queue is quiet.','No new learning reviews.','No teaching changes to report.'],
  ['No new research updates.','No fresh findings to share.','My research queue is unchanged.','Nothing new on methods.','No new evidence to report.']
]
const cues={
  opening:['Let’s begin.','Here’s the studio report.','A quick look at the board.','Shall we begin?','Straight to business.'],
  update:['Here’s my update.','A quick note from me.','Here’s where things stand.','One item from my desk.','Here’s the latest.'],
  decision:['Your call on this one.','I need your direction.','I have a decision for you.','Over to you for a choice.','Could you weigh in here?']
}
export function phrases(member,kind){
  return kind==='quiet'?quiet[member]:Object.hasOwn(cues,kind)?cues[kind]:null
}
export function turn(index,jobs,status,seen){
  const data=report(index,jobs,status)
  const records=index?data.own:jobs
  const stamp=JSON.stringify(records.map(j=>[j.id,status(j),j.answers]))
  const quiet=!records.length||stamp===seen
  const kind=data.decisions.length?'decision':quiet?'quiet':index?'update':'opening'
  const pool=phrases(index,kind)
  const variant=Math.floor(Math.random()*pool.length)
  const cue=pool[variant]
  if(kind==='quiet'&&index)data.line=cue
  return {...data,stamp,kind,variant,cue}
}

export const evelynSample='Good morning, Dr. Lin. I’d let the students try the conversation twice, then ask what they changed the second time.'
export const evelynModels=['gpt-live-1.1','gpt-live-1.2']
