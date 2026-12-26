import {SunPanelPageElement,SunPanelWidgetElement} from '@sun-panel/micro-app'
import {html,css,svg} from 'lit'
import cfg from './dist/app.json'
const defaults={host:'172.17.0.1',port:'39176',admin:'',color:'#ff843f',opacity:48,mode:'auto',label:'UNRAID'}
const nodeKey=c=>'nas_'+c.host.replaceAll('.','_')+'_'+c.port
function valid(c){
 if(c.host!==defaults.host||c.port!==defaults.port)throw Error('请使用默认网桥')
 if(c.admin&&!/^https?:\/\/[\w.-]+(:\d+)?(\/[^\s]*)?$/.test(c.admin))throw Error('管理地址需以 http 或 https 开头')
}
async function query(api,c,key,history=false){
 valid(c)
 const opt={request:{method:'GET',targetUrl:'http://'+c.host+':'+c.port+'/v2'+(history?'?history=1':''),headers:{'X-Monitor-Key':key||'{{umpkey}}'}}}
 if(!key)opt.templateReplacements=[{placeholder:'{{umpkey}}',fields:['headers'],dataNodeKey:'tokens.'+nodeKey(c)}]
 const res=await api.network.request(opt),d=res?.data?.array?res.data:res
 if(history)return res?.data?.lines?res.data:res; if(!d?.array||!d.at)throw Error('采集器无响应')
 return d
}
const chart=(h=[],height=26)=>{
 if(h.length<2)return html`<small>采样中</small>`
 const points=h.map((v,i)=>i*300/(h.length-1)+','+(97-v*.94)).join(' ')
 return svg`<svg width="100%" height=${height} viewBox="0 0 300 100" preserveAspectRatio="none" aria-label="CPU 使用率曲线"><polygon fill="var(--a)" opacity=".14" points="0,100 ${points} 300,100"/><polyline fill="none" stroke="var(--a)" stroke-width="1.6" vector-effect="non-scaling-stroke" stroke-linejoin="round" points=${points}/></svg>`
}
const rate=n=>n==null?'—':n>=1e6?(n/1e6).toFixed(1)+' MB/s':n>=1e3?(n/1e3).toFixed(1)+' KB/s':Math.round(n)+' B/s'
const time=t=>Math.floor(t/86400)+'天 '+Math.floor(t%86400/3600)+'时'
const stamp=t=>t?new Date(t*1000).toLocaleTimeString():'未知'
const diskLabel=d=>d.bad?'异常':d.sleep===1?'休眠':d.sleep===0?'运行':'未知'
const style=css`
:host{display:block;width:100%;height:100%;font:13px/1.3 system-ui,sans-serif;font-variant-numeric:tabular-nums;container-type:size}
*{box-sizing:border-box}a,button{color:inherit;text-decoration:none;cursor:pointer}button{font:inherit;border:0;background:none;padding:0}
main{cursor:pointer;color:#fff;background:rgb(13 19 28 / var(--o));height:100%;display:flex;flex-direction:column;justify-content:space-between;padding:clamp(9px,7cqh,18px) clamp(10px,4cqw,22px);box-shadow:inset 0 0 0 1px #ffffff1c;border-radius:inherit;overflow:hidden}
.light{background:rgb(255 255 255 / var(--o));color:#142235}
.row,header,footer{display:flex;align-items:center;gap:9px;white-space:nowrap}
header{font-size:12px}strong{font-size:15px;letter-spacing:1.6px}i{background:var(--a);height:17px;width:4px;box-shadow:6px 3px var(--a),12px -2px var(--a);margin:0 12px 0 1px;border-radius:2px}
.end{margin-left:auto}small,.muted{font-size:12px;opacity:.8}.good{color:#63e6b2}.light .good{color:#097355}.warn{color:var(--a)}.bad{color:#ff695d}
.line{display:grid;grid-template-columns:34px 42px 1fr 106px;align-items:center;gap:6px;min-height:21px}
.line span:last-child{text-align:right;font-size:12px}
.track{height:6px;background:#8c9ab442;border-radius:5px;overflow:hidden}.bar{height:100%;background:var(--a);border-radius:inherit}
footer{border-top:1px solid #8897a842;padding-top:8px;justify-content:space-between;font-size:12px}
button:hover,a:hover{opacity:.75}section{padding:18px;background:#161e29;color:#f4f7fc;height:100%;overflow:auto;--a:#ff843f}
article{padding:9px 0;border-bottom:1px solid #ffffff19;display:flex;justify-content:space-between;gap:8px;align-items:center}
section button{padding:8px 15px;background:#374254;border-radius:8px}section button:last-of-type{background:#ff883e;color:#17191d;font-weight:bold}
input,select{min-width:0;width:100%;border:1px solid #fff2;background:#232e3e;color:white;padding:7px;border-radius:6px}
label{display:grid;grid-template-columns:88px 1fr;align-items:center;margin-bottom:9px}
@container(max-width:315px){.wide,.line .track{display:none}.line{grid-template-columns:33px 1fr auto;gap:3px}.row,header,footer{gap:4px}.line span:last-child,footer,small,.muted{font-size:11px}strong{font-size:13px;letter-spacing:1px}}
@container(max-width:315px){
header small{display:none}header span{margin-left:auto}
button.wide{display:block}
footer{display:grid;grid-template-columns:1fr 1fr;gap:3px;font-size:10px;padding-top:4px}
footer>*:nth-child(even){text-align:right}footer>*:nth-child(odd){text-align:left}
strong{max-width:93px;display:block;overflow:hidden;text-overflow:ellipsis}
.line{min-height:16px}.line span:last-child{font-size:10px}
}
@container(max-height:155px){main{padding:5px 9px;font-size:11px}.line{min-height:14px}footer{padding-top:2px}.extra{display:none}}
`
const elapsed=s=>s<60?'不足1分':(s>=3600?Math.floor(s/3600)+'时':'')+Math.floor(s%3600/60)+'分'
const dot=(x,old)=>old?'#a1a7b4':x.bad?'#ff6565':x.temp>=50?'#ffa33f':x.sleep===1?'#73bfff':x.sleep===0?'#50dfab':'#a1a7b4'
const temp=x=>x.temp>=0?x.temp+'°':'—'
const short=x=>x.name.replace('disk','D').replace('parity','P')
const upsText=u=>u?.BCHARGE?'UPS '+Number(u.BCHARGE)+'%'+(u.TIMELEFT?' · '+Math.round(u.TIMELEFT)+'分':''):'UPS —'
const upsAlarm=u=>u?.STATUS==='ONBATT'?'UPS 断电':+u?.BCHARGE<=20?'UPS 低电量':u?.STATUS&&u.STATUS!=='ONLINE'?'UPS '+u.STATUS:''
const pool=(x)=>{
 const pct=x.total>0&&x.used>=0?Math.round(x.used/x.total*100):null
 return html`<div class="pool"><b>${x.name}</b><div class="track"><div class="bar" style=${'width:'+(pct||0)+'%;background:'+(pct>=90?'#ff6555':'#62d3c4')}></div></div><span>${pct==null?'—':(x.used/1e9).toFixed(1)+' / '+Math.round(x.total/1e9)+' GB'}</span><b class=${pct>=90?'bad':''}>${pct??'—'}%</b><small>${temp(x)}</small></div>`
}
const channels=d=>d?.fanChannels??Object.entries(d?.fans||{}).map(([channel,rpm])=>({channel,rpm,chip:'',label:''}))
const fanID=x=>x.chip+':'+x.channel
const fanName=x=>[x.chip,x.channel.toUpperCase(),x.label].filter(Boolean).join(' · ')
const primary=(d,c)=>{
 const list=channels(d)
 if(c.fan)return list.find(x=>fanID(x)===c.fan)
 return list.find(x=>x.rpm>0&&/cpu/i.test(x.label))||list.find(x=>x.rpm>0&&x.channel==='fan2')||list.find(x=>x.rpm>0)||list[0]
}
const fanBox=(d,ctx)=>{
 const list=channels(d),live=list.filter(x=>x.rpm>0),zero=list.length-live.length
 const shown=ctx.showZero||!live.length?list:live
 return html`<div class="fanPair">
 ${shown.map(x=>fanIcon(x.rpm,fanName(x)))}
 ${!list.length?html`<small>未检测到可读取的风扇转速</small>`:''}
 ${zero&&live.length?html`<button class="warn" @click=${()=>{ctx.showZero=!ctx.showZero;ctx.requestUpdate()}}>${ctx.showZero?'收起零转速':'另有 '+zero+' 路 0 RPM ›'}</button>`:''}
 </div>`
}

