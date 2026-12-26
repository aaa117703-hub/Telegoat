(function(){'use strict';
var r=document.documentElement;
function g(k,d){try{return localStorage.getItem(k)||d}catch(e){return d}}
function s(k,v){try{localStorage.setItem(k,v)}catch(e){}}
function sync(){var t=g('tg_theme','dark'),c=g('tg_scale','md');r.setAttribute('data-theme',t);r.setAttribute('data-scale',c);
var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content',t==='light'?'#F4F3FA':'#0F0F14');
document.querySelectorAll('[data-set-theme]').forEach(function(b){b.classList.toggle('active',b.dataset.setTheme===t)});
document.querySelectorAll('[data-set-scale]').forEach(function(b){b.classList.toggle('active',b.dataset.setScale===c)});}
document.addEventListener('click',function(e){var x=e.target.closest&&e.target.closest('[data-set-theme]');if(x){s('tg_theme',x.dataset.setTheme);sync();return}
x=e.target.closest&&e.target.closest('[data-set-scale]');if(x){s('tg_scale',x.dataset.setScale);sync();return}
if(e.target.closest&&e.target.closest('#adminGateBtn')&&typeof openSettingsWithPin==='function')openSettingsWithPin();});
sync();})();
/* ===== تنبيه قبل الديدلاين ===== */
(function(){'use strict';
var W='https://fpl-api.aaa117703.workers.dev';
function g(k,d){try{return localStorage.getItem(k)||d}catch(e){return d}}
function s(k,v){try{localStorage.setItem(k,v)}catch(e){}}
function uiSync(){var n=g('tg_notif','off'),l=g('tg_lead','3');
document.querySelectorAll('[data-set-notif]').forEach(function(b){b.classList.toggle('active',b.dataset.setNotif===n)});
document.querySelectorAll('[data-set-lead]').forEach(function(b){b.classList.toggle('active',b.dataset.setLead===l)});}
var dl=null;
async function loadDl(){try{var r=await fetch(W+'/?type=current');if(!r.ok)return;var j=await r.json();var bs=(j&&j.data&&j.data.events)?j.data:j;
var now=Date.now();var ev=((bs&&bs.events)||[]).find(function(e){return e.deadline_time&&new Date(e.deadline_time).getTime()>now});
dl=ev?{id:ev.id,t:new Date(ev.deadline_time).getTime()}:null;}catch(e){}}
async function show(title,body){try{var reg=navigator.serviceWorker&&await navigator.serviceWorker.getRegistration();
if(reg&&reg.showNotification){reg.showNotification(title,{body:body,icon:'icon-192.png',tag:'tg-deadline',dir:'rtl',lang:'ar'});return}}catch(e){}
try{new Notification(title,{body:body,dir:'rtl',lang:'ar'})}catch(e){}}
async function check(){if(g('tg_notif','off')!=='on'||!('Notification' in window)||Notification.permission!=='granted')return;
if(!dl||dl.t<=Date.now())await loadDl();if(!dl)return;
var lead=parseInt(g('tg_lead','3'),10)*3600000,left=dl.t-Date.now(),key='tg_dl_notified_'+dl.id+'_'+lead;
if(left>0&&left<=lead&&g(key,'')!=='1'){s(key,'1');var h=Math.max(1,Math.round(left/3600000));
show('⏰ ديدلاين الجولة '+dl.id,'باقي تقريباً '+(left<3600000?Math.max(1,Math.round(left/60000))+' دقيقة':h+' ساعة')+' على إغلاق الجولة — عدّل تشكيلتك!');}}
document.addEventListener('click',async function(e){var n=e.target.closest&&e.target.closest('[data-set-notif]');
if(n){if(n.dataset.setNotif==='on'){if(!('Notification' in window)){alert('المتصفح لا يدعم الإشعارات');return}
var p=Notification.permission==='granted'?'granted':await Notification.requestPermission();
if(p!=='granted'){alert('اسمح بالإشعارات من إعدادات المتصفح');s('tg_notif','off');uiSync();return}}
s('tg_notif',n.dataset.setNotif);uiSync();check();return}
var l=e.target.closest&&e.target.closest('[data-set-lead]');if(l){s('tg_lead',l.dataset.setLead);uiSync();check();}});
uiSync();setTimeout(check,4000);setInterval(check,60000);
document.addEventListener('visibilitychange',function(){if(!document.hidden)check()});})();
