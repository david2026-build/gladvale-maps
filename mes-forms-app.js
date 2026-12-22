// Dispatcher and spreader driver forms for the MES Application Info page on gladvalefarms.co.nz (Rule 38, or the resource consent: the dispatcher picks one and the questions follow).
// The forms have a public page of their own (PAGE, an element with class gvm and data-forms, out of the menu); the MES information stays on the members-only page (INFO),
// and a tile on each leads to the other. Nothing private may go in this file or in the register's answer to action=forms. Saves to the MES Applications Register through
// its web app (apps-script/mes-register.gs), which also sends the questions, so the page and the emails always show the same list. Every answer
// starts at Yes; any No means stop. Loaded by mes-forms.js, which the website page points at. Entries stay tests until FORMS_TEST is off in the register.
(function(){
  var URL_='https://script.google.com/macros/s/AKfycbx9o8kCjr3ok4Dnngb100NgP6lc5mNqajcLlSDHcCG1R7NWpLNXZMvYFyJ60g7AQStYkQ/exec';
  var PAGE='/mes-daily-dispatch-forms.html', INFO='/mes-application-info.html', PUB=!!document.querySelector('.gvm[data-forms]'), MOVED=true;   // MOVED: the members page sends people to the forms page
  var CALL=window.GVMES_CALL||{};   // names and numbers stay on the members-only website page
  var SRC={sm:'https://southmaps.es.govt.nz/localmaps/viewer/?webmap=ec4089b160c44ab3a5fc741ff6c584d8', st:'https://envdata.es.govt.nz/?tab=graph&view=eyJkIjoic29pbC10ZW1wZXJhdHVyZS54bWwiLCJzIjoiQ2VudHJhbCBQbGFpbnMgQXF1aWZlciBhdCBIZWRkb24gQnVzaCIsIm0iOiJTb2lsIFRlbXBlcmF0dXJlICgxMCBjbSkiLCJpIjozNjV9', rain:'https://www.wunderground.com/weather/nz/winton'};
  var CSS=[
  '.gvm .mf-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;margin:0 0 20px}',
  '.gvm a.mf-tile{color:#1F2328;text-decoration:none}.gvm[data-forms] .mf-tiles{grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}@media(max-width:560px){.gvm[data-forms] .mf-tiles{grid-template-columns:1fr 1fr;gap:8px}.gvm[data-forms] .mf-tile{padding:12px}.gvm[data-forms] .mf-tile b{font-size:16px}.gvm[data-forms] .mf-tile span{font-size:13px}}.gvm .mf-tile{display:block;text-align:left;width:100%;font:inherit;cursor:pointer;background:#fff;color:#1F2328;border:2px solid #D8D3CB;border-radius:12px;padding:18px 20px}',
  '.gvm .mf-tile b{display:block;font-size:20px;font-weight:800;color:#9E0F2A}.gvm .mf-tile span{display:block;font-size:14px;margin-top:4px}',
  '.gvm .mf-tile[aria-pressed=true]{background:#9E0F2A;border-color:#9E0F2A;color:#fff}.gvm .mf-tile[aria-pressed=true] b{color:#fff}',
  '.gvm .mf-tile:focus-visible,.gvm .mf-tab:focus-visible,.gvm .mf-b:focus-visible,.gvm .mf-b2:focus-visible,.gvm .mf-yn label:focus-within{outline:3px solid #1D5FA8;outline-offset:2px}',
  '.gvm .mf-card{border:1px solid #D8D3CB;border-radius:12px;padding:20px 22px;margin:0 0 28px;background:#fff}',
  '.gvm .mf-card h2{font-size:20px;margin:0 0 4px}.gvm .mf-card h3{display:block;font-size:16px;margin:0 0 2px}',
  '.gvm .mf-part{border-top:4px solid #F6F4F1;margin:22px 0 0;padding:20px 0 0}',
  '.gvm .mf-head{display:flex;flex-wrap:wrap;gap:6px 24px;background:#F6F4F1;border-radius:8px;padding:10px 14px;font-size:14px;margin:0 0 18px}',
  '.gvm .mf-test{background:#FFF8EC;border:1px solid #F0C98A;border-radius:8px;padding:10px 14px;font-size:14px;margin:0 0 28px}',
  '.gvm .mf-tabs{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 16px}',
  '.gvm .mf-tab{flex:1 1 150px;border:2px solid #9E0F2A;background:#fff;color:#9E0F2A;font:inherit;font-weight:800;font-size:16px;padding:12px 10px;border-radius:10px;cursor:pointer}',
  '.gvm .mf-tab small{display:block;font-weight:600;font-size:13px}.gvm .mf-tab[aria-selected=true]{background:#9E0F2A;color:#fff}',
  '.gvm .mf-row{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;justify-content:space-between;padding:12px 0;border-bottom:1px solid #EEEBE6;font-size:15px}',
  '.gvm .mf-row>span{flex:1 1 240px}.gvm .mf-row small{display:block;color:#5A5F66;font-size:13px}.gvm .mf-row>.mf-pill{flex:0 0 auto}',
  '.gvm .mf-row>span.mf-yn{display:flex;gap:8px;flex:0 0 auto}',
  '.gvm .mf-yn label{border:1px solid #B9B4AC;border-radius:8px;min-width:62px;text-align:center;padding:10px 8px;font-weight:700;cursor:pointer;position:relative}.gvm .mf-yn input{position:absolute;opacity:0}',
  '.gvm .mf-yn label.y{background:#2e7d32;border-color:#2e7d32;color:#fff}.gvm .mf-yn label.n{background:#c62828;border-color:#c62828;color:#fff}',
  '.gvm .mf-in{font:inherit;font-size:16px;padding:10px 12px;border:1px solid #8a8f96;border-radius:8px;width:100%;max-width:340px;box-sizing:border-box;background:#fff;color:#1F2328}',
  '.gvm .mf-b{border:0;font:inherit;background:#9E0F2A;color:#fff;font-weight:800;font-size:17px;padding:15px 26px;border-radius:8px;cursor:pointer;margin-top:18px}.gvm .mf-b[disabled]{background:#6b7280}',
  '.gvm .mf-b2{border:2px solid #2e7d32;background:#fff;color:#1B5E20;font:inherit;font-weight:700;font-size:15px;padding:10px 16px;border-radius:8px;cursor:pointer}',
  '.gvm .mf-q{display:grid;grid-template-columns:26px 1fr auto;gap:4px 10px;align-items:center;padding:12px 0;border-bottom:1px solid #EEEBE6;font-size:15px}.gvm .mf-q>i{font-style:normal;color:#5A5F66;font-weight:700}.gvm .mf-q small{display:block;color:#5A5F66;font-size:13px}.gvm .mf-q small.v{color:#1F2328;font-weight:700;font-size:14px}',
  '.gvm .mf-types{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;border:0;margin:0 0 14px;padding:0}.gvm .mf-types legend{font-weight:700;font-size:15px;padding:0;margin:0 0 8px}.gvm .mf-type{display:block;border:2px solid #D8D3CB;border-radius:10px;padding:12px 14px;cursor:pointer;position:relative;font-size:14px}.gvm .mf-type input{position:absolute;opacity:0}.gvm .mf-type b{display:block;font-size:17px}.gvm .mf-type.on{background:#E4EEF8;border-color:#174A80}.gvm .mf-type.on b:before{content:"\\2713  "}.gvm .mf-type:focus-within{outline:3px solid #1D5FA8;outline-offset:2px}',
  '.gvm .mf-note{background:#FFF8EC;border:1px solid #F0C98A;border-radius:8px;padding:10px 14px;font-size:15px;margin:0 0 14px}',
  '.gvm .mf-auto{display:inline-block;background:#E4EEF8;color:#174A80;border-radius:20px;padding:1px 9px;font-weight:700;font-size:12px;margin-right:6px}.gvm .mf-ans{min-width:132px;text-align:center;border-radius:8px;padding:10px 12px;font-weight:800;background:#E3F0E5;color:#1B5E20;box-sizing:border-box}.gvm .mf-ans.n{background:#c62828;color:#fff}.gvm .mf-ans.w{background:#ECEDEF;color:#1F2328}.gvm .mf-lnk{border:0;background:none;padding:6px 0;font:inherit;font-size:13px;color:#9E0F2A;text-decoration:underline;cursor:pointer}',
  '.gvm .mf-q.stop{background:#fdeaea;margin:0 -10px;padding:12px 10px;border-radius:8px}',
  '@media(max-width:560px){.gvm .mf-q{grid-template-columns:22px 1fr}.gvm .mf-q .mf-yn,.gvm .mf-q .mf-ans{grid-column:2;justify-self:start}}','.gvm .mf-yn{display:flex;gap:8px}',
  '.gvm .mf-err{color:#b71c1c;font-weight:700;margin-top:12px;font-size:15px}',
  '.gvm .mf-out{border-radius:10px;padding:14px 18px;color:#fff;margin-top:18px;font-size:15px}.gvm .mf-out b{display:block;font-size:20px}.gvm .mf-out ul{margin:6px 0 0 18px;padding:0}.gvm .mf-out a{color:#fff!important;font-weight:800}',
  '.gvm .mf-pill{border-radius:20px;padding:4px 12px;font-size:13px;font-weight:700;background:#ECEDEF;color:#1F2328;white-space:nowrap}.gvm .mf-pill.a{background:#fff3e0;color:#8a5000}.gvm .mf-pill.g{background:#E3F0E5;color:#1B5E20}.gvm .mf-pill.r{background:#fdeaea;color:#b71c1c}',
  '.gvm .mf-how ol{margin:8px 0 0 20px;padding:0}.gvm .mf-how li{margin:0 0 8px;font-size:15px}'].join('\n');
  var D=null, view=PUB||location.hash==='#forms'?'forms':'info', tab='office', pick='', err='', out={office:null,spread:null}, busy=false, F={}, names={office:[],spread:[]}, me={office:'',spread:''}, adding={}, type='', got=0;   // type: what the dispatcher has picked on the form
  function blank(k){ F[k]={n:{},t:{}}; } blank('office'); blank('spread');
  // names stay on this phone or computer, never in the page or the register's public address
  try{ var sv=JSON.parse(localStorage.getItem('gvmes.names')||'{}'); ['office','spread'].forEach(function(k){ if(Array.isArray(sv[k])) names[k]=sv[k].slice(0,30); me[k]=names[k][0]||''; }); }catch(e){}
  function keep(){ try{ localStorage.setItem('gvmes.names',JSON.stringify(names)); }catch(e){} }
  function esc(t){ return String(t==null?'':t).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function nice(d){ return d?new Date(d+'T12:00:00').toLocaleDateString('en-NZ',{weekday:'short',day:'numeric',month:'short'}):''; }
  function num(n){ return Number(n).toLocaleString('en-NZ'); }
  var css=document.createElement('style'); css.textContent=CSS; document.head.appendChild(css);
  var root=document.querySelector('.gvm'), cond=document.getElementById('gvmCond'), rules=root&&root.querySelector('.rules'); if(!root||(!cond&&!PUB)) return;
  if(!PUB&&MOVED&&location.hash==='#forms'){ location.replace(PAGE); return; }
  var secs=[].slice.call(root.children), by=function(t){ return secs.filter(function(s){ var h=s.querySelector('h2'); return h&&h.textContent.trim().indexOf(t)===0; })[0]; }, pad=by('Which paddock next'), who=by('Who to call'), prog=document.getElementById('gvmProg');
  if(!PUB){
  (function(){ var w=document.createTreeWalker(root,4), t; while(t=w.nextNode()) if(/WasteCo/.test(t.nodeValue)) t.nodeValue=t.nodeValue.replace(/WasteCo dispatcher/g,'Dispatcher').replace(/WasteCo/g,'the transporter'); })();   // whoever carts it, not one company
  // MES information: OK to apply first, the four rules under the paddocks, real loads, GV1 and GV4 contacts
  if(rules&&pad){ rules.style.marginTop='14px'; pad.appendChild(rules); }
  [].forEach.call(cond.querySelectorAll('.who3 h4'),function(h){ h.textContent=h.textContent.replace(/(WasteCo|Transporter) dispatcher/,'Dispatcher'); });
  [].forEach.call(cond.querySelectorAll('.who3 li'),function(l){ if(/^5 mm or less per application/.test(l.textContent)) l.textContent='5 mm or less per application, no more than 2 a season'; });
  if(prog){ var ph=prog.querySelector('h2'); if(ph) ph.textContent='Loads carted this season'; [].forEach.call(prog.querySelectorAll('li'),function(l){ if(/^Loads are worked out/.test(l.textContent)) l.textContent='Loads are the litres on the job records (Tabula loads tab on the register) divided by the load size. Jobs waiting for their real litres are counted at an estimate.'; }); }
  if(who&&!/GV4/.test(who.textContent)){ var w=who.querySelector('.who'), c1=w&&w.children[0]; if(c1){ [['gv1','GV1'],['gv4','GV4']].forEach(function(x){ var P=CALL[x[0]]; if(!P) return; var n=c1.cloneNode(true), tw=document.createTreeWalker(n,4), t, a=n.querySelector('a');
      while(t=tw.nextNode()) t.nodeValue=t.nodeValue.replace('GV2',x[1]).replace((CALL.gv2||[])[0]||'~',P[0]).replace((CALL.gv2||[])[1]||'~',P[1]);
      if(a) a.setAttribute('href','tel:'+P[1].replace(/ /g,'')); if(x[0]==='gv1') w.insertBefore(n,c1); else w.appendChild(n); }); } }
  }
  // the two tiles, above the heading: the drivers go straight to their form each day
  var hero=root.querySelector('.hero'), info=secs.filter(function(s){ return s!==hero&&s!==rules&&s.tagName!=='STYLE'&&s.tagName!=='SCRIPT'; });
  var tiles=document.createElement('div'); tiles.className='mf-tiles'; root.insertBefore(tiles,hero||root.firstChild);
  var box=document.createElement('div'); box.id='gvmForms'; tiles.parentNode.insertBefore(box,tiles.nextSibling);
  function show(){ if(hero) hero.style.display=view==='info'?'':'none'; info.forEach(function(s){ s.style.display=view==='info'?'':'none'; }); box.style.display=view==='forms'?'':'none';
    var o=D&&D.office, st=!D?'Dispatcher and spreader driver forms':o?(o.allowed?'Dispatcher form done today: MES allowed, '+(o.type||'permitted')+' activity':'Dispatcher form done today: no MES'):'Dispatcher form not done yet today';
    function tile(v,href,t,sub){ var on=view===v; return href?'<a class="mf-tile" href="'+href+'"><b>'+t+'</b><span>'+sub+'</span></a>':'<button class="mf-tile" data-view="'+v+'" aria-pressed="'+on+'"><b>'+t+'</b><span>'+sub+'</span></button>'; }
    tiles.innerHTML=PUB?tile('forms','','Daily dispatch forms',st)+tile('','/farm-information.html','Farm maps','Farm Information page, with a map of each farm')+tile('','/contact-us.html','Contact us','If you need to get hold of anybody')+tile('info',INFO,'MES information','Gladvale members only, needs a login')
      :tile('info','','MES information','Conditions, paddocks, loads, tests, maps and contacts')+tile('forms',MOVED?PAGE:'','Daily dispatch forms',st); }
  tiles.addEventListener('click',function(e){ var b=e.target.closest('[data-view]'); if(!b||PUB) return; view=b.dataset.view; try{ history.replaceState(null,'',location.pathname+location.search+(view==='forms'?'#forms':'')); }catch(z){} show(); tiles.querySelector('[data-view='+view+']').focus(); });
  window.addEventListener('hashchange',function(){ if(PUB) return; var v=location.hash==='#forms'?'forms':'info'; if(v!==view){ view=v; show(); } });

  function yn(form,key,val){ return '<span class="mf-yn" role="group">'+['Yes','No'].map(function(o){ return '<label class="'+(val===o?(o==='Yes'?'y':'n'):'')+'"><input type="radio" name="'+form+key+'" data-f="'+form+'" data-k="'+key+'" value="'+o+'"'+(val===o?' checked':'')+'>'+o+'</label>'; }).join('')+'</span>'; }
  function pill(ok,t){ return '<span class="mf-pill '+(ok?'g':'r')+'">'+(t||(ok?'OK':'Not OK'))+'</span>'; }
  function row(lab,sub,val,p){ return '<div class="mf-row"><span>'+lab+(sub?'<small>'+sub+'</small>':'')+'</span><b>'+val+'</b>'+(p||'')+'</div>'; }
  function link(u,t){ return '<a href="'+u+'" target="_blank" rel="noopener">'+t+'</a>'; }
  function name(f,lab){ var L=names[f], add=adding[f]||!L.length;
    return '<div class="mf-row"><span><label for="'+(add?'mfName':'mfPick')+'">'+lab+'</label><small>'+(add?'Type it once. It stays in the list on this device.':'Remembered on this device')+'</small></span><span style="flex:0 1 340px">'+(add?'<input class="mf-in" id="mfName" autocomplete="off" data-lpignore="true" data-1p-ignore placeholder="First and last name" value="'+esc(me[f])+'">'+(L.length?'<button class="mf-lnk" data-go="nameBack">Back to the list</button>':'')
      :'<select class="mf-in" id="mfPick">'+L.map(function(n){ return '<option'+(n===me[f]?' selected':'')+'>'+esc(n)+'</option>'; }).join('')+'<option value="+">Add a new name…</option></select><button class="mf-lnk" data-go="nameDel">Remove this name</button>')+'</span></div>'; }
  function callHtml(){ return '<div style="margin-top:8px">Call the farmer and the transport office.</div>'; }   // no company names on the public page (Dave, 22 Dec 2026)
  function mailed(o){ return o.mailed?' It has been emailed to Gladvale Farms.':o.mailError?' It saved, but the email did not go.':''; }
  function kind(){ return type||(D.office&&D.office.type)||'permitted'; }
  function TY(k){ return (D.types||{})[k]||{name:'',project:D.project,limit:D.limit,officeAsk:D.officeAsk}; }
  function typePick(){ return '<fieldset class="mf-types"><legend>What type of spreading is it today?</legend>'+[['permitted','Permitted activity','Rule 38. Up to 10 mm, and two months between applications.'],['consented','Consented activity','The resource consent. Up to 5 mm at a time and 10 mm a year, on GV2 and GV3 only.']].map(function(x){ var on=kind()===x[0]; return '<label class="mf-type'+(on?' on':'')+'"><input type="radio" name="mfType" value="'+x[0]+'"'+(on?' checked':'')+'><b>'+x[1]+'</b>'+x[2]+'</label>'; }).join('')+'</fieldset>'
    +(kind()==='consented'?'<div class="mf-note"><b>Do not spread between 5 pm and 8 am, on weekends or on public holidays.</b> The season is 1 October to 31 March.</div>':''); }
  function head(k){ var extra=''; return '<div class="mf-head"><span><b>Project:</b> '+esc(TY(k).project.replace(/^SPM - /,''))+'</span><span><b>Customer:</b> '+esc(D.customer)+'</span><span><b>Date:</b> '+new Date().toLocaleDateString('en-NZ',{weekday:'long',day:'numeric',month:'long',year:'numeric'})+'</span>'+(extra||'')+'</div>'; }
  var LINK={sm:[SRC.sm,'Check on SouthMaps'],tc:[SRC.st,'Check on Environment Southland'],rain:[SRC.rain,'Check Winton']};
  function typed(q){ var v=F.office.t[q.k]; if(v==null||v==='') return null; if(q.pick) return v!==q.pick[0]&&q.ok!==false; v=parseFloat(v); return isNaN(v)?null:q.k==='tc'?v>7:v<20; }
  function ans(f,q){ return q.auto?(q.ok===false||(q.live===false&&typed(q)===false)?'No':'Yes'):F[f].n[q.k]==='No'?'No':'Yes'; }
  function label(x){ var i=D.todo.filter(function(y){ return y.id!=='TEST'&&!(y.blocked.length&&!y.open); }).indexOf(x); return (i<0?'':(i+1)+'. ')+esc(x.pad+', '+x.blockName); }   // the number is the order the farm booked them in
  function leftOff(){ return D.left?'<div class="mf-row"><span><small>'+D.left+(D.left===1?' ready paddock isn\'t':' ready paddocks aren\'t')+' on the consented land, so '+(D.left===1?'it is':'they are')+' left off. The dispatcher can switch today to permitted activity.</small></span></div>':''; }
  function most(t,mm,lab,sub){ return row(lab,sub,num(Math.floor(t.ha*mm*10)*1000)+' litres','<span class="mf-pill">about '+Math.floor(t.ha*mm*1e4/D.loadL)+' loads</span>'); }
  function sofar(t){ var lit=+String(F.spread.litres||'').replace(/[, ]/g,''), all=(+t.open.spread||0)+(lit>0?lit:0), mm=t.ha?Math.round(all/t.ha/1000)/10:null, aim=t.aim, lim=t.limit, con=t.type==='consented';
    if(mm==null||!(lit>0)) return '';
    return '<div class="mf-out '+(mm>aim?'r':'g')+'" style="margin:12px 0" role="status"><b>'+num(all)+' litres on this paddock, '+mm+' mm</b>'+(mm>lim?'Over '+lim+' mm, the most '+(con?'the consent allows':'allowed as a permitted activity')+' on this paddock. Check the litres. If they are right, stop and call the farmer.':mm>aim?'Over '+aim+' mm. Check the litres. If they are right, stop here and call the farmer.':'')+'</div>'; }
  function list(f){ if(f==='office') return TY(kind()).officeAsk; var t=D.todo.filter(function(x){ return x.id===pick; })[0]; return t?t.ask:D.spreadAsk; }
  function nos(f){ return list(f).filter(function(q){ return ans(f,q)==='No'; }); }
  function answers(f){ var o={}; list(f).forEach(function(q){ o[q.k]=ans(f,q); }); return o; }
  function ask(f){ var Q=list(f), eise=Q.filter(function(q){ return !q.add; }), more=Q.filter(function(q){ return q.add; }), i=0;
    function one(q){ i++; var a=ans(f,q), l=LINK[q.k], t=q.live===false?F.office.t[q.k]:null, show=q.live===false?(t?esc(t)+(q.pick?'':' '+q.unit):'Fill in'):q.show?esc(q.show):q.ok==null&&q.auto?'Pick a paddock':a;
      return '<div class="mf-q'+(a==='No'?' stop':'')+'"><i>'+i+'</i><span>'+esc(q.t)
        +(q.auto?'<small>'+(q.live===false?'No live reading just now, so check it and fill it in:':'<span class="mf-auto">Automatic</span>'+esc(q.src||''))+(l?' · '+link(l[0],l[1]):'')+'</small>':'')+(q.rule?'<small>'+esc(q.rule)+'</small>':'')
        +(q.live===false?(q.pick?'<select class="mf-in" style="max-width:220px" aria-label="'+esc(q.t)+'" data-t="'+q.k+'"><option value="">Pick one</option>'+q.pick.map(function(o){ return '<option'+(o===t?' selected':'')+'>'+o+'</option>'; }).join('')+'</select>':'<input class="mf-in" style="max-width:150px" inputmode="decimal" aria-label="'+esc(q.t)+'" data-t="'+q.k+'" value="'+esc(t||'')+'"> '+q.unit):'')+'</span>'
        +(q.auto?'<b class="mf-ans'+(a==='No'?' n':(q.live===false&&!t)||(q.live!==false&&q.ok==null)?' w':'')+'">'+show+'</b>'
          :'<span class="mf-yn" role="group" aria-label="Question '+i+'">'+['Yes','No'].map(function(o){ return '<label class="'+(a===o?(o==='Yes'?'y':'n'):'')+'"><input type="radio" name="'+f+q.k+'" data-f="'+f+'" data-k="'+q.k+'" value="'+o+'"'+(a===o?' checked':'')+'>'+o+'</label>'; }).join('')+'</span>')+'</div>'; }
    return eise.map(one).join('')+(more.length?'<p style="font-weight:700;font-size:15px;margin:20px 0 0">Also checked</p>':'')+more.map(one).join(''); }
  function stop(f){ var x=nos(f), t=D.todo.filter(function(y){ return y.id===pick; })[0], wait=f==='office'&&list(f).filter(function(q){ return q.live===false&&typed(q)==null; }).length;
    if(!x.length&&f==='spread'&&!t) return '<div class="mf-out" style="background:#6b7280"><b>Pick the paddock at the top to finish the checks</b></div>';
    if(!x.length&&wait) return '<div class="mf-out" style="background:#6b7280"><b>Fill in the missing reading above</b></div>';
    return x.length?'<div class="mf-out r" role="alert"><b>'+(f==='office'?'Stop. No MES today.':'Stop. Do not apply MES on this paddock.')+'</b>These answers are No:<ul>'+x.map(function(q){ return '<li>'+esc(q.t)+(q.auto?': '+esc(q.live===false?F.office.t[q.k]+(q.pick?'':' '+q.unit):q.show||q.src||''):'')+'</li>'; }).join('')+'</ul>'+(f==='spread'?callHtml(t?t.block:''):'')+'</div>':'<div class="mf-out g" role="status"><b>'+(f==='office'?'MES applications allowed today: Yes':'All answers are Yes: MES can be applied')+'</b></div>'; }
  function btn(f,go){ var x=nos(f).length; return '<button class="mf-b" data-go="'+go+'"'+(busy?' disabled':'')+'>'+(busy?'Submitting…':x?'Submit as stopped':'Submit form')+'</button>'; }
  function office(){ var h=(D.env||{}).hb||{}, o=out.office;
    if(o) return '<div class="mf-card"><div class="mf-out '+(o.allowed?'g':'r')+'" style="margin:0" role="status"><b>'+(o.allowed?'Submitted. MES applications allowed today: Yes':'Submitted. No MES today.')+'</b>'+(o.allowed?'It is set to '+esc(TY(o.type).name.toLowerCase())+'. The spreader driver can now do the paddock form.':'<ul>'+o.why.map(function(x){ return '<li>'+esc(x)+'</li>'; }).join('')+'</ul>')+mailed(o)+'</div><button class="mf-b2" style="margin-top:16px" data-go="again">Fill it in again</button></div>';
    return '<div class="mf-card"><h2>MES applications: office form</h2><p class="muted" style="margin:0 0 14px">Once a day, before any MES is applied. The live readings are filled in for you. The other answers start at Yes. If one isn\'t right, change it to No and stop.</p>'+typePick()+head(kind())
      +(D.office?'<p style="font-size:15px;margin:0 0 14px">'+pill(D.office.allowed,D.office.allowed?'MES allowed today':'No MES today')+' '+pill(true,TY(D.office.type).name)+' Already submitted at '+esc(D.office.at)+'. Submit again if something changes, or to switch between permitted and consented.</p>':'')
      +ask('office')+'<div id="mfStop">'+stop('office')+'</div>'
      +'<div style="margin-top:14px">'+name('office','Dispatcher\'s name')+'</div><div id="mfBtn">'+btn('office','office')+'</div>'+(err?'<div class="mf-err" role="alert">'+esc(err)+'</div>':'')+'</div>'; }
  function spread(){ var o=out.spread, t=D.todo.filter(function(x){ return x.id===pick; })[0], E_=err?'<div class="mf-err" role="alert">'+esc(err)+'</div>':'';
    var h_='<div class="mf-card"><h2>MES applications: spreader form</h2><p class="muted" style="margin:0 0 14px">For each paddock, before any MES is applied. Every answer starts at Yes, and the ones marked Automatic come from the register. If one isn\'t right, change it to No and stop.</p>'+head(t?t.type:D.type)
      +(o?'<div class="mf-out '+(o.ok?'g':'r')+'" style="margin:0 0 18px" role="status"><b>'+esc(o.head)+'</b>'+(o.why?'<ul>'+o.why.map(function(x){ return '<li>'+esc(x)+'</li>'; }).join('')+'</ul>':'')+(o.text?esc(o.text):'')+mailed(o)+(o.ok?'':callHtml(o.block))+'</div>':'')
      +row('Type of spreading',D.office?'Set by the dispatcher today':'The dispatcher\'s form isn\'t done yet today, so this could change',esc(TY(t?t.type:D.type).name))
      +(D.type==='consented'?'<div class="mf-note" style="margin:14px 0 0"><b>Do not spread between 5 pm and 8 am, on weekends or on public holidays.</b></div>':'')
      +'<div class="mf-row"><span><label for="mfPad">Paddock</label><small>In the order to spread them, 1 is next</small></span><select class="mf-in" id="mfPad"><option value="">Pick a paddock</option>'+D.todo.map(function(x){ return '<option value="'+esc(x.id)+'"'+(x.id===pick?' selected':'')+'>'+(x.id==='TEST'?'Practice paddock (test only)':label(x))+(x.open?' (form done)':x.blocked.length?' (not ready)':'')+'</option>'; }).join('')+'</select></div>'+leftOff()
      +(t?row('Farm name','',esc(t.blockName)+(t.code!==t.blockName?' ('+esc(t.code)+')':'')):'')
      +(t&&t.ha?(t.limit>t.aim?most(t,t.aim,'Aim for no more than this, at '+t.aim+' mm',esc(t.ha)+' ha')+most(t,t.limit,'Permitted activity limit, at '+t.limit+' mm',t.limit<TY('permitted').limit?'The nitrogen limit for the year, after what this paddock has already had':'Never go over this in one application')
        :most(t,t.limit,(t.type==='consented'?'The most the consent allows, at ':'The most this paddock can have, at ')+t.limit+' mm',esc(t.ha)+' ha'+(t.limit<D.rateMax?', after what this paddock has already had this year':'. Never go over this in one application'))):'');
    if(t&&t.open) return h_+'<div class="mf-part"><h3>When you finish this paddock</h3>'+row('Spreader form done','All answers were Yes',esc(nice(t.open.at.slice(0,10))+' '+t.open.at.slice(11))+(t.open.spread?', '+num(t.open.spread)+' litres so far':''),pill(true))
        +'<div class="mf-row"><span><label for="mfLit">Litres spread</label><small>This load, or all loads since your last entry. The rate in mm is worked out for you.</small></span><input class="mf-in" id="mfLit" inputmode="numeric" data-s="litres" value="'+esc(F.spread.litres||'')+'"></div><div id="mfSoFar">'+sofar(t)+'</div>'
        +'<div class="mf-row"><span>Is this paddock finished?</span>'+yn('spread','fin',F.spread.fin||'Yes')+'</div>'
        +'<div class="mf-row"><span><label for="mfRep">Anything to report?</label><small>Spills, cracks or complaints. Leave empty if none.</small></span><input class="mf-in" id="mfRep" data-s="report" value="'+esc(F.spread.report||'')+'"></div>'
        +'<button class="mf-b" data-go="done"'+(busy?' disabled':'')+'>'+(busy?'Submitting…':'Submit litres')+'</button>'+E_+'</div></div>';
    return h_+ask('spread')+'<div id="mfStop">'+stop('spread')+'</div><div style="margin-top:14px">'+name('spread','Driver\'s name')+'</div><p class="muted" style="margin:12px 0 0">Submitting confirms you have checked each of these in the paddock.</p><div id="mfBtn">'+btn('spread','check')+'</div>'+E_+'</div>'; }
  function how(){ var L=function(a){ return '<ol>'+a.map(function(x){ return '<li>'+x+'</li>'; }).join('')+'</ol>'; };
    return '<div class="mf-card mf-how"><h2>MES application and recording process</h2>'
      +'<div class="mf-part"><h3>Farmer</h3>'+L(['Books the paddocks. They come by email and show under "Booked and still to do" here.','Sorts out anything on the farm through the Facebook Messenger group, Gladvale Farms MES Spreading.'])+'</div>'
      +'<div class="mf-part"><h3>Office dispatcher</h3>'+L(['On the morning MES is to be applied, open the Dispatcher tab. Soil moisture, soil temperature and the Winton rain forecast fill in by themselves, marked Automatic.','Pick permitted or consented activity at the top. The questions here and on the driver\'s form follow what you pick. To switch later in the day, submit the form again.','The other answers start at Yes. Change any that is not right to No, then submit the form before any MES is applied.','If any answer is No, stop: no MES that day. If all are Yes, assign the job to the spreading team.'])
      +'<p style="font-size:15px;margin:6px 0 0"><b>To check a reading yourself:</b> '+link(SRC.sm,'soil moisture, pick Heddon Bush')+' · '+link(SRC.st,'soil temperature, Heddon Bush')+' · '+link(SRC.rain,'Winton weather, look at 24-hour precipitation')+'</p></div>'
      +'<div class="mf-part"><h3>Truck driver</h3>'+L(['Fill the truck with MES at the point of origin.','Drive to the property.','Go to the spot inside the farm the farmer has shown you, suitable for transferring sludge and outside all the setback distances. No MES is to be transferred on a public road.','Transfer the MES from the road truck to the spreader.'])+'</div>'
      +'<div class="mf-part"><h3>Spreader driver</h3>'+L(['Go to the correct paddock.','Check each question in the paddock and submit the Spreader driver form before applying MES. If any answer is No, stop. Do not apply MES. Call the farmer and the transport office.','Apply the MES with the spreader\'s GPS guided system: one application of about 3.5 mm and never more than 5 mm, staying out of any orange exclusion buffer areas.','Enter the litres when you finish, then repeat for the next paddock.'])+'</div></div>'; }
  function draw(){ show(); if(!D){ box.innerHTML='<div class="mf-card"><h2>Daily dispatch forms</h2><p class="muted">'+(err?esc(err):'Loading the paddocks and readings…')+'</p></div>'; return; }
    var real=D.todo.filter(function(t){ return t.id!=='TEST'; }), T=[['office','Dispatcher','Once each morning'],['spread','Spreader driver','Every paddock'],['how','How it works','Who does what']];
    box.innerHTML=(D.test?'<div class="mf-test"><b>Test version, please don\'t use it for real spreading yet.</b> Entries are saved as tests and nothing is counted.</div>':'')
      +'<div class="mf-tabs" role="tablist">'+T.map(function(x){ return '<button class="mf-tab" role="tab" aria-selected="'+(tab===x[0])+'" data-tab="'+x[0]+'">'+x[1]+'<small>'+x[2]+'</small></button>'; }).join('')+'</div>'
      +(tab==='office'?office():tab==='spread'?spread():how())
      +'<div class="mf-card"><h2>Booked and still to do</h2><p class="muted" style="margin:0 0 6px">Paddocks picked on the dashboard with no finished job yet.</p>'
      +(real.length?real.map(function(t){ return '<div class="mf-row"><span><b>'+label(t)+'</b><small>Booked for '+esc(nice(t.date))+(t.last?' · last MES '+esc(nice(t.last)):'')+'</small></span><span class="mf-pill '+(t.open?'g':t.blocked.length?'r':'a')+'">'+(t.open?'Form done, spreading':t.state==='progress'?'In progress'+(t.blocked.length?', too soon for more':''):t.blocked.length?'Not ready yet':'Ready to spread')+'</span></div>'; }).join(''):'<p>Nothing is waiting.</p>')+leftOff()+'</div>'; }
  function load(){ return fetch(URL_+'?action=forms',{cache:'no-store'}).then(function(r){ return r.json(); }).then(function(r){ if(!r.ok) throw new Error(r.error); D=r; got=Date.now(); if(cond&&D.env&&D.env.winton!=null) [].forEach.call(cond.querySelectorAll('p,small,span,div'),function(e){ if(!e.children.length||/^P|SMALL$/.test(e.tagName)) [].forEach.call(e.childNodes,function(n){ if(n.nodeType===3&&/24-hour forecast for the farm/.test(n.nodeValue)) n.nodeValue=n.nodeValue.replace('the 24-hour forecast for the farm','the next 24 hours at Winton, from Weather Underground'); }); }); }).catch(function(){ err='The forms could not load. Check your signal and refresh the page.'; }).then(draw); }
  function send(o,done){ if(busy) return; busy=true; err=''; draw(); fetch(URL_,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(o)}).then(function(r){ return r.json(); }).then(function(r){ busy=false; if(!r.ok){ err=r.error||'That did not save'; draw(); return; } done(r); return load().then(function(){ box.scrollIntoView({block:'start'}); }); }).catch(function(){ busy=false; err='That did not save. Check your signal and try again.'; draw(); }); }
  box.addEventListener('click',function(e){ var b=e.target.closest('button'); if(!b||!D) return;
    if(b.dataset.tab){ tab=b.dataset.tab; err=''; draw(); box.querySelector('[data-tab='+tab+']').focus(); return; }
    var g=b.dataset.go; if(!g) return;
    if(g==='again'){ out.office=null; blank('office'); draw(); return; }
    if(g==='check'&&!pick){ err='Pick the paddock first'; draw(); box.querySelector('#mfPad').focus(); return; }
    var f=tab; if(g==='nameBack'){ adding[f]=false; me[f]=names[f][0]||''; draw(); return; }
    if(g==='nameDel'){ names[f]=names[f].filter(function(n){ return n!==me[f]; }); me[f]=names[f][0]||''; keep(); draw(); return; }
    if(g!=='done'){ me[f]=me[f].replace(/\s+/g,' ').trim(); if(!me[f]){ err='Enter your name'; draw(); var n=box.querySelector('#mfName'); if(n) n.focus(); return; } }
    function saved(){ names[f]=[me[f]].concat(names[f].filter(function(n){ return n.toLowerCase()!==me[f].toLowerCase(); })); adding[f]=false; keep(); }
    if(g==='office'){ send({action:'officeForm',by:me.office,type:kind(),n:answers('office'),typed:F.office.t},function(r){ saved(); out.office=r; type=''; blank('office'); }); return; }
    var t=D.todo.filter(function(x){ return x.id===pick; })[0]; if(!t) return;
    if(g==='check'){ out.spread=null;
      send({action:'spreadCheck',id:t.id,by:me.spread,type:t.type,n:answers('spread')},function(r){ saved(); blank('spread'); out.spread=r.clear?{ok:true,head:'Submitted. MES can be applied on this paddock.',text:'Come back here and enter the litres when you finish.',mailed:r.mailed,mailError:r.mailError}:{ok:false,head:'Submitted. Stop, do not apply MES on this paddock.',why:r.why,block:t.block,mailed:r.mailed,mailError:r.mailError}; }); }
    if(g==='done'){ var lit=+String(F.spread.litres||'').replace(/[, ]/g,''); if(!(lit>0)){ err='Enter the litres spread'; draw(); return; } out.spread=null;
      send({action:'spreadDone',form:t.open.form,litres:lit,finished:F.spread.fin!=='No',report:F.spread.report||''},function(r){ blank('spread'); out.spread={ok:!r.over,block:t.block,head:r.over?(r.overText||'over '+D.rateMax+' mm').replace(/^o/,'O')+' on this paddock':r.finished?'Paddock finished':'Litres saved',text:num(r.litres)+' litres, about '+r.loads+(r.loads===1?' load':' loads')+(r.rate!=null?', '+r.rate+' mm':'')+'.',mailed:r.mailed,mailError:r.mailError}; if(r.finished) pick=''; }); } });
  box.addEventListener('change',function(e){ var x=e.target; if(x.name==='mfType'){ type=x.value; err=''; draw(); var y=box.querySelector('[name=mfType]:checked'); if(y) y.focus(); return; }
    if(x.id==='mfPad'){ pick=x.value; blank('spread'); out.spread=null; err=''; draw(); return; }
    if(x.dataset.t&&D){ F.office.t[x.dataset.t]=x.value; draw(); return; }
    if(x.id==='mfPick'){ if(x.value==='+'){ adding[tab]=true; me[tab]=''; draw(); box.querySelector('#mfName').focus(); } else me[tab]=x.value; return; }
    if(x.type==='radio'){ if(x.dataset.k==='fin') F.spread.fin=x.value; else F[x.dataset.f].n[x.dataset.k]=x.value; [].forEach.call(x.closest('.mf-yn').querySelectorAll('label'),function(l){ var i=l.querySelector('input'); l.className=i.checked?(i.value==='Yes'?'y':'n'):''; });
      var A=box.querySelector('#mfStop'), f=x.dataset.f; if(A&&x.dataset.k!=='fin'){ x.closest('.mf-q').className='mf-q'+(x.value==='No'?' stop':''); A.innerHTML=stop(f); box.querySelector('#mfBtn').innerHTML=btn(f,f==='office'?'office':'check'); } } });
  box.addEventListener('input',function(e){ var x=e.target; if(x.id==='mfName') me[tab]=x.value; if(x.dataset.t) F.office.t[x.dataset.t]=x.value; if(x.dataset.s) F.spread[x.dataset.s]=x.value; if(x.id==='mfLit'){ var W=box.querySelector('#mfSoFar'), T=D.todo.filter(function(y){ return y.id===pick; })[0]; if(W&&T&&T.open) W.innerHTML=sofar(T); } });
  document.addEventListener('visibilitychange',function(){ if(!document.hidden&&D&&!busy&&Date.now()-got>12e4) load(); });
  draw(); load().then(function(){ if(view==='forms'&&window.scrollY<50) tiles.scrollIntoView({block:'start'}); });   // a #forms link opens at the tiles, not the photo
})();