const fanCss=css`
@keyframes fanRotate{to{transform:rotate(360deg)}}
.fan{display:inline-flex;align-items:center;gap:5px;white-space:nowrap;font-size:12px;font-weight:550;line-height:18px}
.fan svg{color:var(--a);flex:none;width:17px;height:17px;transform-origin:center}
.fan svg.still{color:#91a5b9}
.fan svg.spinning{animation:fanRotate var(--period) linear infinite}
.fanPair{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px 16px;padding:8px 12px;margin-top:9px;border:1px solid var(--edge);background:var(--panel);border-radius:10px}
@media(prefers-reduced-motion:reduce){.fan svg.spinning{animation:none}}
@container(max-width:320px){header .fan{display:none}}
@container(max-width:363px){header .fan + small{display:none}}
`
const fanIcon=(rpm,label='',tip='')=>{
 const spin=Number.isFinite(rpm)&&rpm>0
 return html`<span class="fan" title=${(tip||label||'风扇')+' · '+(rpm==null?'暂无读数':rpm+' RPM')}>
 <svg aria-hidden="true" viewBox="0 0 32 32" fill="currentColor" class=${spin?'spinning':'still'} style=${'--period:'+Math.max(.35,Math.min(3,1050/(rpm||1)))+'s'}>
 ${[0,72,144,216,288].map(n=>svg`<path transform=${'rotate('+n+' 16 16)'} d="M14.4 12.7C10 10.4 9.1 4.2 15.4 1.9C18.2.8 22.2 2.8 20 5.7C18.4 7.8 17.7 9.4 17.7 12.5Z"/>`)}
 <circle cx="16" cy="16" r="3.2"/></svg>${label?label+' · ':''}${rpm==null?'—':rpm+' RPM'}</span>`
}


