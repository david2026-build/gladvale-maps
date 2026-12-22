// Dispatcher and spreader driver forms for the MES Application Info page on gladvalefarms.co.nz (Eise Venter's forms and process guide, Rule 38).
// Two tiles at the top switch between the MES information and the forms (also opens on #forms). Saves to the MES Applications Register through
// its web app (apps-script/mes-register.gs). Shows only with ?test in the address until the page sets GVMES_LIVE.
(function(){
  var LIVE=!!window.GVMES_LIVE; if(!LIVE&&!/[?&]test\b/.test(location.search)) return;   // the website turns it on for everyone with GVMES_LIVE
  var URL_='https://script.google.com/macros/s/AKfycbx9o8kCjr3ok4Dnngb100NgP6lc5mNqajcLlSDHcCG1R7NWpLNXZMvYFyJ60g7AQStYkQ/exec';
  var CALL=window.GVMES_CALL||{};   // names and numbers stay on the members-only website page
  var SRC={sm:'https://southmaps.es.govt.nz/localmaps/viewer/?webmap=ec4089b160c44ab3a5fc741ff6c584d8', st:'https://envdata.es.govt.nz/?tab=graph&view=eyJkIjoic29pbC10ZW1wZXJhdHVyZS54bWwiLCJzIjoiQ2VudHJhbCBQbGFpbnMgQXF1aWZlciBhdCBIZWRkb24gQnVzaCIsIm0iOiJTb2lsIFRlbXBlcmF0dXJlICgxMCBjbSkiLCJpIjozNjV9', rain:'https://www.wunderground.com/weather/nz/winton'};
  var CSS=[
  '.gvm .mf-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;margin:0 0 36px}',
  '.gvm .mf-tile{display:block;text-align:left;width:100%;font:inherit;cursor:pointer;background:#fff;color:#1F2328;border:2px solid #D8D3CB;border-radius:12px;padding:18px 20px}',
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
  '.gvm .mf-err{color:#b71c1c;font-weight:700;margin-top:12px;font-size:15px}',
  '.gvm .mf-out{border-radius:10px;padding:14px 18px;color:#fff;margin-top:18px;font-size:15px}.gvm .mf-out b{display:block;font-size:20px}.gvm .mf-out ul{margin:6px 0 0 18px;padding:0}.gvm .mf-out a{color:#fff!important;font-weight:800}',
  '.gvm .mf-pill{border-radius:20px;padding:4px 12px;font-size:13px;font-weight:700;background:#ECEDEF;color:#1F2328;white-space:nowrap}.gvm .mf-pill.a{background:#fff3e0;color:#8a5000}.gvm .mf-pill.g{background:#E3F0E5;color:#1B5E20}.gvm .mf-pill.r{background:#fdeaea;color:#b71c1c}',
  '.gvm .mf-how ol{margin:8px 0 0 20px;padding:0}.gvm .mf-how li{margin:0 0 8px;font-size:15px}'].join('\n');
  var D=null, view=location.hash==='#forms'?'forms':'info', tab='office', pick='', err='', out={office:null,spread:null}, busy=false, F={}, me='';
  function blank(k){ F[k]=k==='office'?{haz:'Yes',human:'Yes'}:{a:[]}; } blank('office'); blank('spread');
  try{ me=localStorage.getItem('gvmes.name')||''; }catch(e){}
  function esc(t){ return String(t==null?'':t).replace(/[&<>"']/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function nice(d){ return d?new Date(d+'T12:00:00').toLocaleDateString('en-NZ',{weekday:'short',day:'numeric',month:'short'}):''; }
  function num(n){ return Number(n).toLocaleString('en-NZ'); }
  var css=document.createElement('style'); css.textContent=CSS; document.head.appendChild(css);
  var root=document.querySelector('.gvm'), cond=document.getElementById('gvmCond'), rules=root&&root.querySelector('.rules'); if(!root||!cond) return;
  var secs=[].slice.call(root.children), by=function(t){ return secs.filter(function(s){ var h=s.querySelector('h2'); return h&&h.textContent.trim().indexOf(t)===0; })[0]; }, pad=by('Which paddock next'), who=by('Who to call'), prog=document.getElementById('gvmProg');
  // MES information: OK to apply first, the four rules under the paddocks, real loads, GV1 and GV4 contacts
  if(rules&&pad){ rules.style.marginTop='14px'; pad.appendChild(rules); }
  [].forEach.call(cond.querySelectorAll('.who3 h4'),function(h){ h.textContent=h.textContent.replace('WasteCo dispatcher','Dispatcher'); });
  [].forEach.call(cond.querySelectorAll('.who3 li'),function(l){ if(/^5 mm or less per application/.test(l.textContent)) l.textContent='3.5 mm or less per application, no more than 2 a season'; });
  if(prog){ var ph=prog.querySelector('h2'); if(ph) ph.textContent='Loads carted this season'; [].forEach.call(prog.querySelectorAll('li'),function(l){ if(/^Loads are worked out/.test(l.textContent)) l.textContent='Loads are the litres on the job records (Tabula loads tab on the register) divided by the load size.'; }); }
  if(who&&!/GV4/.test(who.textContent)){ var w=who.querySelector('.who'), c1=w&&w.children[0]; if(c1){ [['gv1','GV1'],['gv4','GV4']].forEach(function(x){ var P=CALL[x[0]]; if(!P) return; var n=c1.cloneNode(true), tw=document.createTreeWalker(n,4), t, a=n.querySelector('a');
      while(t=tw.nextNode()) t.nodeValue=t.nodeValue.replace('GV2',x[1]).replace((CALL.gv2||[])[0]||'~',P[0]).replace((CALL.gv2||[])[1]||'~',P[1]);
      if(a) a.setAttribute('href','tel:'+P[1].replace(/ /g,'')); if(x[0]==='gv1') w.insertBefore(n,c1); else w.appendChild(n); }); } }
  // the two tiles, right under the heading
  var hero=root.querySelector('.hero'), info=secs.filter(function(s){ return s!==hero&&s!==rules&&s.tagName!=='STYLE'&&s.tagName!=='SCRIPT'; });
  var tiles=document.createElement('div'); tiles.className='mf-tiles'; hero.parentNode.insertBefore(tiles,hero.nextSibling); hero.style.marginBottom='20px';
  var box=document.createElement('div'); box.id='gvmForms'; tiles.parentNode.insertBefore(box,tiles.nextSibling);
  function show(){ info.forEach(function(s){ s.style.display=view==='info'?'':'none'; }); box.style.display=view==='forms'?'':'none';
    var o=D&&D.office, st=!D?'Dispatcher and spreader driver forms':o?(o.allowed?'Dispatcher form done today: MES allowed':'Dispatcher form done today: no MES'):'Dispatcher form not done yet today';
    tiles.innerHTML='<button class="mf-tile" data-view="info" aria-pressed="'+(view==='info')+'"><b>MES information</b><span>Conditions, paddocks, loads, tests, maps and contacts</span></button><button class="mf-tile" data-view="forms" aria-pressed="'+(view==='forms')+'"><b>Daily dispatch forms</b><span>'+st+'</span></button>'; }
  tiles.addEventListener('click',function(e){ var b=e.target.closest('[data-view]'); if(!b) return; view=b.dataset.view; try{ history.replaceState(null,'',location.pathname+location.search+(view==='forms'?'#forms':'')); }catch(z){} show(); tiles.querySelector('[data-view='+view+']').focus(); });
  window.addEventListener('hashchange',function(){ var v=location.hash==='#forms'?'forms':'info'; if(v!==view){ view=v; show(); } });

  function yn(form,key,val){ return '<span class="mf-yn" role="group">'+['Yes','No'].map(function(o){ return '<label class="'+(val===o?(o==='Yes'?'y':'n'):'')+'"><input type="radio" name="'+form+key+'" data-f="'+form+'" data-k="'+key+'" value="'+o+'"'+(val===o?' checked':'')+'>'+o+'</label>'; }).join('')+'</span>'; }
  function pill(ok,t){ return '<span class="mf-pill '+(ok?'g':'r')+'">'+(t||(ok?'OK':'Not OK'))+'</span>'; }
  function row(lab,sub,val,p){ return '<div class="mf-row"><span>'+lab+(sub?'<small>'+sub+'</small>':'')+'</span><b>'+val+'</b>'+(p||'')+'</div>'; }
  function link(u,t){ return '<a href="'+u+'" target="_blank" rel="noopener">'+t+'</a>'; }
  function live(lab,sub,v,txt,ok,key){ return v!=null?row(lab,sub,txt,pill(ok)):'<div class="mf-row"><span>'+lab+'<small>No live reading just now. '+sub+'</small></span><input class="mf-in" style="max-width:150px" inputmode="decimal" aria-label="'+lab+'" data-t="'+key+'" value="'+esc(F.office[key]||'')+'"></div>'; }
  function name(lab){ return '<div class="mf-row"><span><label for="mfName">'+lab+'</label></span><input class="mf-in" id="mfName" autocomplete="name" value="'+esc(me)+'"></div>'; }
  function callHtml(b){ var c=CALL[b]; return '<div style="margin-top:8px">'+(c?'Call '+esc(c[0])+' on <a href="tel:'+c[1].replace(/ /g,'')+'">'+c[1]+'</a>':'Call the farmer')+' and the Horizon Transport office.</div>'; }
  function mailed(o){ return o.sentTo?' Emailed to '+esc(o.sentTo)+'.':o.mailError?' It saved, but the email did not go.':''; }
  function head(extra){ return '<div class="mf-head"><span><b>Project:</b> '+esc(D.project)+'</span><span><b>Customer:</b> '+esc(D.customer)+'</span><span><b>Date:</b> '+new Date().toLocaleDateString('en-NZ',{weekday:'long',day:'numeric',month:'long',year:'numeric'})+'</span>'+(extra||'')+'</div>'; }
  function no(){ var x=(D.reds||[]).slice(); if(F.office.haz==='No') x.push('MES contains a hazardous substance or hazardous waste'); if(F.office.human==='No') x.push('MES includes waste from a human effluent treatment process'); return x; }
  function answer(){ var x=no(); return row('MES applications allowed today?',x.length?x.map(esc).join('<br>'):'Worked out from the answers above',x.length?'No':'Yes','<span class="mf-pill '+(x.length?'r':'g')+'">'+(x.length?'Do not spread':'OK to spread')+'</span>'); }
  function office(){ var e=D.env||{}, h=e.hb||{}, lim=e.hbMax||69, o=out.office, ready=D.todo.filter(function(t){ return t.id!=='TEST'&&!t.blocked.length; });
    if(o) return '<div class="mf-card">'+'<div class="mf-out '+(o.allowed?'g':'r')+'" style="margin:0" role="status"><b>'+(o.allowed?'Submitted: MES is allowed today':'Submitted: no MES today')+'</b>'+(o.allowed?'The spreader driver can now do the paddock checks.':'<ul>'+o.why.map(function(x){ return '<li>'+esc(x)+'</li>'; }).join('')+'</ul>')+mailed(o)+'</div><button class="mf-b2" style="margin-top:16px" data-go="again">Fill it in again</button></div>';
    return '<div class="mf-card"><h2>MES applications: office form</h2><p class="muted" style="margin:0 0 14px">Once a day, on the morning before any MES is applied.</p>'+head()
      +(D.office?'<p style="font-size:15px;margin:0 0 14px">'+pill(D.office.allowed,D.office.allowed?'MES allowed today':'No MES today')+' Already submitted at '+esc(D.office.at)+'. Submit again only if conditions change.</p>':'')
      +'<h3>1. Conditions today</h3><p class="muted" style="margin:0">Filled in for you'+(h.at?', Heddon Bush reading at '+esc(h.at):'')+'.</p>'
      +live('Soil moisture level, Heddon Bush','No Irrigation means no MES. Pulse, Low Rate and Safe for Irrigation are allowed. '+link(SRC.sm,'Check on SouthMaps'),h.sm,(h.rating?esc(h.rating)+'<small>':'')+esc(h.sm)+'% water-filled pores'+(h.rating?'</small>':''),h.sm<=lim&&!/^no\b/i.test(h.rating||''),'sm')
      +live('Soil temperature, Heddon Bush','No MES below 7°C. '+link(SRC.st,'Check on Environment Southland'),h.st,esc(h.st)+'°C',h.st>7,'tc')
      +live('Rain forecast, next 24 hours','No MES at 20 mm or more. This is the farm forecast. '+link(SRC.rain,'Check Winton'),e.rain24,esc(e.rain24)+' mm',e.rain24<20,'rain')
      +'<div class="mf-part"><h3>2. Confirm</h3><p class="muted" style="margin:0">Submitting this form confirms both. Change one to No if it is not right.</p>'
      +'<div class="mf-row"><span>MES does not contain any hazardous substance or hazardous waste</span>'+yn('office','haz',F.office.haz)+'</div>'
      +'<div class="mf-row"><span>MES does not include any waste from a human effluent treatment process</span>'+yn('office','human',F.office.human)+'</div></div>'
      +'<div class="mf-part"><h3>3. Submit</h3><div id="mfAns">'+answer()+'</div>'+row('Paddocks ready for the spreading team','Booked, and two months since the last MES',ready.length?ready.map(function(t){ return esc(t.pad+' '+t.blockName); }).join('<br>'):'None just now')
      +name('Dispatcher\'s name')+'<button class="mf-b" data-go="office"'+(busy?' disabled':'')+'>'+(busy?'Submitting…':'Submit form')+'</button>'+(err?'<div class="mf-err" role="alert">'+esc(err)+'</div>':'')+'</div></div>'; }
  var GRP=[['No visible remains in the paddock from previous applications of',[[0,'Solid animal waste, or vegetative material containing animal excrement'],[1,'Vegetative material']]],['No MES applied within 200 m of',[[2,'Any dwelling or place of assembly']]],['No MES applied within 100 m of',[[3,'Any bore or water abstraction point']]],['No MES applied within 20 m of',[[4,'The property boundary'],[5,'Any natural surface water course'],[6,'Any artificial water course'],[7,'Any wetland']]],['The application',[[8,'Rate is 3.5 mm or less'],[9,'No uncontrolled spills']]]];
  function spread(){ var o=out.spread, t=D.todo.filter(function(x){ return x.id===pick; })[0], E_=err?'<div class="mf-err" role="alert">'+esc(err)+'</div>':'';
    var h_='<div class="mf-card"><h2>MES applications: spreader form</h2><p class="muted" style="margin:0 0 14px">For each paddock, before any MES is applied. If any answer is No, MES must not be applied.</p>'+head()
      +(o?'<div class="mf-out '+(o.ok?'g':'r')+'" style="margin:0 0 18px" role="status"><b>'+esc(o.head)+'</b>'+(o.why?'<ul>'+o.why.map(function(x){ return '<li>'+esc(x)+'</li>'; }).join('')+'</ul>':'')+(o.text?esc(o.text):'')+mailed(o)+(o.ok?'':callHtml(o.block))+'</div>':'')
      +(D.office?'':'<p style="font-size:15px;margin:0 0 14px">'+pill(false,'Wait')+' The dispatcher\'s form hasn\'t been done yet today, so MES can\'t be applied.</p>')
      +'<h3>1. Paddock</h3><div class="mf-row"><span><label for="mfPad">Booked paddock</label></span><select class="mf-in" id="mfPad"><option value="">Pick a paddock</option>'+D.todo.map(function(x){ return '<option value="'+esc(x.id)+'"'+(x.id===pick?' selected':'')+'>'+(x.id==='TEST'?'Practice paddock (test only)':esc(x.pad+', '+x.blockName))+(x.open?' (checks done)':x.blocked.length?' (not ready)':'')+'</option>'; }).join('')+'</select></div>';
    if(!t) return h_+E_+'</div>';
    h_+=row('Farm','',esc(t.blockName)+(t.code!==t.blockName?' ('+esc(t.code)+')':''))+row('Application this season','No more than 2 per paddock',(t.no===1?'1st':t.no===2?'2nd':t.no+'th')+' of 2',pill(t.no<=2))+row('Last MES on this paddock','Two months apart',t.last?esc(nice(t.last)):'None this season',pill(!t.blocked.length))
      +(t.ha?row('Most for this paddock at '+D.depth+' mm',esc(t.ha)+' ha',num(Math.floor(t.ha*D.depth*10)*1000)+' litres','<span class="mf-pill">about '+Math.floor(t.ha*D.depth*1e4/D.loadL)+' loads</span>'):'');
    if(t.open) return h_+'<div class="mf-part"><h3>2. When you finish</h3>'+row('Checks done','',esc(nice(t.open.at.slice(0,10))+' '+t.open.at.slice(11))+(t.open.spread?', '+num(t.open.spread)+' litres so far':''),pill(true))
        +'<div class="mf-row"><span><label for="mfLit">Litres spread</label><small>This load, or all loads since your last entry. The rate in mm is worked out for you.</small></span><input class="mf-in" id="mfLit" inputmode="numeric" data-s="litres" value="'+esc(F.spread.litres||'')+'"></div>'
        +'<div class="mf-row"><span>Is this paddock finished?</span>'+yn('spread','fin',F.spread.fin)+'</div>'
        +'<div class="mf-row"><span><label for="mfRep">Anything to report?</label><small>Spills, cracks or complaints. Leave empty if none.</small></span><input class="mf-in" id="mfRep" data-s="report" value="'+esc(F.spread.report||'')+'"></div>'
        +'<button class="mf-b" data-go="done"'+(busy?' disabled':'')+'>'+(busy?'Submitting…':'Submit litres')+'</button>'+E_+'</div></div>';
    if(t.blocked.length) return h_+'<div class="mf-out r" role="status"><b>Do not spread on this paddock</b>'+t.blocked.map(esc).join('<br>')+callHtml(t.block)+'</div></div>';
    return h_+'<div class="mf-part"><h3>2. Confirm in the paddock</h3><div class="mf-row"><span>Is everything below right?<small>Look first, then change any that are not.</small></span><button class="mf-b2" data-go="all">Yes to all</button></div>'
      +GRP.map(function(g){ return '<p style="font-weight:700;font-size:15px;margin:18px 0 0">'+g[0]+(g[0]==='The application'?'':':')+'</p>'+g[1].map(function(q){ return '<div class="mf-row"><span>'+q[1]+'</span>'+yn('spread',q[0],F.spread.a[q[0]])+'</div>'; }).join(''); }).join('')+'</div>'
      +'<div class="mf-part"><h3>3. Submit</h3>'+name('Driver\'s name')+'<button class="mf-b" data-go="check"'+(busy?' disabled':'')+'>'+(busy?'Submitting…':'Submit checks')+'</button>'+E_+'</div></div>'; }
  function how(){ var L=function(a){ return '<ol>'+a.map(function(x){ return '<li>'+x+'</li>'; }).join('')+'</ol>'; };
    return '<div class="mf-card mf-how"><h2>MES application and recording process</h2><p class="muted" style="margin:0">From Eise Venter\'s guide for Horizon Transport, Lowe Environmental Impact, version 1.1, 22 December 2026.</p>'
      +'<div class="mf-part"><h3>Farmer</h3>'+L(['Books the paddocks. They come by email and show under "Booked and still to do" here.','Sorts out anything on the farm through the Facebook Messenger group, Gladvale Farms MES Spreading.'])+'</div>'
      +'<div class="mf-part"><h3>Office dispatcher</h3>'+L(['On the morning MES is to be applied, open the Dispatcher tab. Soil moisture, soil temperature and rain fill in by themselves.','Check the two waste statements and submit the form before any MES is applied.','Go ahead only if the form says MES is allowed, then assign the job to the spreading team.'])
      +'<p style="font-size:15px;margin:6px 0 0"><b>To check a reading yourself:</b> '+link(SRC.sm,'soil moisture, pick Heddon Bush')+' · '+link(SRC.st,'soil temperature, Heddon Bush')+' · '+link(SRC.rain,'Winton weather, look at 24-hour precipitation')+'</p></div>'
      +'<div class="mf-part"><h3>Truck driver</h3>'+L(['Fill the truck with MES at South Pacific Meats.','Drive to the property.','Go to the spot inside the farm the farmer has shown you, suitable for transferring sludge and outside all the setback distances. No MES is to be transferred on a public road.','Transfer the MES from the road truck to the spreader.'])+'</div>'
      +'<div class="mf-part"><h3>Spreader driver</h3>'+L(['Go to the correct paddock.','Submit the Spreader driver form before applying MES. If any answer is No, do not apply MES. Contact the farmer and the Horizon Transport office.','Apply the MES with the spreader\'s GPS guided system: one application of no more than 3.5 mm, staying out of any orange exclusion buffer areas.','Enter the litres when you finish, then repeat for the next paddock.'])+'</div></div>'; }
  function draw(){ show(); if(!D){ box.innerHTML='<div class="mf-card"><h2>Daily dispatch forms</h2><p class="muted">'+(err?esc(err):'Loading the paddocks and readings…')+'</p></div>'; return; }
    var real=D.todo.filter(function(t){ return t.id!=='TEST'; }), T=[['office','Dispatcher','Once each morning'],['spread','Spreader driver','Every paddock'],['how','How it works','Who does what']];
    box.innerHTML=(D.test?'<div class="mf-test"><b>Test version.</b> Entries are saved as tests. Nothing is counted and no paddock is marked.</div>':'')
      +'<div class="mf-tabs" role="tablist">'+T.map(function(x){ return '<button class="mf-tab" role="tab" aria-selected="'+(tab===x[0])+'" data-tab="'+x[0]+'">'+x[1]+'<small>'+x[2]+'</small></button>'; }).join('')+'</div>'
      +(tab==='office'?office():tab==='spread'?spread():how())
      +'<div class="mf-card"><h2>Booked and still to do</h2><p class="muted" style="margin:0 0 6px">Paddocks picked on the dashboard with no finished job yet.</p>'
      +(real.length?real.map(function(t){ return '<div class="mf-row"><span><b>'+t.pad+'</b> '+esc(t.blockName)+'<small>Booked for '+esc(nice(t.date))+(t.last?' · last MES '+esc(nice(t.last)):'')+'</small></span><span class="mf-pill '+(t.open?'g':t.blocked.length?'r':'a')+'">'+(t.open?'Checks done, spreading':t.state==='progress'?'In progress'+(t.blocked.length?', too soon for more':''):t.blocked.length?'Not ready yet':'Ready to spread')+'</span></div>'; }).join(''):'<p>Nothing is waiting.</p>')+'</div>'; }
  function load(){ return fetch(URL_+'?action=forms',{cache:'no-store'}).then(function(r){ return r.json(); }).then(function(r){ if(!r.ok) throw new Error(r.error); D=r; }).catch(function(){ err='The forms could not load. Check your signal and refresh the page.'; }).then(draw); }
  function send(o,done){ if(busy) return; busy=true; err=''; draw(); fetch(URL_,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(o)}).then(function(r){ return r.json(); }).then(function(r){ busy=false; if(!r.ok){ err=r.error||'That did not save'; draw(); return; } done(r); return load().then(function(){ box.scrollIntoView({block:'start'}); }); }).catch(function(){ busy=false; err='That did not save. Check your signal and try again.'; draw(); }); }
  box.addEventListener('click',function(e){ var b=e.target.closest('button'); if(!b||!D) return;
    if(b.dataset.tab){ tab=b.dataset.tab; err=''; draw(); box.querySelector('[data-tab='+tab+']').focus(); return; }
    var g=b.dataset.go; if(!g) return;
    if(g==='again'){ out.office=null; blank('office'); draw(); return; }
    if(g==='all'){ for(var j=0;j<D.questions.length;j++) F.spread.a[j]='Yes'; err=''; draw(); return; }
    if(g!=='done'&&!me.trim()){ err='Enter your name'; draw(); var n=box.querySelector('#mfName'); if(n) n.focus(); return; }
    if(g==='office'){ send({action:'officeForm',by:me,haz:F.office.haz,human:F.office.human,sm:F.office.sm,tc:F.office.tc,rain:F.office.rain},function(r){ out.office=r; blank('office'); }); return; }
    var t=D.todo.filter(function(x){ return x.id===pick; })[0]; if(!t) return;
    if(g==='check'){ var a=[]; for(var i=0;i<D.questions.length;i++){ if(!F.spread.a[i]){ err='Answer every question'; draw(); return; } a.push(F.spread.a[i]); } out.spread=null;
      send({action:'spreadCheck',id:t.id,by:me,a:a},function(r){ blank('spread'); out.spread=r.clear?{ok:true,head:'OK to spread',text:'Checks saved. Come back here and enter the litres when you finish.'}:{ok:false,head:'Do not spread on this paddock',why:r.why,block:t.block,sentTo:r.sentTo,mailError:r.mailError}; }); }
    if(g==='done'){ var lit=+String(F.spread.litres||'').replace(/[, ]/g,''); if(!(lit>0)){ err='Enter the litres spread'; draw(); return; } if(!F.spread.fin){ err='Say whether the paddock is finished'; draw(); return; } out.spread=null;
      send({action:'spreadDone',form:t.open.form,litres:lit,finished:F.spread.fin==='Yes',report:F.spread.report||''},function(r){ blank('spread'); out.spread={ok:!r.over,block:t.block,head:r.over?'Over '+D.depth+' mm on this paddock':r.finished?'Paddock finished':'Litres saved',text:num(r.litres)+' litres, about '+r.loads+(r.loads===1?' load':' loads')+(r.rate!=null?', '+r.rate+' mm':'')+'.',sentTo:r.sentTo,mailError:r.mailError}; if(r.finished) pick=''; }); } });
  box.addEventListener('change',function(e){ var x=e.target; if(x.id==='mfPad'){ pick=x.value; blank('spread'); out.spread=null; err=''; draw(); return; }
    if(x.type==='radio'){ if(x.dataset.f==='office') F.office[x.dataset.k]=x.value; else if(x.dataset.k==='fin') F.spread.fin=x.value; else F.spread.a[+x.dataset.k]=x.value; [].forEach.call(x.closest('.mf-yn').querySelectorAll('label'),function(l){ var i=l.querySelector('input'); l.className=i.checked?(i.value==='Yes'?'y':'n'):''; });
      var A=box.querySelector('#mfAns'); if(A&&x.dataset.f==='office') A.innerHTML=answer(); } });
  box.addEventListener('input',function(e){ var x=e.target; if(x.id==='mfName'){ me=x.value; try{ localStorage.setItem('gvmes.name',me); }catch(z){} } if(x.dataset.t) F.office[x.dataset.t]=x.value; if(x.dataset.s) F.spread[x.dataset.s]=x.value; });
  draw(); load().then(function(){ if(view==='forms'&&window.scrollY<50) tiles.scrollIntoView({block:'start'}); });   // a #forms link opens at the tiles, not the photo
})();
