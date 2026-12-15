'use strict'
const $ = (q,root=document)=>root.querySelector(q)
const $$ = (q,root=document)=>Array.from(root.querySelectorAll(q))
const clamp = (t,lo,hi)=>Math.max(lo,Math.min(hi,t))
const mmss = t=>Math.floor(t/60)+':'+String(Math.floor(t)%60).padStart(2,'0')
const icon = (button,id,label)=>{
  $('use',button).setAttribute('href','#'+id)
  button.setAttribute('aria-label',label)
}
const pressed = (all,target)=>all.forEach(x=>x.setAttribute('aria-pressed',x===target))
const safePlay = el=>el.play().catch(()=>{})
// Keep lazy-loaded simulation media on the same revision as this script.
const mediaRevision = new URL(document.currentScript.src).search
const replayAsset = (folder,id,ext)=>`media/${folder}/${id}.${ext}${mediaRevision}`

const nav=$('#nav'), menu=$('.hamburger')
function showMenu(open){
  nav.classList.toggle('open',open)
  menu.setAttribute('aria-expanded',open)
  icon(menu,open?'close':'menu',open?'Close navigation':'Open navigation')
}
menu.onclick=()=>showMenu(!nav.classList.contains('open'))
document.addEventListener('click',e=>{if(!menu.contains(e.target)) showMenu(false)})
document.addEventListener('keydown',e=>{if(e.key==='Escape') showMenu(false)})
const links=$$('a',nav)
const areas=links.map(a=>$(a.hash))
function onScroll(){
  document.body.classList.toggle('scrolled',scrollY>28)
  let active=areas.findLastIndex(s=>s.getBoundingClientRect().top<innerHeight*.33)
  if(innerHeight+scrollY>=document.documentElement.scrollHeight-12) active=links.length-1
  links.forEach((a,i)=>{if(i===active)a.setAttribute('aria-current','location')
    else a.removeAttribute('aria-current')})
}
addEventListener('scroll',onScroll,{passive:true})
addEventListener('resize',onScroll)
onScroll()

const film=$('#movie'), hero=$('#hero-video'), method=$('#method-video'), sim=$('#sim')
const openDialog=d=>{
  $$('video').forEach(v=>v.pause())
  d.showModal()
}
$$('dialog').forEach(d=>{
  $('.close',d).onclick=()=>d.close()
  d.addEventListener('click',e=>{
    if(e.target!==d)return
    const r=d.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()
  })
})
$('#abstract-open').onclick=()=>openDialog($('#abstract'))
$('#film-open').onclick=e=>{
  if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return
  e.preventDefault()
  openDialog($('#project'))
  film.src=e.currentTarget.href
  safePlay(film)
}
$('#project').onclose=()=>{film.pause();film.removeAttribute('src');film.load()}
const overview=$$('.hero-phases button')
const heroPlay=$('#hero-play')
const connect=v=>{if(!v.hasAttribute('src'))v.src=v.dataset.src}
function updateHero(){
  icon(heroPlay,hero.paused?'play':'pause',hero.paused?'Play grasp transition':'Pause grasp transition')
  pressed(overview,overview[hero.currentTime>=5.12?2:hero.currentTime>=1.34?1:0])
}
heroPlay.onclick=()=>{
  connect(hero)
  if(!hero.paused)return hero.pause()
  if(hero.ended||hero.currentTime>6.5)hero.currentTime=0
  safePlay(hero)
}
overview.forEach(b=>b.onclick=()=>{
  connect(hero)
  hero.pause()
  hero.currentTime=+b.dataset.hero
  pressed(overview,b)
})
for(const k of ['play','pause','timeupdate','ended'])hero.addEventListener(k,updateHero)
const chapters=$$('#chapters button')
const notes=[
  'The ulnar side is the little-finger side of the hand. In an Ulnar Storage Grasp (USG), three fingers press the object into this part of the palm.',
  'A tactile encoder pools 590 simulated sensing points across the palm and 15 finger segments. In this replay, each finger changes color with its peak contact force.',
  'A teacher learns to transfer the object into the palm from 1,620 grasps across 180 training objects. We fine-tune it separately for each downstream task.',
  'Each student learns from a task teacher using online DAgger. It combines RGB-D, touch, joint and action history, and a shape prior to control the wrist and hand.',
  'In simulation, the thumb and index finger lift the apple and release it into a box. The other three fingers keep the first object in the palm.'
]
let lastChapter=-1
function markChapter(t){
  const i=clamp(Math.floor((t+.001)/7.2),0,4)
  if(lastChapter===i)return
  lastChapter=i
  const node=chapters[i],parent=node.parentNode
  pressed(chapters,node)
  $('#method-note').textContent=notes[i]
  if(parent.scrollWidth>parent.clientWidth)parent.scrollLeft=node.offsetLeft-parent.offsetLeft-15
}
method.src=method.dataset.src
method.ontimeupdate=()=>markChapter(method.currentTime)
chapters.forEach(b=>b.onclick=()=>{
  const t=+b.dataset.at
  method.currentTime=t
  markChapter(t)
  safePlay(method)
})