const extraStyle=css`
.mainextra,.mini,.strip{display:none}
.lamps{display:flex;align-items:center;justify-content:space-between;gap:3px;font-size:11px}
.lamps span{display:flex;align-items:center;gap:4px}
em{display:inline-block;width:7px;height:7px;border-radius:50%}
.pool{display:grid;grid-template-columns:22% 1fr auto 12% 10%;gap:4px;text-align:right;font-size:12px;align-items:center}
.pool b:first-child{text-align:left;text-transform:capitalize}
.pool .track{height:4px}
main{padding:10px 15px}
header strong{display:block;max-width:100px;overflow:hidden;text-overflow:ellipsis}
footer{padding-top:5px}.line{min-height:17px}
section{font-size:13px}section .pool{margin:10px 0}
section small{font-size:11px}
article{flex-wrap:wrap}
h4{font-size:12px;color:#ff985e;margin:17px 0 6px;letter-spacing:1px}
.disk{display:grid;grid-template-columns:1fr 1fr 1fr 1fr;align-items:center;margin:10px 0 3px;text-align:right;font-size:12px}
.disk b{text-align:left}.disk small{font-size:10px}
.timeline{display:flex;justify-content:end;overflow:hidden;height:4px;background:#ffffff12;border-radius:2px}
.timeline span{display:block}
@container(min-width:260px) and (min-height:270px){
 .mainextra{display:grid;gap:clamp(4px,2cqh,12px);font-size:12px}
 main{padding:4cqw 5cqw}.lamps{font-size:12px}
 .lamps span{background:#8794a31f;padding:8px 1.6cqw;border-radius:8px;flex-direction:column;gap:5px}
 .lamps small{font-size:10px}
 .line{min-height:22px}
 .bighead{font-size:11px;letter-spacing:1px;opacity:.75;display:flex;justify-content:space-between}
}
@container(max-height:269px){.lamps small{display:none}}
@container(max-height:169px){.trend{display:none}}
@container(max-width:315px){main{padding:8px}.lamps{font-size:10px}.lamps span{gap:2px}em{width:5px;height:5px}.trend{display:none!important}}
@container(max-height:126px) or (max-width:149px){
 main>*{display:none!important}
 main .mini{display:flex!important;flex-direction:column;justify-content:space-evenly;gap:2px;width:100%;height:100%;font-size:clamp(9px,14cqh,12px)}
 main{padding:4px 6px}.mini div{display:flex;align-items:center;justify-content:space-between;gap:3px}
 .mini .more{display:none}.mini b{letter-spacing:.5px}
}
@container(min-width:150px) and (max-height:126px){
 main .mini{display:grid!important;grid-template-columns:1fr 1fr;gap:2px 8px;align-content:space-around}
 .mini .more{display:flex}
}
@container(max-width:149px) and (min-height:127px){.mini .more{display:flex}}
@container(min-width:340px) and (max-height:126px){
 main .mini{display:none!important}main .strip{display:flex!important;align-items:center;justify-content:space-around;height:100%;gap:10px;font-size:12px}
 .strip span{display:grid;gap:4px}.strip .optional{display:none}
}
@container(min-width:630px){.strip .optional{display:grid}}
@container(max-height:330px) and (min-height:270px){.lamps span{flex-direction:row;padding:3px}.lamps small,.bighead,.trend{display:none!important}.mainextra{gap:4px}}
@container(max-width:355px){.pool{font-size:10px}.pool .track{visibility:hidden}.lamps span{padding-inline:2px}}
`

