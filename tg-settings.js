(function(){'use strict';
var r=document.documentElement;
function g(k,d){try{return localStorage.getItem(k)||d}catch(e){return d}}
function s(k,v){try{localStorage.setItem(k,v)}catch(e){}}
function sync(){var t=g('tg_theme','dark'),c=g('tg_scale','md');r.setAttribute('data-theme',t);r.setAttribute('data-scale',c);
document.querySelectorAll('[data-set-theme]').forEach(function(b){b.classList.toggle('active',b.dataset.setTheme===t)});
document.querySelectorAll('[data-set-scale]').forEach(function(b){b.classList.toggle('active',b.dataset.setScale===c)});}
document.addEventListener('click',function(e){var x=e.target.closest&&e.target.closest('[data-set-theme]');if(x){s('tg_theme',x.dataset.setTheme);sync();return}
x=e.target.closest&&e.target.closest('[data-set-scale]');if(x){s('tg_scale',x.dataset.setScale);sync();return}
if(e.target.closest&&e.target.closest('#adminGateBtn')&&typeof openSettingsWithPin==='function')openSettingsWithPin();});
sync();})();
