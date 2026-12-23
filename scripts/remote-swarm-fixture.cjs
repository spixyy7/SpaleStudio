module.exports = String.raw `
import '/styles/tokens.css';import '/styles/themes.css';import '/styles/motion.css';import '/styles/global.css';import '/styles/components.css';import '/styles/terminal.css';import '/styles/primitives.css';import '/styles/folder-picker.css';
import '@xterm/xterm/css/xterm.css';
const nothing=base=>new Proxy(base,{get(t,k){if(k in t)return t[k];if(typeof k!=='string'||k==='then'||k==='toJSON')return undefined;return()=>k.startsWith('on')?()=>{}:Promise.resolve(null);}});
const f=window.__fixture={native:[],did:[],asked:[],hear:new Set()};
const copy=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
const there=location.search.includes('there');
if(there){
 const root='C:\\work\\harbour',now=Date.now();
 const data=new Set();
 f.files={};
 window.spalestudio=nothing({request:undefined,onRemoteRequest:cb=>{f.request=cb;return()=>{}},remoteControlReply:async(conn,body)=>{parent.__fixture.arrive(copy(body));return true;},
  remoteControlNotify:async e=>{parent.__fixture.arrive({event:copy(e)});},
  getSettings:async()=>null,getHomePath:async()=>'C:\\Users\\harbour',getPlatform:async()=>'win32',
  onTerminalData:cb=>{data.add(cb);return()=>data.delete(cb)},terminalWrite:async(id,text)=>{f.native.push(['terminalWrite',id,text]);return true;},
  terminalResize:async(id,cols,rows)=>{f.native.push(['terminalResize',id,cols,rows]);return true;},
  providerHistoryRead:async({id,cursor})=>{const all=f.talks?.[id];if(!all)throw new Error('Provider conversation not found');return{messages:all.slice(Number(cursor)||0),nextCursor:String(all.length),more:false};},
  terminalHistoryClaim:async()=>({ok:true}),agentSessionHistory:async()=>({ok:true}),terminalContinuation:async key=>({historyKey:key,archiveIds:[]}),
  fsStat:async p=>/\.\w+$/.test(p)?{exists:true,isFile:true,isDirectory:false,size:24,modifiedAt:now}:{exists:true,isFile:false,isDirectory:true,size:0,modifiedAt:now},
  fsReadFile:async p=>({content:'const boats = [\'two\'];\n',encoding:'utf-8',size:24,modifiedAt:now,path:p,isBinary:false}),
  fsReadDirectory:async p=>p===root?[{name:'boats.ts',path:root+'\\boats.ts',isDirectory:false,isFile:true,size:24,modifiedAt:now}]:[],
  fsWatchTree:async()=>({success:true,watchId:'tree1'}),
  onClaudeHookEvent:cb=>{(f.hooks??=new Set()).add(cb);return()=>f.hooks.delete(cb)},
  gitIsRepo:async p=>{f.native.push(['gitIsRepo',p]);return true;},gitDiscoverRepository:async p=>({repoRoot:p}),
  gitDiscoverRepositories:async p=>[{path:p,isRepository:true,repoRoot:p,branch:'harbour-main',head:'abc1234',warnings:[]}],
  gitGetStatus:async p=>{f.native.push(['gitGetStatus',p]);return{root:p,name:'harbour',currentBranch:'harbour-main',files:[{path:'boats.ts',name:'boats.ts',oldPath:null,status:'modified',area:'unstaged',additions:2,deletions:1}],remotes:[],ahead:0,behind:0,isClean:false,hasConflicts:false};},
  remotePathsReal:async list=>list.map(path=>({path,real:path,exists:true,directory:!/\.\w+$/.test(path),file:/\.\w+$/.test(path),link:false,wide:false})),
  fsWriteFileBase64:async(p,d)=>{f.files[p]=d;return{success:true};},
  cliPreparationStatus:async()=>({ready:true,status:'ready',providers:{}}),cliResolve:async()=>({claude:'claude'}),
  resourceSnapshot:async()=>({pressure:'normal',behavior:'balanced',settings:{maxLogicalAgents:100},system:{},budgets:{},agents:[],queue:[],resources:[],actions:[]}),boardTasksGet:async()=>[],boardProjectsGet:async()=>[],memoryNotesGet:async()=>[],memoryHubsGet:async()=>[]});
 const {useSwarmStore}=await import('/stores/swarm-store.ts');
 const {useTerminalStore,terminalInstances,terminalSerializeAddons}=await import('/stores/terminal-store.ts');
 const {useNotificationStore}=await import('/stores/notification-store.ts');
 const {useToastStore}=await import('/stores/toast-store.ts');
 const {swarmController}=await import('/lib/swarm/controller.ts');
 const {agentSessions}=await import('/lib/remote-sessions.ts');
 const talk=await import('/lib/tile-conversation.ts');
 f.talks={};f.talkOf=(session,cli,id,messages)=>{f.talks[id]=messages;talk.seedTileConversation(session,session,cli,id);return true;};f.turn=(session,cli,state)=>talk.observeTileTurnState(session,session,cli,state,Date.now());
 f.screens=(await import('/lib/agent-screen.ts')).useAgentScreenStore;
 const io=await import('/lib/terminal-io.ts');
 f.lent=await import('/lib/lent-size.ts');
 const {Terminal}=await import('@xterm/xterm');const {SerializeAddon}=await import('@xterm/addon-serialize');
 const agent=(ws,n,label,role,cli,o={})=>({id:ws+'-a'+n,workspaceId:ws,label,role,agentType:cli,autoApprove:false,launchMode:'normal',status:'running',paneId:'p'+n,sessionId:ws+'-s'+n,historyKey:ws+'-h'+n,cwd:root,startedAt:now-60000,createdAt:now-60000,lastActivityAt:now,...o});
 const message=(ws,n,from,text,o={})=>({id:ws+'-m'+n,workspaceId:ws,fromAgentId:ws+'-a'+from,fromAgentLabel:from===1?'Coordinator':'Builder 1',content:text,timestamp:now-50000+n*1000,type:'message',read:false,sig:'secret-signature',...o});
 const record=(ws,name,o={})=>({workspaceId:ws,name,rootPath:root,goal:'Rebuild the harbour page and check it on a phone.',supportingKnowledge:[],selectedSkills:[],status:'active',createdAt:now-120000,projectId:null,mailSecret:'never-sent',
  agents:[agent(ws,1,'Coordinator','coordinator','claude',{activityText:'Reading the plan',currentTaskId:ws+'-t1'}),agent(ws,2,'Builder 1','builder','codex',{currentTaskId:ws+'-t2',activityText:'Editing boats.ts'}),agent(ws,3,'Reviewer 1','reviewer','claude',{status:'standby',sessionId:undefined})],
  messages:[message(ws,1,1,'Take the list of boats first.',{toAgentId:ws+'-a2',toAgentLabel:'Builder 1'}),message(ws,2,2,'The list is in, the page is next.',{toAgentId:ws+'-a1',toAgentLabel:'Coordinator'})],
  goals:[{id:ws+'-g',workspaceId:ws,title:'A page for the boats',status:'active',createdAt:now-90000,updatedAt:now}],
  tasks:[['t1','Write the plan','done','Coordinator'],['t2','Build the list of boats','building','Builder 1'],['t3','Check it on a phone','open']].map(([id,title,status,who])=>({id:ws+'-'+id,workspaceId:ws,goalId:ws+'-g',title,status,ownerAgentLabel:who,ownedFiles:[],acceptanceCriteria:[],dependsOn:[],notes:[],createdAt:now-80000,updatedAt:now})),
  planEventIds:[],...o});
 const session=(ws,n,name,cli)=>({id:ws+'-s'+n,type:'agent',name,cliId:cli,cwd:root,shell:'pwsh.exe',createdAt:now-60000,isActive:true,archiveId:ws+'-s'+n,historyKey:ws+'-h'+n,env:{TOKEN:'never-sent'}});
 useSwarmStore.setState({swarms:{coral:record('coral','coral'),reef:record('reef','reef',{status:'completed',completedAt:now-1000})},hydrated:true,hydratedFor:null,hydrate(){},rehydrate(){},releaseInactiveHistory:async()=>{},ensureHistoryLoaded:async()=>true});
 useTerminalStore.setState({sessions:[session('coral',1,'Coordinator','claude'),session('coral',2,'Builder 1','codex')]});
 const change=(ws,fn)=>useSwarmStore.setState(s=>({swarms:{...s.swarms,[ws]:fn(s.swarms[ws])},rev:s.rev+1}));
 f.change=change;f.swarms=useSwarmStore;f.terminals=useTerminalStore;f.notices=useNotificationStore;f.message=message;
 f.say=(ws,n,from,text,o)=>change(ws,r=>({...r,messages:[...r.messages,message(ws,n,from,text,o)]}));
 const note=(name,fn=()=>undefined)=>{swarmController[name]=async(...a)=>{f.did.push([name,...copy(a)]);return fn(...a);};};
 for(const name of['attach','launchAgents','resumeWatchers','resumeMission','reengage','stopAgent','rebrief','nudge','removeTask','setOwnBranches','setCheckCommand'])note(name);
 swarmController.start=async()=>{};swarmController.isAttached=()=>true;swarmController.hasWatchers=()=>true;
 note('stopAll',ws=>change(ws,r=>({...r,status:'completed',completedAt:Date.now(),agents:r.agents.map(a=>({...a,status:'standby',sessionId:undefined}))})));
 note('updateAgent',(ws,id,patch)=>change(ws,r=>({...r,agents:r.agents.map(a=>a.id===id?{...a,...patch}:a)})));
 note('destroySwarm',ws=>useSwarmStore.setState(s=>{const{[ws]:_,...swarms}=s.swarms;return{swarms};}));
 note('sendOperatorMessage',(ws,target,text)=>{const to=useSwarmStore.getState().swarms[ws].agents.filter(a=>target==='@all'||a.label===target);
  change(ws,r=>({...r,messages:[...r.messages,{id:'op'+f.did.length,workspaceId:ws,fromAgentId:'operator',fromAgentLabel:'Operator',toAgentId:to.length===1?to[0].id:null,toAgentLabel:to.length===1?to[0].label:null,content:text,timestamp:Date.now(),type:'message',read:true}]}));
  return to.map(a=>({agentId:a.id,label:a.label}));});
 note('createSwarm',(ws,request)=>useSwarmStore.setState(s=>({swarms:{...s.swarms,[ws]:record(ws,request.name||'New one',{goal:request.goal,rootPath:request.rootPath,supportingKnowledge:request.supportingKnowledge})}})));
 f.hook=e=>{for(const cb of[...(f.hooks??[])])cb(e);};
 f.toast=(...a)=>useToastStore.getState().addToast(...a);
 agentSessions.command=async(session,text)=>{f.did.push(['command',session.id,text]);};
 f.terms={};
 for(const [id,text]of[['coral-s1','\x1b[38;5;209m● \x1b[0m\x1b[1mCoordinator there\x1b[0m\r\n\r\n  Reading the plan for the harbour.\r\n'],['coral-s2','\x1b[38;5;75m● \x1b[0m\x1b[1mBuilder there\x1b[0m\r\n\r\n  Editing boats.ts\r\n']]){
  const el=document.createElement('div');el.style.cssText='width:700px;height:300px';document.body.append(el);const term=new Terminal({cols:80,rows:20,allowProposedApi:true});const save=new SerializeAddon();term.loadAddon(save);term.open(el);term.write(text);
  terminalInstances.set(id,term);terminalSerializeAddons.set(id,save);io.rebindTerminalArchive(id,id);f.terms[id]=term;}
 f.print=(id,text)=>{f.terms[id].write(text);for(const cb of data)cb(id,text);};
 const {installRemoteControl}=await import('/lib/remote-control.ts');installRemoteControl();
 f.ready=true;parent.__fixture.linked();
}else{
 const React=(await import('react')).default;const {createRoot}=await import('react-dom/client');
 f.held=new Promise(done=>{f.linked=done;});
 let seq=0;const waits=new Map();
 f.arrive=body=>{if(f.cut)return;if(body.event){if(body.event.kind==='swarm-live'){f.live=(f.live??0)+1;f.heard=(f.heard??'')+JSON.stringify(body.event);}for(const one of[...f.hear])one({computer:'Harbour',event:body.event});return;}
  const one=waits.get(body.id);waits.delete(body.id);if(!one)return;body.error!==undefined?one.no(new Error(body.error)):one.yes(body.result);};
 f.confirmed=[];
 window.spalestudio=nothing({getSettings:async()=>null,remoteConnect:async()=>{await f.held;f.connects=(f.connects??0)+1;return{};},remoteSeen:async()=>({}),
  onRemoteEvent:cb=>{f.hear.add(cb);return()=>f.hear.delete(cb)},showConfirmDialog:async o=>{f.confirmed.push(copy(o));return true;},
  sshFilesList:async(reach,key,path)=>({path:path||'/C:/work',entries:[{name:'harbour',dir:true,size:0},{name:'lighthouse',dir:true,size:0}]}),
  systemSelectFiles:async()=>['D:\\mine\\notes.md'],fsStat:async p=>({exists:true,isFile:true,isDirectory:false,size:12,modifiedAt:1}),
  fsReadFile:async p=>{f.native.push(['fsReadFile',p]);return{content:'Boats first.',encoding:'utf-8',size:12,modifiedAt:1,path:p,isBinary:false};},
  clipboardWriteText:async t=>{f.clip=t;return true;},
  remoteCall:async(name,method,params)=>{f.asked.push([method,copy(params)]);if(f.cut)throw new Error('The connection to Harbour ended.');
   if(f.older&&/^swarm\.(watch|unwatch|put|do|call)$/.test(method))throw new Error('Error: This SpaleStudio does not do that.');
   if(f.older&&method==='terminal.watch')params={sessionId:params.sessionId};
   const id=++seq;return new Promise((yes,no)=>{waits.set(id,{yes,no});f.harbour.request({conn:7,request:copy({id,method,params})});});}});
 Object.defineProperty(f,'harbour',{get:()=>document.querySelector('iframe[src*=there]:not(.rst-swarm)').contentWindow.__fixture});
 const {useSettingsStore}=await import('/stores/settings-store.ts');
 const harbour={id:'harbour',name:'Harbour',host:'192.168.50.9',user:'me'};
 useSettingsStore.setState(s=>({loaded:true,settings:{...s.settings,sshComputers:[harbour]}}));
 const {useOtherSpaces}=await import('/lib/other-spaces.ts');
 useOtherSpaces.setState({asked:true,computers:[{id:'harbour',name:'Harbour',state:'on',version:'1.8.106',spaces:[],chats:[]}]});
 const {RemoteStudio,useRemoteStudio}=await import('/components/workspace/RemoteStudio.tsx');
 const {useToastStore}=await import('/stores/toast-store.ts');f.toasts=useToastStore;
 f.page=useRemoteStudio;f.open=pick=>{useRemoteStudio.getState().open(harbour);useRemoteStudio.getState().go(pick);return true;};
 f.frame=()=>document.querySelector('.rst-swarm');f.doc=()=>f.frame()?.contentDocument;f.win=()=>f.frame()?.contentWindow;
 f.all=s=>[...(f.doc()?.querySelectorAll(s)??[])];f.one=s=>f.doc()?.querySelector(s);f.text=s=>f.one(s)?.textContent??'';
 f.button=(text,within='')=>f.all((within+' button').trim()).find(b=>(b.textContent.trim()===text||b.getAttribute('aria-label')===text)&&b.getClientRects().length);
 f.press=(text,within)=>{const b=f.button(text,within);if(!b)return false;b.click();return true;};
 f.fill=(selector,text)=>{const n=f.one(selector);if(!n)return false;const w=f.win();Object.getOwnPropertyDescriptor((n.tagName==='TEXTAREA'?w.HTMLTextAreaElement:w.HTMLInputElement).prototype,'value').set.call(n,text);n.dispatchEvent(new w.Event('input',{bubbles:true}));return true;};
 const frame=document.createElement('iframe');frame.style.cssText='position:fixed;left:0;top:2000px;width:900px;height:700px;border:0';frame.src=location.pathname+'?there';document.body.append(frame);
 createRoot(document.getElementById('root')).render(React.createElement('div',{className:'app-main',style:{position:'relative',width:1280,height:820,background:'var(--bg-primary)'}},React.createElement(RemoteStudio)));
 f.ready=true;
}`;