class Card extends SunPanelWidgetElement{
 static styles=[style,extraStyle,fanCss]
 onInitialized(){this.reset()}
 onWidgetInfoChanged(){this.reset()}
 onDarkModeChanged(){this.requestUpdate()}
 reset(){
 this.onDisconnected();this.c={...defaults,...this.spCtx.widgetInfo?.config};this.d=null;this.error=false
 if(!this.c.ready){this.requestUpdate();return}const g=this.g;let busy=false
 const run=async()=>{if(this.out||document.hidden||g!==this.g)return;if(busy){this.requestUpdate();return}busy=true
 try{const d=await query(this.spCtx.api,this.c);if(g===this.g){this.d=d;this.error=false}}catch{if(g===this.g)this.error=true}finally{busy=false;this.requestUpdate()}}
 this.out=false;if(typeof IntersectionObserver!=="undefined"){this.io=new IntersectionObserver(([e])=>{this.out=!e.isIntersecting;if(!this.out&&!this.d)run()});this.io.observe(this)}this.tick=this.spCtx.api.timer.setInterval(run,5000);run()
 }
 onDisconnected(){this.io?.disconnect();this.g=(this.g||0)+1;if(this.tick!=null)this.spCtx.api.timer.clearInterval(this.tick);this.tick=null}
 render(){
 const c=this.c||defaults,d=this.d,a=d?.array||{},ds=a.disks||[],light=c.mode==='light'||(c.mode==='auto'&&!this.spCtx?.darkMode)
 const stale=!ds.length||!a.stamp||d.at-a.stamp>180,offline=this.error||(d&&Date.now()/1000-d.at>25)
 const mem=d?.['MemTotal:'],used=mem-d?.['MemAvailable:'],ram=Math.round(100*used/mem),pct=a.total?100*a.used/a.total:null
 const line=(title,n,tail)=>html`<div class="line"><small>${title}</small><b class=${n>=90?'bad':n>=80?'warn':''}>${n==null?'—':n+'%'}</b><div class="track"><div class="bar" style=${'width:'+(n||0)+'%;background:'+(n>=90?'#ff665c':title==='RAM'?'#5ccbc7':'var(--a)')}></div></div><span>${tail}</span></div>`
 const bad=ds.filter(x=>x.bad).length
 const detail=()=>c.ready&&this.spCtx.api.window.open({componentName:'details',title:'Unraid · 监控详情',windowConfig:{width:Math.min(820,Math.max(300,window.innerWidth-28)),height:Math.min(670,Math.max(280,window.innerHeight-60)),resize:true,move:true,showFullscreenBtn:true},customParam:{c,d}})
 const alarm=upsAlarm(a.ups)||(bad?bad+'盘异常':stale?'缓存过期':ds.some(x=>x.temp>=50)?'硬盘高温':ds.some(x=>x.wakes>=5)?'频繁唤醒':a.pools?.some(x=>x.total>0&&x.used/x.total>=.9)?'池空间不足':'')
 const sleep=stale||ds.some(x=>x.sleep<0)?'—':ds.filter(x=>x.sleep===1).length+'/'+ds.length
 const status=!c.ready?'待配置':offline?'断连':!d?'连接中':alarm||'在线'
 const info=detail
 const small=html`<button class="mini" @click=${info}><div><b class="warn">U</b><span class=${offline||alarm?'bad':'good'}>${status}</span></div>
 ${d&&!offline?html`<div>CPU <b>${d.cpu??'—'}%</b></div><div>☾ <b>${sleep}</b></div>
 <div class="more">RAM <b>${ram}%</b></div><div class="more">阵列 <b>${pct?.toFixed(0)??'—'}%</b></div><div class="more">${d.temp??'—'}° <b>›</b></div>`:''}</button>
 <button class="strip" @click=${info}><span><b class="warn">${c.label}</b><b class=${offline||alarm?'bad':'good'}>${status}</b></span>
 ${d&&!offline?html`<span>CPU ${d.cpu}%<b>${d.temp??'—'}°C</b></span><span>RAM<b>${ram}%</b></span><span>阵列<b>${pct?.toFixed(1)}%</b></span><span>休眠<b>${sleep}</b></span><span class="optional">↓ ${rate(d.down)}<b>↑ ${rate(d.up)}</b></span><span class="optional">${upsText(a.ups)}<b>${time(d.uptime)}</b></span>`:''}</button>`

 return html`<main @click=${e=>{if(!e.target.closest("button,a"))detail()}} class=${light?'light':''} style=${'--a:'+c.color+';--o:'+c.opacity/100}>
 ${small}<header><i></i><button @click=${detail} title="打开监控详情"><strong>${c.label}</strong></button>
 <span class=${offline?'bad':'good'}>● ${!c.ready?'待配置':offline?'断连':d?'在线':'连接中'}</span>
 ${alarm&&!offline?html`<b class="bad">${alarm}</b>`:""}${d&&!offline&&!alarm?fanIcon(primary(d,c)?.rpm,'',primary(d,c)?fanName(primary(d,c)):'风扇'):""}<small class="end">${d?time(d.uptime):''}</small></header>
 ${offline||!d?html`<div>${!c.ready?'请先安装采集器，右键打开小部件配置':offline?'状态已失效 · 请检查小部件配置':'正在读取采集器'}</div>`:html`
 <button title="最近 5 分钟 · 点击查看详情" class="wide trend" @click=${detail}>${chart(d.history?.slice(-60),17)}</button>
 ${line('CPU',d.cpu,d.temp?d.temp+' °C':'—')}
 ${line('RAM',ram,(used/2**30).toFixed(1)+' / '+(mem/2**30).toFixed(1)+' GiB')}
 ${line('阵列',pct==null?null:+pct.toFixed(1),pct==null?'缓存缺失':(a.used/1e12).toFixed(1)+' / '+(a.total/1e12).toFixed(1)+' TB')}
 <button class="lamps" @click=${detail} title="蓝色休眠 · 绿色运行 · 橙色高温 · 红色异常 · 灰色未知">${ds.map(x=>html`<span title=${x.name+' · '+(stale?'缓存过期':diskLabel(x))}><em style=${'background:'+dot(x,stale)}></em>${short(x)}<small>${stale?'—':x.sleep===1?'休眠':temp(x)}</small></span>`)}</button>
 <button class="mainextra" @click=${detail}>
 <div class="bighead"><b>缓存池</b><span>已用 / 总量</span></div>
 ${a.pools?.map(pool)}
 <div class="row">${upsText(a.ups)}<span class="end">今日唤醒 ${ds.reduce((n,x)=>n+(x.wakes||0),0)} 次 ›</span></div>
 <div class="row">读 ${rate(d.read)}<span class="end">写 ${rate(d.write)}</span></div>
 </button>

 <footer><b><span class="good">↓</span> ${rate(d.down)}</b><b><span class="warn">↑</span> ${rate(d.up)}</b>
 <button class="wide" @click=${detail}>☾ ${stale||ds.some(x=>x.sleep<0)?'—':ds.filter(x=>x.sleep===1).length+'/'+ds.length} 休眠</button>
 <button class=${bad?'bad':stale?'warn':''} @click=${detail}>${bad?bad+'盘异常':stale?'缓存过期':a.check!=null&&d.at-a.stateStamp<=180?'校验 '+a.check.toFixed(1)+'%':!a.parity?'无校验盘':'详情'} ›</button></footer>`}</main>`
 }}
