const { inBrowser } = require('./fixture-browser.cjs');
const module_ = String.raw`
import React from 'react';import {createRoot} from 'react-dom/client';
import '/styles/tokens.css';import '/styles/themes.css';import '/styles/motion.css';import '/styles/global.css';import '/styles/components.css';import '/styles/terminal.css';import '/styles/primitives.css';import '/styles/folder-picker.css';
import '@xterm/xterm/css/xterm.css';
const nothing=base=>new Proxy(base,{get(t,k){if(k in t)return t[k];if(typeof k!=='string'||k==='then'||k==='toJSON')return undefined;return()=>k.startsWith('on')?()=>{}:Promise.resolve(null);}});
const f=window.__fixture={asked:[],made:[],hear:new Set()};
const copy=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
if(location.search.includes('there')){
 const data=new Set(),old=new Date(Date.now()-3600000).toISOString();
 f.saved=[{id:'kept-1',name:'Harbour notes',lastOpened:old,pinned:false,projectId:null,projectName:null}];
 window.spalestudio=nothing({request:async(method,params,conn)=>{const own=method.startsWith('bridge.')?null:f.page;return own?own(method,params,conn):window.spalestudio[method.slice(7)](...(params.args??[]));},answerRequests:run=>{f.page=run;},floatGetIds:async()=>[],onRemoteRequest:cb=>{f.request=cb;return()=>{}},remoteControlReply:async(conn,body)=>{parent.__fixture.arrive(copy(body));return true;},
  remoteControlNotify:async e=>{parent.__fixture.arrive({event:copy(e)});},getSettings:async()=>null,getHomePath:async()=>'C:\\Users\\harbour',getPlatform:async()=>'win32',
  remotePathsReal:async list=>list.map(path=>{const there=!path.includes('Nowhere'),file=/\.\w+$/.test(path);return{path,real:there?path:null,exists:there,directory:there&&!file,file:there&&file,link:false,wide:false};}),
  onTerminalData:cb=>{data.add(cb);return()=>data.delete(cb)},terminalWrite:async()=>true,terminalResize:async()=>true,
  terminalDetectShells:async()=>[{id:'powershell',name:'PowerShell',path:'powershell.exe',isDefault:true}],detectShells:async()=>[],
  terminalCreate:async p=>{if(f.refuse)throw new Error(f.refuse);f.made.push(copy(p));const id='made-'+f.made.length;return{id,type:p.type??'terminal',name:p.name??'Terminal',cwd:p.cwd??'C:\\Users\\harbour',shell:'powershell.exe',createdAt:Date.now(),isActive:true};},
  workspaceList:async()=>f.saved,workspacePresets:async()=>f.saved.map(w=>({id:w.id,name:w.name,terminals:3})),
  workspaceSaveAs:async(name,state)=>{const w={...state,id:'new-1',name,lastOpened:new Date().toISOString()};f.saved.push({id:w.id,name,lastOpened:w.lastOpened,pinned:false,projectId:null,projectName:null});return w;}});
 const {useOpenWorkspacesStore}=await import('/stores/open-workspaces-store.ts');
 const {useTerminalStore}=await import('/stores/terminal-store.ts');
 const {useEnhancedWorkspaceStore}=await import('/stores/enhanced-workspace-store.ts');
 const {useSettingsStore}=await import('/stores/settings-store.ts');
 useSettingsStore.setState({loaded:true});
 useEnhancedWorkspaceStore.setState({workspaceCreator:async()=>true,liveStateProvider:()=>({terminalConfigs:useTerminalStore.getState().sessions.map(s=>({id:s.id,name:s.name})),terminalSessionIds:useTerminalStore.getState().sessions.map(s=>s.id)}),
  openWorkspace:async id=>{f.opened=id;useTerminalStore.setState(s=>({sessions:s.sessions.map(one=>one.workspaceId?one:{...one,workspaceId:'new-1'})}));useEnhancedWorkspaceStore.setState({currentWorkspaceId:id});for(const n of[1,2,3])useTerminalStore.setState(s=>({sessions:[...s.sessions,{id:'kept-t'+n,type:'terminal',name:'Kept '+n,cwd:'C:\\work',shell:'powershell.exe',createdAt:Date.now(),isActive:true,workspaceId:id}]}));return true;}});
 f.rows=useOpenWorkspacesStore;f.terminals=useTerminalStore;f.spaces=useEnhancedWorkspaceStore;
 const {WorkspaceRail}=await import('/components/workspace/WorkspaceRail.tsx');
 createRoot(document.getElementById('root')).render(React.createElement(WorkspaceRail));
 f.fresh=()=>{window.dispatchEvent(new CustomEvent('spalestudio:new-workspace'));};
 const {installRemoteControl}=await import('/lib/remote-control.ts');installRemoteControl();
 f.ready=true;
}else{
 let seq=0;const waits=new Map();
 f.arrive=body=>{if(body.event){for(const one of[...f.hear])one({computer:'Harbour',event:body.event});return;}
  const one=waits.get(body.id);waits.delete(body.id);if(!one)return;body.error!==undefined?one.no(new Error(body.error)):one.yes(body.result);};
 window.spalestudio=nothing({getSettings:async()=>null,remoteConnect:async()=>({}),remoteSeen:async()=>({}),onRemoteEvent:cb=>{f.hear.add(cb);return()=>f.hear.delete(cb)},showConfirmDialog:async()=>true,
  sshAgentClis:async()=>['claude','codex'],sshFilesList:async(reach,key,path)=>({path:path||'/C:/work',entries:[]}),
  remoteCall:async(name,method,params)=>{f.asked.push([method,copy(params)]);if(f.older&&/^workspaces\.(saved|start|openSaved)$/.test(method))throw new Error('This SpaleStudio does not do that.');
   const id=++seq;const answer=await new Promise((yes,no)=>{waits.set(id,{yes,no});f.harbour.request({conn:7,request:copy({id,method,params})});});
   if(f.older&&method==='workspaces.list')for(const one of answer.workspaces)delete one.setup;return answer;}});
 Object.defineProperty(f,'harbour',{get:()=>document.querySelector('iframe').contentWindow.__fixture});
 const {useSettingsStore}=await import('/stores/settings-store.ts');
 const harbour={id:'harbour',name:'Harbour',host:'192.168.50.9',user:'me'};
 useSettingsStore.setState(s=>({loaded:true,settings:{...s.settings,sshComputers:[harbour]}}));
 const {useOtherSpaces}=await import('/lib/other-spaces.ts');
 f.version=version=>useOtherSpaces.setState({asked:true,computers:[{id:'harbour',name:'Harbour',state:'on',version,spaces:[],chats:[]}]});f.version('1.8.107');f.others=useOtherSpaces;
 const {RemoteStudio,useRemoteStudio}=await import('/components/workspace/RemoteStudio.tsx');f.page=useRemoteStudio;
 f.draft=()=>f.harbour.rows.getState().entries.find(e=>e.spaceDraftId);
 f.open=row=>{useRemoteStudio.getState().open(harbour,{id:row.key,name:row.name,terminals:[],shells:[],swarm:null});return true;};
 f.button=(text,within='body')=>[...document.querySelectorAll(within+' button')].find(b=>(b.textContent.trim()===text||b.getAttribute('aria-label')===text)&&b.getClientRects().length);
 f.press=(text,within)=>{const b=f.button(text,within);if(!b||b.disabled)return false;b.click();return true;};
 f.did=m=>f.asked.filter(a=>a[0]===m).map(a=>a[1]);
 const frame=document.createElement('iframe');frame.style.cssText='position:fixed;left:0;top:2000px;width:1100px;height:800px;border:0';frame.src=location.pathname+'?there';document.body.append(frame);
 createRoot(document.getElementById('root')).render(React.createElement('div',{className:'app-main',style:{position:'relative',width:1180,height:760,background:'var(--bg-primary)'}},React.createElement(RemoteStudio)));
 f.ready=true;
}`;

