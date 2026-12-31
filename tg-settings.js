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
var VAPID='BJAGdnvZDvJR__H_WwF8l-Ma-NYy_S9CUY8HUDWFDYvL3vjqQqNV9SHslcoKaP__NHdD5kvSlSbNkm1fNaf7D-k';
function b64u(a){return new Uint8Array(atob((a+'='.repeat((4-a.length%4)%4)).replace(/-/g,'+').replace(/_/g,'/')).split('').map(function(c){return c.charCodeAt(0)}))}
function toB64u(buf){var b=new Uint8Array(buf),t='';for(var i=0;i<b.length;i++)t+=String.fromCharCode(b[i]);return btoa(t).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
async function pushSync(on){try{
if(!('serviceWorker' in navigator)||!('PushManager' in window)||!window.sbResults)return false;
var reg=await navigator.serviceWorker.ready;var sub=await reg.pushManager.getSubscription();
if(!on){if(sub){try{await window.sbResults.rpc('tg_push_unsubscribe',{p_endpoint:sub.endpoint})}catch(e){}try{await sub.unsubscribe()}catch(e){}}return true}
if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64u(VAPID)});
var j=sub.toJSON();var r=await window.sbResults.rpc('tg_push_subscribe',{p_endpoint:sub.endpoint,p_p256dh:j.keys.p256dh,p_auth:j.keys.auth,p_lead:parseInt(g('tg_lead','3'),10)});
return !(r&&r.error);}catch(e){console.warn('[push]',e);return false}}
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
s('tg_notif',n.dataset.setNotif);uiSync();check();var ok=await pushSync(n.dataset.setNotif==='on');if(n.dataset.setNotif==='on'&&typeof showToast==='function')showToast(ok?'تم تفعيل الإشعارات حتى والتطبيق مغلق':'تعذّر تفعيل الإشعار الخلفي — سيعمل والتطبيق مفتوح',ok,3500);return}
var l=e.target.closest&&e.target.closest('[data-set-lead]');if(l){s('tg_lead',l.dataset.setLead);uiSync();check();if(g('tg_notif','off')==='on')pushSync(true);}});
uiSync();setTimeout(function(){if(g('tg_notif','off')==='on'&&'Notification' in window&&Notification.permission==='granted')pushSync(true)},6000);setTimeout(check,4000);setInterval(check,60000);
document.addEventListener('visibilitychange',function(){if(!document.hidden)check()});})();