// Both players show one 60 Hz physics sample per 30 fps video frame.
function transferPlayer(video, prefix, readFrame){
  const box=video.parentElement
  box.append($('#transfer-ui').content.cloneNode(true))
  const control=$('.transfer-toggle',box), slider=$('input',box)
  const speed=$('.transfer-speed',box), error=$('.playback-error',box)
  const ends=$$('[data-seek]',box)
  control.id=prefix+'-play'
  let requested=null, loop=0, rate=1
  function display(time=video.currentTime){
    const ratio=requested??(video.duration?time/video.duration:0)
    slider.value=Math.round(1000*ratio)
    slider.style.setProperty('--progress',(100*ratio)+'%')
    slider.setAttribute('aria-valuetext',ratio===0?'Initial grasp':ratio>=.999?'USG':Math.round(ratio*100)+'%')
    ends[0].classList.toggle('at-point',ratio<.01)
    ends[1].classList.toggle('at-point',ratio>.99)
    if(readFrame)readFrame(Math.floor(time*30+.0001))
  }
  function update(){
    const done=video.ended||video.paused&&+slider.value===1000
    const label=done?'Replay':video.paused?'Play':'Pause'
    icon(control,label.toLowerCase(),label+' grasp to USG')
    $('span',control).textContent=label
  }
  // Track the decoded frame, including when playback is slower than real time.
  const frameSync=!!video.requestVideoFrameCallback
  function cancelLoop(){
    if(!loop)return
    if(frameSync)video.cancelVideoFrameCallback(loop)
    else cancelAnimationFrame(loop)
    loop=0
  }
  function animate(_now,frame){
    display(frame?.mediaTime)
    if(!video.paused)loop=frameSync ? video.requestVideoFrameCallback(animate) : requestAnimationFrame(animate)
  }
  function start(){
    if(!video.paused){video.pause();return}
    error.hidden=true
    if(video.error)video.load()
    connect(video)
    if(video.ended||+slider.value===1000){requested=null;video.currentTime=0}
    video.playbackRate=rate
    safePlay(video)
  }
  function seek(fraction){
    video.pause()
    connect(video)
    if(video.readyState<1){
      if(requested===null)video.load()
      requested=fraction
    }else{
      requested=null
      video.currentTime=fraction*video.duration
    }
    display()
    update()
  }
  video.onloadedmetadata=()=>{
    if(requested!==null)seek(requested)
    video.playbackRate=rate
  }
  video.onplay=()=>{
    cancelLoop()
    animate()
    update()
  }
  video.onpause=video.onended=()=>{cancelLoop();display();update()}
  video.onseeked=()=>{display();update()}
  video.onerror=()=>{if(video.hasAttribute('src'))error.hidden=false}
  control.onclick=video.onclick=start
  slider.oninput=()=>seek(+slider.value/1000)
  ends.forEach(b=>b.onclick=()=>seek(+b.dataset.seek))
  speed.onclick=()=>{
    rate=rate===1 ? 2 : rate===2 ? 0.5 : 1
    video.playbackRate=rate
    speed.textContent=rate*.5+'×'
  }
  display()
  update()
  return {
    reset(){
      cancelLoop()
      video.pause()
      requested=null
      video.removeAttribute('src')
      video.load()
      error.hidden=true
      display()
      update()
    },
    start
  }
}
const pinch=$('#pinch-video')
const digits=['Thumb','Index','Middle','Ring','Little']
const fingerBars=(root)=>{
  root.innerHTML=digits.concat('Palm').map(d=>'<div class="bar"><span>'+d+'</span><span class="track"><i></i></span><output aria-live="off"></output></div>').join('')
  const bars=$$('.bar',root)
  return (values,limit)=>bars.forEach((b,i)=>{
    $('i',b).style.transform='scaleX('+clamp(values[i]/limit,0,1)+')'
    $('output',b).value=values[i].toFixed(2)+' N'
  })
}
const showPinchForce=fingerBars($('#pinch-bars'))
transferPlayer(pinch,'pinch',n=>showPinchForce(pinchForces[Math.min(n,pinchForces.length-1)],20))
const poseVideo=$('#pose-video')
const posePlayer=transferPlayer(poseVideo,'pose')
// Group equal geometries and order the recorded poses by the number of contacts.
const {poses,clips,lab}=TGUR
const byObject=new Map()
for(const p of poses){
  if(!byObject.has(p.object_id))byObject.set(p.object_id,[])
  byObject.get(p.object_id).push(p)
}
const isPair=(p,n)=>n<0||p.initial.includes(0)&&p.initial.includes(n)
const order=(group)=>group.slice().sort((a,b)=>a.fingers-b.fingers || Number(b.id)-Number(a.id))
const grouped=Array.from(byObject.values()).map(order).sort((a,b)=>{
  const n=g=>new Set(g.filter(p=>isPair(p,1)).map(p=>p.fingers)).size
  return n(b)-n(a) || +b[0].id- +a[0].id
})
const ordered=grouped.flat()
const contact=$('#contact')
let groupCount=0
const filtered=()=>ordered.filter(p=>isPair(p,+contact.value)&&(!groupCount||p.fingers===groupCount))
let page=0, set=filtered(), pos=0
const perPage=8, detail=$('#detail')
const views=$$('[data-mode]')
views.forEach(b=>b.onclick=()=>{
  const moving=b.dataset.mode==='motion'
  pressed(views,b)
  $('#atlas').hidden=moving
  $('#motion').hidden=!moving
  if(moving){pinch.pause();selectSim(activeSim,true)}
  else sim.pause()
})
function paintGallery(){
  const start=page*perPage
  $('#grids').innerHTML=set.slice(start,start+perPage).map((g,j)=>
    '<button data-card="'+(start+j)+'" aria-haspopup="dialog" aria-label="Play '+g.name+' from '+g.fingers+' fingers to USG"><span class="card-visual"><img loading="lazy" decoding="async" width="432" height="380" src="'+replayAsset('thumb',g.id,'webp')+'" alt=""><span class="card-play"><svg aria-hidden="true"><use href="#play"/></svg></span></span><span class="row">'+g.name+'<small>'+g.fingers+' fingers</small></span></button>'
  ).join('')
  $('#catalog-count').textContent=(start+1)+'–'+Math.min(start+perPage,set.length)+' of '+set.length+' grasps'
}
function changePage(step){
  const total=Math.ceil(set.length/perPage)
  page=(page+step+total)%total
  paintGallery()
  if($('#grids').getBoundingClientRect().top<0)$('#atlas .flexbar').scrollIntoView({block:'start'})
}
$('.atlas-footer .prev').onclick=()=>changePage(-1)
$('.atlas-footer .next').onclick=()=>changePage(1)
const filters=$$('#filters button')
filters.forEach(btn=>btn.onclick=()=>{
  pressed(filters,btn)
  groupCount=+btn.dataset.count
  set=filtered()
  page=0;paintGallery()
})
contact.onchange=()=>{set=filtered();page=0;paintGallery()}
function selectPinches(){
  if($('#atlas').hidden)views[0].click()
  contact.value='1'
  $('[data-count="2"]').click()
  $('#pinches').scrollIntoView({block:'start'})
}
$('#pinch-filter').onclick=()=>{
  if(location.hash==='#pinches')selectPinches()
  else location.hash='pinches'
}
addEventListener('hashchange',()=>{
  if(location.hash==='#pinches')selectPinches()
  if(location.hash==='#transition'){
    if($('#atlas').hidden)views[0].click()
    $('#transition').scrollIntoView()
  }
})
$('#shuffle').onclick=()=>{
  for(let i=set.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1))
    const x=set[i];set[i]=set[j];set[j]=x
  }
  page=0;paintGallery()
}
function showPose(index){
  pos=(index+set.length)%set.length
  const g=set[pos]
  posePlayer.reset()
  poseVideo.poster=replayAsset('grasps',g.id,'webp')
  poseVideo.dataset.src=replayAsset('transfers',g.id,'mp4')
  poseVideo.setAttribute('aria-label',g.name+' from a '+g.fingers+'-finger grasp to USG')
  $('#pose-name').textContent=g.name
  const same=order(byObject.get(g.object_id).filter(p=>set.includes(p)))
  $('#pose-caption').innerHTML='<b>Initial contact</b> &nbsp; '+g.initial.map(i=>digits[i]).join(', ')+
    (same.length>1?'<div>'+same.map(p=>'<button aria-pressed="'+(g===p)+'" data-card="'+set.indexOf(p)+'">'+(same.filter(o=>o.fingers===p.fingers).length>1?p.initial.map(k=>'TIMRL'[k]).join(''):p.fingers+' fingers')+'</button>' ).join('')+'</div>':'')
  $('#pose-count').textContent=(pos+1)+' / '+set.length
  if(!detail.open)openDialog(detail)
  posePlayer.start()
}
detail.onclose=()=>posePlayer.reset()
for(const el of [$('#grids'),$('#pose-caption')]) el.onclick=e=>{
  const b=e.target.closest('[data-card]')
  if(b)showPose(+b.dataset.card)
}
$('.prev',detail).onclick=()=>showPose(pos-1)
$('.next',detail).onclick=()=>showPose(pos+1)
detail.onkeydown=e=>{
  if(e.target.matches('input'))return
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault()
    showPose(pos+(e.key==='ArrowLeft'?-1:1))
  }
}
if(location.hash==='#pinches') selectPinches()
else paintGallery()