void inBrowser({ name: 'remote-space-start', port: 5301, module: module_, viewport: [1200, 800], packages: ['zustand', '@xterm/xterm', '@xterm/addon-serialize', '@xterm/addon-webgl', '@xterm/addon-fit', '@xterm/addon-search', '@xterm/addon-web-links'], run: async ({ check, evaluate, settle, shot, theme, delay }) => {
  const page = `(document.querySelector('.rst')?.textContent??'')`;
  await settle(`!!__fixture.harbour?.ready`, 75000);
  await evaluate(`__fixture.harbour.fresh();true`);
  await settle(`!!__fixture.draft()`);
  await evaluate(`__fixture.open(__fixture.draft())`);
  await settle(`document.querySelectorAll('.rst .svl-row').length===1`, 8000);
  await check('A SpaleSpace that is only opened there shows what a new one shows here: New SpaleSpace and the saved ones of that computer', `(()=>{const t=${page};return (!!__fixture.button('New SpaleSpace','.rst')&&t.includes('Harbour notes')&&t.includes('3 shells')&&t.includes('Saved history')&&!t.includes('Nothing is open in it'))||t.slice(0,500)})()`);
  await check('Its head says so too, and a saved one is not deleted from here', `(document.querySelector('.rst-title b').textContent==='New SpaleSpace'&&!__fixture.button('Edit SpaleSpace','.rst')&&!__fixture.button('Delete Harbour notes','.rst'))||document.querySelector('.rst-hd').textContent`);
  await check('The sidebar is told that it is not started', `__fixture.others.getState().computers[0].spaces.some(s=>s.setup===true)||JSON.stringify(__fixture.others.getState().computers[0].spaces)`);
  await shot('new', '.rst');
  await theme('light');
  await shot('new-light', '.rst');
  await theme('graphite');
  await evaluate(`__fixture.press('New SpaleSpace','.rst')`);
  await settle(`!!document.querySelector('.wed')`);
  await evaluate(`(()=>{const i=document.querySelector('.wed-input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'Harbour notes');i.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
  await delay(80);
  await check('A name that is taken there is refused before anything starts', `document.querySelector('.wed-ft .is-primary').disabled===true`);
  await evaluate(`(()=>{const i=document.querySelector('.wed-input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,'Boats');i.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
  await evaluate(`__fixture.press('2 shells','.wed')`);
  await delay(80);
  await shot('make', '.rst');
  await evaluate(`__fixture.harbour.refuse='No room for another terminal.';__fixture.press('Open on Harbour','.wed')`);
  await settle(`!!document.querySelector('.wed-error')`, 9000);
  await check('When it cannot start there, the reason is said here and nothing is lost', `(()=>{const w=document.querySelector('.wed');return (w.querySelector('.wed-error').textContent.includes('No room for another terminal.')&&w.querySelector('.wed-input').value==='Boats'&&!!__fixture.draft())||w.textContent.slice(-300)})()`);
  await evaluate(`__fixture.harbour.refuse='';__fixture.key=__fixture.draft().key;__fixture.press('Open on Harbour','.wed')`);
  await settle(`document.querySelectorAll('.rst-tile').length===2`, 12000);
  await delay(300);
  await check('Started from here, it runs in the SpaleStudio there, and its terminals come here live', `(()=>{const h=__fixture.harbour,row=h.rows.getState().entries.find(e=>e.key===__fixture.key);return (h.made.length===2&&h.terminals.getState().sessions.length===2&&row&&!row.spaceDraftId&&document.querySelectorAll('.rst-tile').length===2&&!document.querySelector('.wed')&&__fixture.did('terminal.watch').length>=2)||JSON.stringify([h.made,row,${page}.slice(0,300)])})()`);
  await check('With the name given to it', `(document.querySelector('.rst-title b').textContent==='Boats'&&__fixture.harbour.saved.some(s=>s.name==='Boats'))||JSON.stringify([document.querySelector('.rst-title b').textContent,__fixture.harbour.saved])`);
  await shot('started', '.rst');

  await evaluate(`__fixture.harbour.fresh();true`);
  await settle(`!!__fixture.draft()`);
  await evaluate(`__fixture.open(__fixture.draft())`);
  await settle(`document.querySelectorAll('.rst .svl-row').length===2`, 8000);
  await evaluate(`(()=>{const h=__fixture.harbour,row=__fixture.draft();h.terminals.setState(s=>({sessions:[...s.sessions,{id:'own-1',type:'terminal',name:'Made there',cwd:'C:\\\\work',shell:'powershell.exe',createdAt:Date.now(),isActive:true,workspaceId:'own'}]}));h.rows.setState(s=>({entries:s.entries.map(e=>e.key===row.key?{...e,spaceDraftId:undefined,workspaceId:'own',name:'Own'}:e)}));return true})()`);
  await settle(`document.querySelectorAll('.rst-tile').length===1`, 6000);
  await check('Started there, it is here at once, live', `(document.querySelectorAll('.rst-tile').length===1&&${page}.includes('Made there')&&document.querySelector('.rst-title b').textContent==='Own')||${page}.slice(0,300)`);

  await evaluate(`__fixture.harbour.fresh();true`);
  await settle(`!!__fixture.draft()`);
  await evaluate(`__fixture.open(__fixture.draft())`);
  await settle(`document.querySelectorAll('.rst .svl-row').length===2`, 8000);
  await evaluate(`[...document.querySelectorAll('.rst .svl-row')].find(n=>n.textContent.includes('Harbour notes')).querySelector('.svl-act.is-open').click();true`);
  await settle(`document.querySelectorAll('.rst-tile').length===3`, 8000);
  await check('A saved one opens there, and is here with its terminals', `(__fixture.harbour.opened==='kept-1'&&document.querySelectorAll('.rst-tile').length===3&&document.querySelector('.rst-title b').textContent==='Harbour notes')||JSON.stringify([__fixture.harbour.opened,${page}.slice(0,300)])`);

  await check('What makes no sense is refused there', `(async()=>{
    const ask=async(method,params)=>{try{await window.spalestudio.remoteCall('Harbour',method,params);return null}catch(e){return e.message}};
    __fixture.harbour.fresh();await new Promise(r=>setTimeout(r,300));
    const id=__fixture.draft().key,made=__fixture.harbour.made.length;
    const said=[await ask('workspaces.start',{workspaceId:'nothing',count:1}),await ask('workspaces.start',{workspaceId:__fixture.key,count:1}),await ask('workspaces.start',{workspaceId:id,count:0}),await ask('workspaces.start',{workspaceId:id,count:31}),
      await ask('workspaces.start',{workspaceId:id,count:1,allocation:{claude:2}}),await ask('workspaces.start',{workspaceId:id,count:1,allocation:{'no-such-agent':1}}),await ask('workspaces.start',{workspaceId:id,count:1,permission:'everything'}),await ask('workspaces.start',{workspaceId:id,count:1,cwd:'C:/Nowhere/at-all'}),await ask('workspaces.start',{workspaceId:id,count:1,cwd:'C:/Boats/list.txt'}),await ask('workspaces.openSaved',{workspaceId:id,savedId:'not-saved'})];
    return (said.every(Boolean)&&__fixture.harbour.made.length===made)||JSON.stringify(said)})()`);

  await evaluate(`__fixture.older=true;__fixture.version('1.8.104');__fixture.page.getState().close();true`);
  await evaluate(`__fixture.open(__fixture.draft())`);
  await settle(`document.querySelectorAll('.rst .svl-row').length===2`, 8000);
  await check('An older SpaleStudio there shows the same, with starting held back and the reason', `(()=>{const t=${page};return (t.includes('Harbour notes')&&t.includes('Update SpaleStudio on Harbour')&&__fixture.button('New SpaleSpace','.rst').disabled&&document.querySelector('.rst .svl-act.is-open').disabled)||t.slice(0,500)})()`);
  await shot('older', '.rst');
  await evaluate(`(()=>{const h=__fixture.harbour,key=__fixture.draft().key;h.rows.setState(s=>({entries:s.entries.map(r=>r.key===key?{...r,key:'row-made-again',spaceDraftId:undefined,workspaceId:'theirs',workspaceName:'Tides',name:'Tides'}:r),activeKey:'row-made-again'}));h.terminals.setState(s=>({sessions:[...s.sessions,{...s.sessions[0],id:'theirs-1',name:'Tide one',workspaceId:'theirs'}]}));return true})()`);
  await settle(`document.querySelectorAll('.rst-tile').length===1`, 9000);
  await check('Started on that computer meanwhile, it is here with its terminal, also when its row there is a new one', `(document.querySelectorAll('.rst-tile').length===1&&document.querySelector('.rst-title b').textContent==='Tides')||${page}.slice(0,300)`);
} });