class Details extends SunPanelPageElement{
 static styles=css`${fanCss}
 :host{display:block;width:100%;height:100%;container-type:size;font:13px/1.45 system-ui,sans-serif;font-variant-numeric:tabular-nums}
 *{box-sizing:border-box;min-width:0}
 .shell{--a:#ff914b;--sub:#adbdcc;--panel:#1c2837;--edge:#ffffff12;--mint:#63ddbf;height:100%;display:flex;flex-direction:column;background:radial-gradient(ellipse at 0 0,#293445,transparent 48%),#111a26;color:#f3f7fb}
 button,a{border:0;background:none;color:inherit;text-decoration:none;cursor:pointer;font:inherit;padding:0}
 button:hover,a:hover{color:var(--a)}button:focus-visible,a:focus-visible{outline:2px solid var(--a);outline-offset:2px}
 header,nav,footer,.row,.toggle{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
 header{padding:15px 20px 9px}header b{letter-spacing:1px;font-size:15px}header a{border:1px solid #ffffff26;border-radius:8px;padding:5px 10px}
 nav{padding:0 20px;gap:21px;border-bottom:1px solid var(--edge)}
 nav button{padding:8px 0;border-bottom:2px solid transparent;color:var(--sub)}
 nav button.active{border-color:var(--a);color:var(--a);font-weight:650}
 .end{margin-left:auto}small,footer,.sub{color:var(--sub);font-size:12px}
 .mint{color:var(--mint)}.warn{color:var(--a)}.bad{color:#ff867d}
 main{overflow:auto;flex:1;min-height:0;padding:14px 19px;scrollbar-width:thin;scrollbar-color:#506076 transparent}
 .grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:11px}
 article{padding:13px 15px;border-radius:13px;background:var(--panel);border:1px solid var(--edge)}
 h3{font-weight:600;font-size:13px;margin:0}strong{font-size:22px;letter-spacing:-.5px;line-height:1.3}
 .row{justify-content:space-between;gap:5px}.mt{margin-top:9px}.line{height:6px;border-radius:6px;background:#ffffff13;overflow:hidden;margin:9px 0}.line span{height:100%;border-radius:6px;display:block}
 .plot{background:repeating-linear-gradient(0deg,#ffffff0d 0 1px,transparent 1px 33%);margin:7px 0 4px;line-height:1}
 svg{display:block}.lights{display:flex;gap:6px;margin:10px 0}.lights button{flex:1;border-radius:7px;background:#ffffff08;padding:6px 0;font-size:11px}
 i{display:inline-block;width:7px;height:7px;border-radius:50%;margin-right:5px}
 .notice{color:#ffbf83;background:#ff962813;padding:7px 11px;margin-bottom:10px;border-radius:8px}
 .toggle{gap:3px;background:#111b28;padding:3px;border-radius:8px}
 .toggle button{padding:4px 10px;border-radius:6px;color:#b9c9d8;font-size:12px}
 .toggle .active{background:#354458;color:white}
 .disk{padding:10px 12px;border-radius:10px;background:var(--panel);margin-top:7px}
 .disk.active{box-shadow:inset 0 0 0 1px var(--a)}
 .disk .row>*{flex:1;text-align:right;white-space:nowrap}.disk .row>*:first-child{text-align:left;flex:1.3}
 .timeline{display:flex;height:5px;background:#ffffff0e;border-radius:5px;overflow:hidden;margin-top:7px}
 .timeline span{min-width:1px}
 footer{padding:9px 19px;border-top:1px solid var(--edge);font-size:11px}
 .label{color:var(--sub);font-size:11px}
 @container(min-width:611px) and (max-height:605px){header{padding:9px 18px 3px}nav button{padding:6px 0}main{padding:10px 16px}.grid{gap:8px}article{padding:9px 12px}.mt{margin-top:6px}.line{margin:6px 0}.lights{margin:7px 0}.disk{padding:7px 12px}.plot svg{height:70px}footer{padding:7px 16px}p{margin:7px 0 0}}
 @container(max-width:610px){.grid{grid-template-columns:1fr}.disk .row{display:grid;grid-template-columns:repeat(3,1fr);font-size:11px}.disk .row>*:nth-child(4){text-align:left}header,nav,main,footer{padding-left:11px;padding-right:11px}header{gap:6px}nav{gap:14px}.optional{display:none}article{padding:11px}.lights button{font-size:10px}.lights i{margin-right:2px}strong{font-size:19px}}
 `
 onInitialized({customParam}){
 this.c=customParam.c;this.d=customParam.d;this.page=customParam.page||0;this.focusDisk=customParam.disk;this.range=1440;this.dead=false
 this.timer=this.spCtx.api.timer.setInterval(()=>this.refresh(),5000)
 this.refresh(true);this.requestUpdate()
 }
 onDisconnected(){this.dead=true;if(this.timer!=null)this.spCtx.api.timer.clearInterval(this.timer)}
 async refresh(force=false){
 if(this.dead||document.hidden||this.busy)return
 this.busy=true;if(!this.d)this.requestUpdate()
 try{
 const d=await query(this.spCtx.api,this.c)
 if(this.dead)return
 this.d=d;this.error=false
 if(this.page&&(force||!this.h||Date.now()-this.lastHist>=30000)){
 try{const h=await query(this.spCtx.api,this.c,'',true);if(!h?.series)throw Error();this.h=h;this.lastHist=Date.now();this.histError=false}catch{this.histError=true}
 }
 }catch{this.error=true}finally{this.busy=false;if(!this.dead)this.requestUpdate()}
 }
 show(page,disk){this.page=page;this.focusDisk=disk;this.requestUpdate();const m=this.renderRoot.querySelector('main');if(m)m.scrollTop=0
 if(page&&(!this.h||Date.now()-this.lastHist>=30000))this.refresh(true)}
 bar(n,color='var(--a)'){return html`<div class="line"><span style=${'width:'+Math.min(100,Math.max(0,n||0))+'%;background:'+(n>=90?'#ff867d':color)}></span></div>`}
 overview(d,a,ds,old){
 const mem=d['MemTotal:'],used=mem-d['MemAvailable:'],ram=100*used/mem,pct=a.total?100*a.used/a.total:null,u=a.ups
 const fmt=n=>!Number.isFinite(n)?'—':(n/1e12).toFixed(1)+' TB'
 return html`<div class="grid">
 <article>
 <div class="row"><h3 title=${d.tempSource||"温度来源未知"}>处理器</h3><small>${d.mhz?(d.mhz/1000).toFixed(2)+' GHz':'—'} · ${d.temp??'—'} °C</small></div>
 <div class="row mt"><strong>${d.cpu??'—'}%</strong><div style="width:70%">${chart(d.history?.slice(-60),35)}</div></div>
 <div class="row mt"><small>1 分钟负载 ${d.load}</small><small>近 5 分钟 · 峰值 ${d.history?.length?Math.max(...d.history.slice(-60))+'%':'—'}</small></div>
 </article>
 <article><div class="row"><h3>内存</h3><small>可用 ${((mem-used)/2**30).toFixed(1)} GiB</small></div>
 <div class="row mt"><strong>${ram.toFixed(1)}%</strong><span>${(used/2**30).toFixed(1)} / ${(mem/2**30).toFixed(1)} GiB</span></div>
 ${this.bar(ram,'var(--mint)')}</article>
 <article><div class="row"><h3>阵列 · ${pct==null?'—':pct.toFixed(1)+'%'}</h3><button class="warn" @click=${()=>this.show(1)}>${old?'状态过期':ds.filter(x=>x.sleep===1).length+'/'+ds.length+' 休眠'} ›</button></div>
 <div class="row mt"><b>${fmt(a.used)} / ${fmt(a.total)}</b><small>剩余 ${fmt(a.total-a.used)}</small></div>
 ${this.bar(pct)}
 <div class="lights">${ds.map(x=>html`<button title=${old?'已过期':diskLabel(x)} @click=${()=>this.show(1,x.name)}><i style=${'background:'+dot(x,old)}></i>${short(x)}</button>`)}</div>
 <div class="row"><small>读取 ${rate(d.read)}</small><small>写入 ${rate(d.write)}</small></div></article>
 <article><div class="row"><h3>缓存池</h3><small>已用 / 总量</small></div>
 ${a.pools?.map(x=>{const pct=x.total>0&&x.used>=0?100*x.used/x.total:null;return html`<div class="row mt"><b style="text-transform:capitalize">${x.name}</b><small>${temp(x)}</small><span>${pct==null?'—':(x.used/1e9).toFixed(1)+' / '+(x.total/1e9).toFixed(0)+' GB'}</span><b>${pct?.toFixed(0)??'—'}%</b></div>${this.bar(pct,'#75b6ff')}`})}
 </article>
 <article><div class="row"><h3>网络 · ${d.iface}</h3><button class="warn" @click=${()=>this.show(2)}>查看趋势 ›</button></div>
 <div class="row mt"><b class="mint">↓ ${rate(d.down)}</b><b class="warn">↑ ${rate(d.up)}</b></div>
 <div class="row mt"><small>今日下载 ${rate(d.todayDown).replace('/s','')}</small><small>上传 ${rate(d.todayUp).replace('/s','')}</small></div></article>
 <article><div class="row"><h3>UPS 电源</h3><span class=${upsAlarm(u)?'bad':'mint'}>${upsAlarm(u)||(u?.STATUS==='ONLINE'?'市电供电':u?.STATUS||'未知')}</span></div>
 <div class="row mt"><strong>${u?.BCHARGE?+u.BCHARGE+'%':'—'}</strong><span>预计续航 ${u?.TIMELEFT?+u.TIMELEFT+' 分钟':'—'}</span></div>
 ${html`<div class="line"><span style=${'background:var(--mint);width:'+(+u?.BCHARGE||0)+'%'}></span></div>`}</article></div>
 ${fanBox(d,this)}<div class="row mt"><small>${a.parity?'校验盘 '+a.parity+' 块':'未配置校验盘'} · ${d.full?'活动容器 '+(a.containers??'—'):'休眠保护模式'}</small><small>采集器 ${(d.rss/1024).toFixed(1)} MiB · 已运行 ${elapsed(d.at-d.started)}</small></div>`
 }
 disks(d,a,ds,old){
 const ratios=ds.filter(x=>x.ratio!=null),lines=this.h?.lines||{},since=Math.max(d.started,d.at-86400)
 return html`<div class="row"><b>今日唤醒 ${ds.reduce((n,x)=>n+x.wakes,0)} 次</b><span>平均休眠率 ${ratios.length?Math.round(ratios.reduce((n,x)=>n+x.ratio,0)/ratios.length)+'%':'—'}</span><span>${a.allSince?'全部休眠 '+elapsed(d.at-a.allSince):'未全部休眠'}</span></div>
 <div class="row mt"><small>${stamp(since)} — ${stamp(d.at)} · 最长 24 小时</small><small><i style="background:#73bfff"></i>休眠　<i style="background:#50dfab"></i>运行　<i style="background:#a1a7b4"></i>未知</small></div>
 ${ds.map(x=>{const s=lines[x.name]||'',active=this.focusDisk===x.name
 return html`<div class=${'disk '+(active?'active':'')}>
 <div class="row"><button @click=${()=>{this.focusDisk=active?null:x.name;this.requestUpdate()}}><i style=${'background:'+dot(x,old)}></i><b>${short(x)} · ${old?'过期':diskLabel(x)}</b> ${active?'−':'+'}</button>
 <span>${temp(x)}</span><span>${old||x.sleep<0?'—':elapsed(d.at-x.since)}</span><span class=${x.wakes>=5?'warn':''}>唤醒 ${x.wakes} 次</span><span>休眠 ${x.ratio??'—'}%</span><span class=${x.errors>0?'bad':'sub'}>错误 ${x.errors>=0?x.errors:'—'}</span></div>
 <div class="timeline">${(s.match(/1+|0+|\?+/g)||[]).map(v=>html`<span style=${'width:'+100*v.length/s.length+'%;background:'+(v[0]==='1'?'#73bfff':v[0]==='0'?'#50dfab':'#a1a7b4')}></span>`)}</div>
 ${active?html`<div class="row mt"><small>${x.status} · 最近唤醒 ${x.lastWake?new Date(x.lastWake*1000).toLocaleString():'未观察到'}</small><small>本次状态始于 ${stamp(x.since)}</small></div>`:''}</div>`})}
 <div class="row mt"><small>${a.parity?'校验盘 '+a.parity+' 块':'未配置校验盘'} · ${a.state==='STARTED'?'阵列已启动':a.state||'未知'} ${a.check!=null?a.action+' '+a.check.toFixed(1)+'%':''}</small><small>${d.at-a.stateStamp>180?'旧状态缓存':'状态缓存'} ${a.stateStamp?new Date(a.stateStamp*1000).toLocaleString():'—'}</small></div>
 <p class="label">点击盘号展开。每 30 秒读取缓存，短暂唤醒可能漏记。时长从首次观察起算，今日次数按北京时间统计，采集器重启清零。</p>`
 }
 trends(d){
 const pts=(this.h?.series||[]).filter(p=>p[0]>=d.at-this.range*60)
 return html`<div class="row"><div class="toggle">${[60,360,1440].map(n=>html`<button class=${n===this.range?'active':''} @click=${()=>{this.range=n;this.requestUpdate()}}>${n/60} 小时</button>`)}</div><small>每分钟采样 · ${pts.length} 个样本</small></div>
 <div class="grid mt">${['CPU 使用率','内存使用率','下载速度','上传速度'].map((label,i)=>{
 const vals=pts.map(p=>p[i+1]),peak=Math.max(0,...vals),avg=vals.reduce((s,v)=>s+v,0)/vals.length,fmt=v=>!vals.length?'—':i<2?v.toFixed(1)+'%':rate(v)
 return html`<article style=${'--a:'+['#ff914b','#63ddbf','#82baff','#cda1ff'][i]}><div class="row"><h3>${label}</h3><b class="warn">${fmt(vals.at(-1))}</b></div>
 <div class="plot">${chart(vals.map(v=>i<2?v:100*v/Math.max(1,peak)),88)}</div>
 <div class="row"><small>平均 ${fmt(avg)}</small><small>峰值 ${fmt(peak)}</small></div></article>`})}</div>
 <p class="sub">${pts.length?'实际记录 '+new Date(pts[0][0]*1000).toLocaleString()+' — '+stamp(pts.at(-1)[0]):'正在等待采样'} · 仅保存在内存中</p>`
 }
 render(){
 const d=this.d,c=this.c;if(!c)return html``
 const a=d?.array||{},ds=a.disks||[],old=!a.stamp||d.at-a.stamp>180,offline=this.error||!d||Date.now()/1000-d.at>25
 const alerts=[upsAlarm(a.ups),old?'硬盘缓存过期':'',...ds.map(x=>x.bad?short(x)+' 异常':x.temp>=50?short(x)+' 高温':x.wakes>=5?short(x)+' 频繁唤醒':''),...(a.pools||[]).map(x=>x.total>0&&x.used/x.total>=.9?x.name+' 空间不足':'')].filter(Boolean)
 return html`<div class="shell"><header><b class="warn">${c.label}</b><span class=${offline?'bad':'mint'}>● ${offline?'未连接':'在线'}</span><small class="optional">${d?'v'+d.version+'　运行 '+time(d.uptime):''}</small>${c.admin?html`<a class="end" href=${c.admin} target="_blank" rel="noopener noreferrer">管理页 ↗</a>`:''}</header>
 <nav>${['实时概览','硬盘与休眠','历史趋势'].map((s,i)=>html`<button class=${this.page===i?'active':''} @click=${()=>this.show(i)}>${s}</button>`)}</nav>
 <main>${offline?html`<div class="notice">${this.busy?'正在连接采集器…':'未获得最新数据，请检查采集器连接。'}</div>`:html`
 ${alerts.length?html`<div class="notice">${alerts.join('　·　')}</div>`:''}
 ${this.page&&this.histError?html`<div class="notice">历史数据暂时无法更新</div>`:''}
 ${this.page===1?this.disks(d,a,ds,old):this.page===2?this.trends(d):this.overview(d,a,ds,old)}`}</main>
 <footer><span>更新 ${stamp(d?.at)}</span><span class="optional">硬盘缓存 ${stamp(a.stamp)} · 每 30 秒读取</span><button class="end" ?disabled=${this.busy} @click=${()=>this.refresh(true)}>${this.busy?'更新中…':'↻  刷新'}</button></footer></div>`
 }
}