// Simulated peaks are kept separate from the sensor sums on the real hand.
let activeSim=0
$('#objects').innerHTML=clips.map((g,i)=>'<button data-clip="'+i+'"><img loading="lazy" src="'+replayAsset('sim',g.id,'webp')+'" alt=""><span>'+g.name+'</span></button>').join('')
const picks=$$('#objects button')
const showSimForce=fingerBars($('#sim-bars'))
function simReadings(t){
  const g=clips[activeSim]
  const n=clamp(Math.floor(30*t+.001),0,g.forces.length-1)
  const values=g.forces[n]
  $('#sim-stage').textContent=n>=g.events.stable?'Stable for one second':n>=g.events.free?'Thumb and index free':n>=g.events.support?'Palm support established':'Shifting the grasp'
  showSimForce(values,16)
}
function selectSim(i,play){
  activeSim=i
  const g=clips[i]
  sim.pause()
  sim.poster=replayAsset('sim',g.id,'webp')
  sim.src=replayAsset('sim',g.id,'mp4')
  $('#sim-name').textContent=g.name
  pressed(picks,picks[i])
  simReadings(0)
  if(play){
    const bounds=sim.getBoundingClientRect()
    if(bounds.top<68||bounds.bottom>innerHeight){
      sim.scrollIntoView({block:'start',behavior:'instant'})
    }
    safePlay(sim)
  }
}
picks.forEach((b,i)=>b.onclick=()=>selectSim(i,true))
let simFrame
function simLoop(){
  simReadings(sim.currentTime)
  if(!sim.paused)simFrame=requestAnimationFrame(simLoop)
}
sim.onplay=()=>{cancelAnimationFrame(simFrame);simLoop()}
sim.onpause=sim.onseeked=sim.onended=()=>simReadings(sim.currentTime)

