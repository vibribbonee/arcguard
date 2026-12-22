(function(){
  'use strict';
  // ARC Guard TV app. The screen is built from SECTIONS: each section lists its rows, and each
  // row is one setting (toggle or choice), an action or a line of information.
  // Changes save on their own; the background watcher keeps running with the app closed.
  var APP_ID='org.webosbrew.arcguard';
  var DATA='/var/lib/webosbrew/arcguard';
  var HOOK='/var/lib/webosbrew/init.d/50-orgwebosbrew-arcguard';
  var APPDIR='/media/developer/apps/usr/palm/applications/'+APP_ID;
  var WATCH=APPDIR+'/bin/arcguard-watch.sh';
  var $=function(id){return document.getElementById(id);};
  var OUTPUTS=[['external_arc','HDMI ARC / eARC'],['external_optical','Optical'],['bt_soundbar','Bluetooth soundbar'],['lineout','Line out'],['headphone','Headphones'],['tv_speaker','TV speakers']];
  var OTHER={external_speaker:'External speaker',tv_external_speaker:'TV + external speaker',lgSoundSync:'LG Sound Sync',wisa_speaker:'WiSA speaker',tv_speaker_headphone:'TV speakers + headphones',alsa:'Audio device',null:'None',unknown:'Unknown'};
  function outputName(id){var o=OUTPUTS.filter(function(x){return x[0]===id;})[0];return o?o[1]:(OTHER[id]||id||'Unknown');}

  // ---- Talking to the TV (Homebrew Channel root exec) ----------------------------------------
  function sh(s){return "'"+String(s).replace(/'/g,"'\\''")+"'";}
  function rootExec(command,timeoutMs){
    timeoutMs=Number(timeoutMs)||12000;
    var wrapped='( '+command+' ); __ag_rc=$?; printf "\\nARCGUARD_EXIT=%s\\n" "$__ag_rc"';
    return new Promise(function(resolve,reject){
      var done=false,timer=0;
      function finish(result){
        if(done)return;done=true;clearTimeout(timer);
        if(!result||result.returnValue===false||result.error){reject(new Error((result&&(result.errorText||result.error))||'the TV refused the command'));return;}
        var raw=String(result.stdoutString!==undefined?result.stdoutString:(result.stdout||''));
        var m=raw.match(/\r?\n?ARCGUARD_EXIT=(\d+)\s*$/);var out=raw.replace(/\r?\n?ARCGUARD_EXIT=\d+\s*$/,'');
        if(m&&m[1]!=='0'){reject(new Error(String(result.stderrString||'').trim().slice(-200)||'command failed ('+m[1]+')'));return;}
        resolve(out);
      }
      function failed(e){if(done)return;done=true;clearTimeout(timer);reject(new Error((e&&(e.errorText||e.message))||'the TV did not answer'));}
      try{
        if(window.webOS&&webOS.service&&webOS.service.request)webOS.service.request('luna://org.webosbrew.hbchannel.service',{method:'exec',parameters:{command:wrapped},onSuccess:finish,onFailure:failed});
        else if(window.PalmServiceBridge){var bridge=new PalmServiceBridge();bridge.onservicecallback=function(p){try{finish(JSON.parse(p));}catch(e){failed(e);}};bridge.call('luna://org.webosbrew.hbchannel.service/exec',JSON.stringify({command:wrapped}));}
        else{failed(new Error('this only works on the TV'));return;}
      }catch(e){failed(e);return;}
      timer=setTimeout(function(){failed(new Error('the TV did not answer'));},timeoutMs);
    });
  }
  function keyValues(out){var v={};String(out).split(/\r?\n/).forEach(function(line){var i=line.indexOf('=');if(i>0)v[line.slice(0,i).trim()]=line.slice(i+1).trim();});return v;}

  // ---- State ---------------------------------------------------------------------------------
  var DEFAULTS={enabled:'0',target:'external_arc',interval:'3',startup_delay:'20',pause_until:'0'};
  var cfg={};Object.keys(DEFAULTS).forEach(function(k){cfg[k]=DEFAULTS[k];});
  var svc={reachable:false,configured:false,installed:false,running:false,watcherVersion:'',appVersion:'',status:null};
  var ui={section:'sound',busy:false,confirm:'',dirty:false,lastRecovery:0,started:false};
  function nowSeconds(){return Math.floor(Date.now()/1000);}
  function paused(){return Number(cfg.pause_until)>nowSeconds();}
  function clock(sec){var d=new Date(sec*1000);return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');}
  function set(key,value){
    if(!svc.installed){toast('Set up ARC Guard first.','error');return false;}
    value=String(value);if(cfg[key]===value)return false;
    cfg[key]=value;ui.dirty=true;queueSave();render();return true;
  }

  // ---- Row builders --------------------------------------------------------------------------
  function toggle(key,label,extra){return Object.assign({id:key,type:'toggle',label:label,get:function(){return cfg[key]==='1';},set:function(v){set(key,v?'1':'0');}},extra||{});}
  function choice(key,label,options,extra){return Object.assign({id:key,type:'choice',label:label,options:options,get:function(){return cfg[key];},set:function(v){set(key,v);}},extra||{});}
  function action(id,label,value,run,extra){return Object.assign({id:id,type:'action',label:label,value:value,run:run},extra||{});}
  function info(id,label,value,extra){return Object.assign({id:id,type:'info',label:label,value:value},extra||{});}
  function disableAll(rows,off){if(off)rows.forEach(function(r){r.disabled=true;});return rows;}

  // ---- Sections ------------------------------------------------------------------------------
  var SECTIONS=[
    {id:'sound',title:'Sound Out',rows:soundRows},
    {id:'timing',title:'Timing',rows:timingRows},
    {id:'service',title:'TV service',rows:serviceRows}
  ];
  function setupRow(){
    if(!svc.reachable)return action('setup','TV not reachable','Try again',function(){refresh(true);},{warn:true,hint:'Needs Homebrew Channel with root.'});
    if(!svc.installed)return action('setup','Not set up yet','Set up',setUp,{warn:true,hint:'One step: starts ARC Guard with the TV and keeps your current soundbar output.'});
    return null;
  }
  function soundRows(){
    var rows=[toggle('enabled','Guard Sound Out',{hint:'Switches back when the TV changes Sound Out on its own.'}),
      choice('target','Keep on',OUTPUTS,{hint:'Use Switch now to test a new choice.'}),
      action('pause',paused()?'Paused until '+clock(Number(cfg.pause_until)):'Pause for 30 min',paused()?'Resume':'',togglePause,{hint:'For using the TV speakers for a while.'}),
      action('apply','Switch now','',applyNow,{hint:'Sends one switch to the TV, only if Sound Out is different.'})];
    var setup=setupRow();
    return setup?[setup].concat(disableAll(rows,!svc.installed)):rows;
  }
  function timingRows(){
    return disableAll([choice('interval','Check every',[['2','2 s'],['3','3 s'],['5','5 s'],['10','10 s']],{hint:'Faster notices changes sooner.'}),
      choice('startup_delay','Wait after TV start',[['0','No wait'],['10','10 s'],['20','20 s'],['45','45 s'],['90','90 s']],{hint:'Lets the soundbar connect first.'})],!svc.installed);
  }
  function serviceRows(){
    var state=!svc.reachable?'Not reachable':!svc.installed?'Not set up':svc.running?'Running':'Stopped';
    var rows=[svc.reachable?action('service','Watcher',state,setUp,{warn:!svc.installed||!svc.running,hint:'OK sets it up again. Your settings are kept.'})
      :action('service','Watcher','Try again',function(){refresh(true);},{warn:true,hint:'TV not reachable. Needs Homebrew Channel with root.'})];
    if(svc.installed)rows.push(action('remove','Start with the TV',ui.confirm==='remove'?'Press OK again to stop':'On',removeService,{hint:'OK stops ARC Guard starting with the TV.'}));
    if(svc.appVersion)rows.push(info('version','Version','App '+svc.appVersion+(svc.running&&svc.watcherVersion&&svc.watcherVersion!==svc.appVersion?' · watcher '+svc.watcherVersion:'')));
    return rows;
  }

  // ---- Rendering -----------------------------------------------------------------------------
  var currentRows=[],menu=$('menu'),pane=$('pane'),help=$('help');
  function section(){return SECTIONS.filter(function(s){return s.id===ui.section;})[0]||SECTIONS[0];}
  var ICONS={"sound": "<path d=\"M11 5 6 9H3v6h3l5 4z\"/><path d=\"M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13\"/>", "timing": "<circle cx=\"12\" cy=\"13\" r=\"8\"/><path d=\"M12 9v4l2 2M9 2h6\"/>", "service": "<rect x=\"3\" y=\"4\" width=\"18\" height=\"12\" rx=\"2\"/><path d=\"M8 20h8M12 16v4\"/>"};
  function renderMenu(){
    menu.textContent='';
    SECTIONS.forEach(function(s){var b=document.createElement('button');b.innerHTML='<svg class="menu-icon" viewBox="0 0 24 24" aria-hidden="true">'+(ICONS[s.id]||'')+'</svg>';b.appendChild(document.createTextNode(s.title));b.setAttribute('data-section',s.id);b.className=s.id===ui.section?'current':'';
      b.addEventListener('click',function(){select(s.id);b.focus();});b.addEventListener('mousemove',function(){if(document.activeElement!==b)b.focus();});
      b.addEventListener('focus',function(){if(ui.section!==s.id)select(s.id);setHelp('');});menu.appendChild(b);});
  }
  function select(id){ui.section=id;ui.confirm='';pane.scrollTop=0;Array.prototype.forEach.call(menu.children,function(b){b.className=b.getAttribute('data-section')===id?'current':'';});render();}
  function valueText(row){
    if(row.type==='toggle')return row.get()?'On':'Off';
    if(row.type==='choice'){var v=row.get(),o=row.options.filter(function(x){return x[0]===v;})[0];return o?o[1]:v;}
    return typeof row.value==='function'?row.value():row.value;
  }
  function atEnd(row,dir){
    if(row.type==='choice'){var i=row.options.map(function(o){return o[0];}).indexOf(row.get());return dir<0?i<=0:i>=row.options.length-1;}
    if(row.type==='toggle')return dir<0?!row.get():row.get();
    return false;
  }
  function adjustable(row){return row&&!row.disabled&&(row.type==='toggle'||row.type==='choice');}
  function focusable(row){return row.type!=='info'&&!row.disabled;}
  function render(){
    var active=document.activeElement,focusId=active&&active.getAttribute&&active.getAttribute('data-row');
    var keepIndex=focusId?currentRows.filter(focusable).map(function(r){return r.id;}).indexOf(focusId):-1;
    currentRows=section().rows();
    var frag=document.createDocumentFragment(),h=document.createElement('h2');h.textContent=section().title;frag.appendChild(h);
    currentRows.forEach(function(row){
      var el=document.createElement('div');el.className='row '+row.type+(row.disabled?' disabled':'')+(row.warn?' warn':'');el.setAttribute('data-row',row.id);
      if(focusable(row))el.tabIndex=-1;
      var label=document.createElement('span');label.className='label';label.textContent=row.label;
      var value=document.createElement('span');value.className='value';
      var text=document.createElement('span');text.textContent=valueText(row);if(row.type==='toggle'&&row.get())text.className='on';
      if(adjustable(row)){
        var left=document.createElement('span'),right=document.createElement('span');left.textContent='‹';right.textContent='›';
        left.className='arrow'+(atEnd(row,-1)?' end':'');right.className='arrow'+(atEnd(row,1)?' end':'');
        left.addEventListener('click',function(e){e.stopPropagation();adjust(row,-1);});right.addEventListener('click',function(e){e.stopPropagation();adjust(row,1);});
        value.appendChild(left);value.appendChild(text);value.appendChild(right);
      }else{text.className=(text.className+' plain').trim();value.appendChild(text);}
      el.appendChild(label);el.appendChild(value);
      if(focusable(row)){
        el.addEventListener('click',function(){el.focus();press(row);});
        el.addEventListener('mousemove',function(){if(document.activeElement!==el)el.focus({preventScroll:true});});
        el.addEventListener('focus',function(){showHelp(row);});
      }
      frag.appendChild(el);
    });
    frag.appendChild(help);  // the hint sits right under the rows
    pane.textContent='';pane.appendChild(frag);
    // Re-rendering replaces the rows, so put the cursor back where it was. The remote must never lose it.
    if(focusId&&!menu.contains(document.activeElement)){
      var rows=rowElements(),same=pane.querySelector('[data-row="'+focusId+'"]');
      var target=same&&same.tabIndex===-1?same:rows[Math.max(0,Math.min(keepIndex,rows.length-1))];
      if(target)target.focus({preventScroll:true});else focusMenu();
    }
    updateSide();
  }
  function rowElements(){return Array.prototype.slice.call(pane.querySelectorAll('.row[tabindex]'));}
  function rowFor(el){var id=el&&el.getAttribute&&el.getAttribute('data-row');return currentRows.filter(function(r){return r.id===id;})[0];}
  function setHelp(text){help.textContent=text||'';}
  function showHelp(row){setHelp(typeof row.hint==='function'?row.hint():row.hint);}

  // ---- Changing values -----------------------------------------------------------------------
  function adjust(row,dir){
    if(!adjustable(row))return;
    if(row.type==='toggle'){row.set(dir>0);return;}
    var values=row.options.map(function(o){return o[0];}),i=values.indexOf(row.get());
    row.set(values[Math.max(0,Math.min(values.length-1,(i<0?0:i)+dir))]);
  }
  function press(row){
    if(!row||row.disabled)return;
    if(row.type==='toggle')row.set(!row.get());
    else if(row.type==='choice'){var values=row.options.map(function(o){return o[0];});row.set(values[(values.indexOf(row.get())+1)%values.length]);}
    else if(row.type==='action'&&!ui.busy)row.run();
  }

  // ---- Remote navigation ---------------------------------------------------------------------
  function focusMenu(){var b=menu.querySelector('[data-section="'+ui.section+'"]');if(b)b.focus();}
  function enterPane(){var rows=rowElements();if(rows.length)rows[0].focus();}
  document.addEventListener('keydown',function(e){
    var k=e.keyCode,inMenu=menu.contains(document.activeElement),inPane=pane.contains(document.activeElement);
    if(k===461||k===27||k===8){if(inPane){focusMenu();e.preventDefault();}return;}
    if(!inMenu&&!inPane){if((k>=37&&k<=40)||k===13){focusMenu();e.preventDefault();}return;}
    if(inMenu){
      var buttons=Array.prototype.slice.call(menu.children),i=buttons.indexOf(document.activeElement);
      if(k===38&&i>0)buttons[i-1].focus();else if(k===40&&i<buttons.length-1)buttons[i+1].focus();else if(k===39||k===13)enterPane();else return;
      e.preventDefault();return;
    }
    var rows=rowElements(),j=rows.indexOf(document.activeElement),row=rowFor(document.activeElement);
    if(k===38){if(j>0)rows[j-1].focus();}
    else if(k===40){if(j<rows.length-1)rows[j+1].focus();}
    else if(k===37){if(adjustable(row))adjust(row,-1);else focusMenu();}
    else if(k===39){if(adjustable(row))adjust(row,1);}
    else if(k===13){if(!e.repeat)press(row);}
    else return;
    e.preventDefault();
  });

  // ---- Saving --------------------------------------------------------------------------------
  var saveTimer=0,saving=false,savedTimer=0;
  function configText(){return Object.keys(DEFAULTS).map(function(k){return k+'='+cfg[k];}).join('\n')+'\n';}
  function writeConfig(){
    if(Object.keys(cfg).some(function(k){return !/^[a-z0-9_]*$/.test(cfg[k]);}))return Promise.reject(new Error('invalid value'));
    return rootExec('mkdir -p '+sh(DATA)+' && printf %s '+sh(btoa(configText()))+' | base64 -d > '+sh(DATA+'/config.env.new')+' && chmod 600 '+sh(DATA+'/config.env.new')+' && mv '+sh(DATA+'/config.env.new')+' '+sh(DATA+'/config.env'));
  }
  function queueSave(){clearTimeout(saveTimer);saveTimer=setTimeout(flush,600);}
  function flush(){
    if(saving){queueSave();return Promise.resolve();}
    if(!ui.dirty)return Promise.resolve();
    saving=true;ui.dirty=false;
    return writeConfig().then(function(){var s=$('saved');s.hidden=false;clearTimeout(savedTimer);savedTimer=setTimeout(function(){s.hidden=true;},1800);})
      .catch(function(){ui.dirty=true;toast('Not saved yet: the TV didn\'t answer. It retries on its own.','error');setTimeout(function(){refresh();},300);})
      .then(function(){saving=false;});
  }
  function flushNow(){clearTimeout(saveTimer);return flush();}

  // ---- Status --------------------------------------------------------------------------------
  var STATUS_COMMAND='echo AG_OK=1; echo APP_VERSION=$(sed -n \'s/^[[:space:]]*"version":[[:space:]]*"\\([0-9.]*\\)".*/\\1/p\' '+sh(APPDIR+'/appinfo.json')+' | head -n 1); '+
    'if [ -f '+sh(DATA+'/config.env')+' ]; then echo CONFIG_PRESENT=1; sed -n "s/^/CFG_/p" '+sh(DATA+'/config.env')+'; fi; '+
    'if [ -x '+sh(HOOK)+' ] && [ "$(readlink '+sh(HOOK)+' 2>/dev/null)" = '+sh(APPDIR+'/boot.sh')+' ]; then echo INSTALLED=1; else echo INSTALLED=0; fi; '+
    'running=0; pid=$(cat '+sh(DATA+'/watcher.pid')+' 2>/dev/null); case "$pid" in ""|*[!0-9]*) ;; *) if kill -0 "$pid" 2>/dev/null && tr "\\000" " " < "/proc/$pid/cmdline" 2>/dev/null | grep -Fq '+sh(WATCH)+'; then running=1; fi;; esac; echo RUNNING=$running; '+
    'printf "STATUS_JSON=%s\\n" "$(cat '+sh(DATA+'/status.json')+' 2>/dev/null | head -c 2000)"';
  function applyStatus(out){
    var v=keyValues(out);
    svc.reachable=true;svc.configured=v.CONFIG_PRESENT==='1';svc.installed=v.INSTALLED==='1';svc.running=v.RUNNING==='1';svc.appVersion=v.APP_VERSION||'';
    if(!ui.dirty&&!saving)Object.keys(DEFAULTS).forEach(function(k){var x=v['CFG_'+k];if(x!==undefined&&/^[a-z0-9_]*$/.test(x))cfg[k]=x;});
    var st=null;try{st=JSON.parse(v.STATUS_JSON||'');}catch(_){}
    svc.status=st&&typeof st==='object'?st:null;
    svc.watcherVersion=svc.status&&svc.status.version?String(svc.status.version):'';
    return v;
  }
  var refreshing=false;
  function refresh(loud){
    if(refreshing)return Promise.resolve();refreshing=true;
    return rootExec(STATUS_COMMAND).then(function(out){if(!/AG_OK=1/.test(out))throw new Error('no status');applyStatus(out);return repair();})
      .catch(function(e){svc.reachable=false;if(loud)toast('The TV didn\'t answer: '+e.message,'error');})
      .then(function(){
        refreshing=false;if(ui.dirty)queueSave();updateHeader();render();
        // First run: start on the Set up row, so the first OK sets everything up.
        if(!ui.started){ui.started=true;if(svc.reachable&&!svc.installed&&ui.section==='sound'&&menu.contains(document.activeElement))enterPane();}
      });
  }
  // Fix what can be fixed without asking: a stopped watcher is started, and one left running
  // from an older app version is restarted with the new script (at most every 2 minutes).
  function repair(){
    if(!svc.installed||ui.busy)return Promise.resolve();
    var outdated=svc.running&&svc.watcherVersion!==svc.appVersion;
    if(svc.running&&!outdated)return Promise.resolve();
    if(Date.now()-ui.lastRecovery<120000)return Promise.resolve();
    ui.lastRecovery=Date.now();
    return rootExec(stopWatcher()+'; '+sh(APPDIR+'/boot.sh')+' && sleep 1').then(function(){return rootExec(STATUS_COMMAND);}).then(function(out){
      applyStatus(out);
      if(svc.running)toast(outdated?'ARC Guard updated its watcher.':'The watcher had stopped. It\'s running again.','good');
    });
  }
  function stopWatcher(){
    var pidFile=sh(DATA+'/watcher.pid');
    return 'pid=$(cat '+pidFile+' 2>/dev/null); case "$pid" in ""|*[!0-9]*) ;; *) if kill -0 "$pid" 2>/dev/null && tr "\\000" " " < "/proc/$pid/cmdline" 2>/dev/null | grep -Fq '+sh(WATCH)+'; then kill "$pid" 2>/dev/null; fi;; esac; rm -f '+pidFile;
  }
  function updateHeader(){
    var text=!svc.reachable?'TV not reachable':!svc.installed?'Not set up':!svc.running?'Stopped':cfg.enabled!=='1'?'Off':paused()?'Paused':'Guarding';
    $('statusText').textContent=text;
    $('statusDot').className='dot '+(!svc.reachable?'bad':!svc.installed||!svc.running?'warn':cfg.enabled==='1'&&!paused()?'ok':'');
  }
  function updateSide(){
    var st=svc.status&&svc.running?svc.status:null;
    $('side').hidden=!st;
    if(!st)return;
    $('nowOutput').textContent=outputName(st.current);
    $('nowState').textContent=cfg.enabled!=='1'?'Guard off':paused()?'Paused until '+clock(Number(cfg.pause_until))
      :st.current!==cfg.target?'Switching back to '+outputName(cfg.target):'';
    $('nowAction').textContent=st&&st.lastAction?st.lastAction:'';
    var n=st?Number(st.corrections)||0:0;
    $('nowCount').textContent=st?(n===0?'No switches needed':n===1?'Switched back once':'Switched back '+n+' times')+' since the TV started':'';
    $('nowError').textContent=st&&st.lastError?st.lastError:'';
  }

  // ---- Actions -------------------------------------------------------------------------------
  var toastTimer=0;
  function toast(text,kind){var t=$('toast');t.textContent=text;t.className='toast'+(kind?' '+kind:'');t.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(function(){t.hidden=true;},kind==='error'?7000:4000);}
  function busy(label,work){
    if(ui.busy)return Promise.resolve();ui.busy=true;
    return Promise.resolve().then(work).catch(function(e){toast((label?label+': ':'')+e.message,'error');}).then(function(){ui.busy=false;render();});
  }
  function confirmed(id){if(ui.confirm===id){ui.confirm='';return true;}ui.confirm=id;render();setTimeout(function(){if(ui.confirm===id){ui.confirm='';render();}},4000);return false;}
  function currentOutput(){
    return rootExec("luna-send -n 1 -f luna://com.webos.service.apiadapter/audio/getSoundOutput '{}'").then(function(out){
      var r;try{r=JSON.parse(String(out).trim());}catch(_){throw new Error('the TV didn\'t report Sound Out');}
      var current=r&&r.returnValue!==false&&(r.output||r.soundOutput);
      if(!current||current==='unknown'||current==='null')throw new Error('the TV didn\'t report Sound Out');
      return current;
    });
  }
  function setUp(){return busy('Set-up failed',function(){
    var first=!svc.installed&&!svc.configured;
    toast('Setting up ARC Guard…');
    // A new install guards the soundbar output in use now, or HDMI ARC when the TV is on its own speakers.
    return (first?currentOutput().catch(function(){return '';}):Promise.resolve('')).then(function(current){
      if(first){cfg.enabled='1';cfg.pause_until='0';cfg.target=OUTPUTS.some(function(o){return o[0]===current;})&&current!=='tv_speaker'?current:'external_arc';}
      ui.dirty=false;return writeConfig();
    }).then(function(){
      return rootExec('mkdir -p /var/lib/webosbrew/init.d && chmod +x '+sh(APPDIR+'/boot.sh')+' '+sh(WATCH)+' && { '+stopWatcher()+'; } && ln -sfn '+sh(APPDIR+'/boot.sh')+' '+sh(HOOK)+' && '+sh(APPDIR+'/boot.sh')+' && sleep 1',20000);
    }).then(function(){ui.lastRecovery=Date.now();return refresh();}).then(function(){
      if(!svc.running)throw new Error('the watcher didn\'t start');
      toast(first?'Set up. Keeping Sound Out on '+outputName(cfg.target)+'.':'Set up again. Your settings are kept.','good');
    });
  });}
  function removeService(){if(!confirmed('remove'))return;return busy('Couldn\'t stop it',function(){
    return rootExec('rm -f '+sh(HOOK)+'; '+stopWatcher()+'; rm -f '+sh(DATA+'/status.json')).then(function(){return refresh();}).then(function(){toast('ARC Guard no longer starts with the TV. Set it up again to undo.','good');});
  });}
  function togglePause(){
    // The row itself turns into "Paused until …" / Resume, so no toast.
    set('pause_until',paused()?'0':String(nowSeconds()+1800));
    updateHeader();
  }
  function applyNow(){return busy('Switch failed',function(){
    var target=cfg.target;
    return flushNow().then(currentOutput).then(function(current){
      if(current===target){toast('Already on '+outputName(current)+'. Nothing sent.','good');return;}
      // While guarding, a one-shot note stops the watcher sending the same switch at the same time.
      var guard=cfg.enabled==='1'?rootExec('printf %s '+sh(btoa('current='+current+'\ntarget='+target+'\n'))+' | base64 -d > '+sh(DATA+'/request-guard.env')+' && chmod 600 '+sh(DATA+'/request-guard.env')):Promise.resolve();
      return guard.then(function(){return rootExec("luna-send -n 1 -f luna://com.webos.service.apiadapter/audio/changeSoundOutput '{\"output\":\""+target+"\"}'");}).then(function(out){
        if(/"returnValue":\s*true/.test(out)){toast('Switch sent to '+outputName(target)+'.','good');return;}
        var detail=String(out).trim();try{var r=JSON.parse(detail);detail=r.errorText||r.errorCode||detail;}catch(_){}
        throw new Error(detail||'the TV didn\'t confirm');
      }).catch(function(e){return rootExec('rm -f '+sh(DATA+'/request-guard.env')).then(function(){throw e;},function(){throw e;});});
    }).then(function(){return refresh();});
  });}

  // ---- Start ---------------------------------------------------------------------------------
  window.addEventListener('error',function(e){toast('Something went wrong: '+e.message,'error');});
  renderMenu();render();focusMenu();
  refresh();
  setInterval(function(){if(!document.hidden&&!ui.busy&&!saving){refresh();}updateHeader();},5000);
  document.addEventListener('visibilitychange',function(){if(document.hidden)flushNow();else refresh();});
  window.addEventListener('pagehide',function(){flushNow();});
  document.addEventListener('webOSRelaunch',function(){refresh();});
})();