class Settings extends SunPanelPageElement{
 static styles=style
 onInitialized({widgetInfo,customParam}){this.w=customParam?.widgetInfo||widgetInfo||this.spCtx.widgetInfo||{};this.c={...defaults,...this.w.config};this.requestUpdate();if(this.w.config?.host)query(this.spCtx.api,this.c).then(d=>{this.fans=channels(d);this.requestUpdate()}).catch(()=>{})}
 async go(save){
 const api=this.spCtx.api,form=this.renderRoot.querySelector('form'),c=Object.fromEntries(new FormData(form)),key=c.key.trim();delete c.key;c.host=defaults.host;c.port=defaults.port
 this.msg='连接中…';this.requestUpdate()
 try{valid(c);if(key&&!/^[a-f0-9]{64}$/.test(key))throw Error('请填写采集器生成的 64 位密钥');const d=await query(api,c,key);this.fans=channels(d)
 if(save){c.ready=true;if(key)await api.dataNode.user.setByKey('tokens',nodeKey(c),key)
 await api.widget.save({...this.w,config:c});this.msg='已保存'}else this.msg='连接成功 · Unraid '+d.version
 }catch(e){this.msg='连接或保存失败 · '+(e?.type||e?.code||e?.message||'请检查地址和密钥').toString().slice(0,55)}
 this.requestUpdate()
 }
 render(){const c=this.c||defaults
 const field=(n,label,type='text')=>html`<label>${label}<input type=${type} name=${n} .value=${String(c[n]??'')} autocomplete="off" placeholder=${n==='key'?'留空沿用该地址密钥':''} maxlength=${n==='label'?10:150} min="0" max="100"></label>`
 return html`<section><form @submit=${e=>e.preventDefault()}>
  <p>同机网桥 172.17.0.1:39176 · <a href="https://github.com/1592554701/sun-panel-unraid-monitor" target="_blank" rel="noopener noreferrer">采集器安装说明 ↗</a></p>${field('key','只读密钥','password')}${field('admin','管理页选填')}${field('label','显示名称')}
 <label>主卡风扇<select name="fan">
 <option value="">自动 · 优先 CPU 风扇</option>
 ${c.fan&&!this.fans?.some(x=>fanID(x)===c.fan)?html`<option selected value=${c.fan}>${c.fan} · 待读取</option>`:''}
 ${this.fans?.map(x=>html`<option value=${fanID(x)} ?selected=${fanID(x)===c.fan}>${fanName(x)} · ${x.rpm} RPM</option>`)}
 </select></label>
<label>外观<select name="mode">${['auto','dark','light'].map((n,i)=>html`<option value=${n} ?selected=${n===c.mode}>${['跟随面板','深色','浅色'][i]}</option>`)}</select></label>
 ${field('color','主题色','color')}${field('opacity','不透明度 %','range')}
 <div class="row"><button type="button" @click=${()=>this.go(false)}>测试连接</button><button type="button" @click=${()=>this.go(true)}>保存</button><small>${this.msg}</small></div></form></section>`
 }}
const {components,...appConfig}=cfg
components.widgets.monitor.component=Card
components.pages.settings.component=Settings
components.pages.details.component=Details
export default {appConfig:{...appConfig,dev:false},components}