// The camera is the playback clock. Phase alignment is baked into the tactile clip.
const cam=$('#cam'),touch=$('#touch'),seek=$('#seek'),startBtn=$('#cam-start'),labPlay=$('#lab-play')
const steps=$('#steps'), picker=$$('#demo-picker button')
const specs={
  book:{duration:46,marks:[1.6,6.5,12.5,20.5,43.5],labels:['Grasp','Shift','Store','Reach','Pull book'],note:'The cube stays in the palm while the thumb and index finger pull the book from the shelf.'},
  apple:{duration:13.2,marks:[1.5,4.5,7,9,10.8],labels:['Grasp','Shift','Store','Reach','Lift both'],note:'The hand holds the long object against the palm while lifting the apple. The placement shown in the method video is a separate simulation.'}
}
const channels=['palm','thumbIndex','otherFingers'],labels=['Palm','Thumb + index','Other fingers'],colors=['#ecae63','#a4cdf8','#a7a1da']
const graph=$('#graph'), canvas=$('canvas',graph), ctx=canvas.getContext('2d')
$('#readout').innerHTML=labels.map((l,i)=>'<div><b style="background:'+colors[i]+'"></b>'+l+'<output></output></div>').join('')
const readings=$$('#readout output')
let action='book',loaded=false, speed=1, loop, still, stepButtons=[],playing=false
const spec=()=>specs[action]
function graphPaint(){
  const w=Math.round(canvas.clientWidth*devicePixelRatio), h=Math.round(canvas.clientHeight*devicePixelRatio)
  if(!w||!h)return
  canvas.width=w;canvas.height=h
  const data=lab[action], mx=Math.max(...channels.flatMap(key=>data[key]))*1.05
  ctx.lineWidth=devicePixelRatio
  for(let i=0;i<4;i++){ctx.beginPath();ctx.moveTo(0,3+(h-6)*i/3);ctx.lineTo(w,3+(h-6)*i/3);ctx.strokeStyle='#283847';ctx.stroke()}
  ctx.lineWidth=1.55*devicePixelRatio
  channels.forEach((key,j)=>{
    const values=data[key]
    ctx.beginPath()
    for(let i=0;i<values.length;i++){
      const x=w*i/(values.length-1),y=h-3-(h-6)*values[i]/mx
      if(!i)ctx.moveTo(x,y);else ctx.lineTo(x,y)
    }
    ctx.strokeStyle=colors[j];ctx.stroke()
  })
}
function labAt(t){
  seek.value=t
  const d=spec().duration
  $('#clock').textContent=mmss(t)+' / '+mmss(d)
  $('i',graph).style.left=clamp(t/d*100,0,100)+'%'
  readings.forEach((r,i)=>{
    const q=lab[action][channels[i]]
    r.textContent=q[Math.min(q.length-1,Math.floor(t*30+.0001))].toFixed(2)+' N'
  })
  const selected=Math.max(0,spec().marks.findLastIndex(m=>t>=m-.03))
  pressed(stepButtons,stepButtons[selected])
}
function playState(on){
  playing=on
  icon(labPlay,on?'pause':'play',on?'Pause both views':'Play both views')
  startBtn.hidden=on||loaded
}
function stopLab(){
  cancelAnimationFrame(loop)
  playState(false)
  cam.pause();touch.pause()
}
function ensureLab(){
  if(loaded)return
  loaded=true
  for(const [v,s] of [[cam,''],[touch,'-touch']]){
    v.src='media/'+action+s+'.mp4'
    v.preload='auto'
    v.playbackRate=speed
  }
  startBtn.hidden=true
}
function syncLab(){
  if(!playing)return
  labAt(cam.currentTime)
  if(!touch.seeking&&touch.readyState>=2&&Math.abs(cam.currentTime-touch.currentTime)>.065)touch.currentTime=cam.currentTime
  loop=requestAnimationFrame(syncLab)
}
function jumpLab(time){
  ensureLab()
  const t=clamp(time,0,spec().duration-.034)
  cam.currentTime=t;touch.currentTime=t
  labAt(t)
}
function toggleLab(){
  if(playing)return stopLab()
  const begin=!loaded||cam.ended||cam.currentTime>=spec().duration-.05
  ensureLab()
  if(begin)jumpLab(0)
  playState(true)
  cam.playbackRate=touch.playbackRate=speed
  safePlay(touch)
  cam.play().catch(err=>{if(err.name!=='AbortError')stopLab()})
  syncLab()
}
function setTask(k){
  stopLab();loaded=false;action=k
  for(const [v,s] of [[cam,''],[touch,'-touch']]){
    v.preload='none'
    v.removeAttribute('src')
    v.poster='media/'+k+s+'-05.webp'
    v.load()
  }
  cam.classList.toggle('apple',k==='apple')
  startBtn.hidden=false
  const d=spec()
  $('#lab-note').textContent=d.note
  $('#download-demo').href='media/'+k+'.mp4'
  pressed(picker,picker.find(b=>b.dataset.task===k))
  seek.max=d.duration
  steps.innerHTML=d.labels.map((label,i)=>'<button data-step="'+i+'"><span>0'+(i+1)+'</span>'+label+'</button>').join('')
  stepButtons=$$('button',steps)
  stepButtons.forEach((b,i)=>b.onclick=()=>{stopLab();jumpLab(d.marks[i])})
  still=d.marks[4];labAt(still);graphPaint()
}
picker.forEach(b=>b.onclick=()=>{if(action!==b.dataset.task)setTask(b.dataset.task)})
startBtn.onclick=cam.onclick=labPlay.onclick=toggleLab
cam.onended=()=>{stopLab();labAt(spec().duration)}
cam.onwaiting=()=>{if(playing)touch.pause()}
cam.onplaying=()=>{if(playing&&touch.paused){touch.currentTime=cam.currentTime;safePlay(touch)}}
cam.onpause=()=>{if(playing&&cam.paused)stopLab()}
cam.onseeked=()=>{if(loaded&&!playing)labAt(cam.currentTime)}
seek.oninput=()=>jumpLab(+seek.value)
$('#speed').onclick=e=>{
  speed=speed===1 ? 2 : speed===2 ? .5 : 1
  cam.playbackRate=touch.playbackRate=speed
  e.currentTarget.textContent=speed+'×'
}
function scrub(e){
  const r=graph.getBoundingClientRect()
  jumpLab((e.clientX-r.left)/r.width*spec().duration)
}
graph.onpointerdown=e=>{graph.setPointerCapture(e.pointerId);scrub(e)}
graph.onpointermove=e=>{if(graph.hasPointerCapture(e.pointerId))scrub(e)}
setTask('book')
new ResizeObserver(graphPaint).observe(graph)

const measures={
 task:[['Book extraction',60,21],['Apple placement',50.5,4.5],'The same 200 starts per task cover 40 held-out objects. The hand must keep the first object while extracting the book or placing the apple in a box. See Table I.'],
 store:[['Before book extraction',71,28],['Before apple placement',74,35.5],'These percentages measure stable storage over all 200 starts per task, before the hand acts on the book or apple. See Table I.'],
 hold:[['All held-out grasps',84.87,63.55],['Grasps on new objects',86.50,66.00],'Reconfiguration-only students must maintain a stable grasp for one second. The 760 starts include 360 new grasps on training objects and 400 grasps on new objects. See Table II.']
}
const metricButtons=$$('#metrics button')
function metric(b){
  const k=b.dataset.result,values=measures[k]
  pressed(metricButtons,b)
  $('#plot').innerHTML=values.slice(0,2).map(([title,a,c],j)=>
    '<div class="result-box"><h3>'+title+'</h3>'+[a,c].map((x,i)=>
      '<div class="flexbar '+(i?'':'main')+'"><span>'+(i?'Without touch':'With touch')+'</span><strong>'+x.toFixed(k==='hold'?2:1)+'%</strong></div><div class="track"><i style="width:'+x+'%"></i></div>'
    ).join('')+'</div>'
  ).join('')
  $('#explanation').textContent=values[2]
}
metricButtons.forEach(b=>b.onclick=()=>metric(b))
metric(metricButtons[0])
const pauseOutside=new IntersectionObserver(entries=>{
  for(const e of entries)if(!e.isIntersecting){
    if(e.target===$('#lab'))stopLab()
    else if(e.target===$('#motion'))sim.pause()
    else e.target.pause()
  }
},{threshold:0})
for(const v of [hero,method,$('#motion'),$('#lab'),pinch])pauseOutside.observe(v)
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){stopLab();[hero,method,sim,film,pinch,poseVideo].forEach(v=>v.pause())}
})
