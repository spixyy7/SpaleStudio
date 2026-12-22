const { inBrowser } = require('./fixture-browser.cjs');

const module_ = require('./remote-swarm-fixture.cjs');

void inBrowser({ name: 'remote-swarm', port: 5296, module: module_, viewport: [1300, 850], packages: ['zustand', '@xterm/xterm', '@xterm/addon-serialize', '@xterm/addon-webgl'], run: async ({ check, evaluate, settle, shot, theme, delay, call }) => {
  await evaluate(`__fixture.open({kind:'swarm'})`);
  await settle(`!!__fixture.one('.there-app')`, 60000);
  await settle(`__fixture.all('.there-main button').some(b=>b.textContent.includes('coral'))`, 15000);
  await check('The Swarms of that computer open as the chooser of SpaleSwarm, with the ones that are there', `(()=>{const t=__fixture.text('.there-main');return (t.includes('coral')&&t.includes('reef'))||t.slice(0,400)})()`);
  await delay(300);
  await shot('chooser', '.rst');
  await evaluate(`__fixture.open({kind:'swarm',id:'coral'})`);
  await settle(`__fixture.text('.ssv-name-text')==='coral'`, 15000);
  await delay(900);
  await shot('swarm', '.rst');
  await check('A Swarm there is the whole SpaleSwarm view: name, state, tasks, all its tabs and its dock', `(()=>{const f=__fixture;const tabs=f.all('.ssv-views [role=tab]').map(n=>n.textContent.replace(/\\d+/g,'').trim());return (f.text('.ssv-name-text')==='coral'&&f.text('.ssv-tasks').includes('3')&&tabs.length>=5&&!!f.one('.ssv-dockbar'))||JSON.stringify([f.text('.ssv-name'),f.text('.ssv-tasks'),tabs])})()`);
  await check('No list of Swarms stands beside it', `!document.querySelector('.rst-two,.rst-side,.rst-items')`);
  const said = "JSON.stringify(__fixture.harbour.did.slice(-4))";
  const did = (name) => `__fixture.harbour.did.some(d=>d[0]===${JSON.stringify(name)})`;
  const tab = (name) => evaluate(`(()=>{const n=__fixture.all('.ssv-views [role=tab]').find(n=>n.textContent.replace(/\\d+$/,'').trim()===${JSON.stringify(name)});n?.click();return !!n})()`);

  await check('Opened here, it is opened there too, so its agents and their mail go on', `${did('attach')}||${said}`);
  await tab('Chat');
  await settle(`__fixture.text('.there-main').includes('Take the list of boats first.')`);
  const wait = `(async()=>{const f=__fixture,t=performance.now();f.harbour.say('coral',9,2,'The boats are on the page now.');for(;;){if(f.text('.there-main').includes('The boats are on the page now.'))return Math.round(performance.now()-t);if(performance.now()-t>5000)return 5000;await new Promise(r=>setTimeout(r,10));}})()`;
  const took = await evaluate(wait);
  await check(`A message written there shows here at once (${took} ms)`, `${took}<600||${took}`);
  await shot('chat', '.rst');
  await evaluate(`__fixture.fill('.ssk-panel textarea','Use the blue boat first.');true`);
  await delay(80);
  await evaluate(`__fixture.one('.ssk-send').click();true`);
  await settle(`__fixture.text('.there-main').includes('Use the blue boat first.')`);
  await check('What is written to the Swarm here is sent there, to all, and comes back in its chat', `(()=>{const d=__fixture.harbour.did.find(d=>d[0]==='sendOperatorMessage');return (d&&d[1]==='coral'&&d[2]==='@all'&&d[3].includes('Use the blue boat first.')&&__fixture.one('.ssk-panel textarea').value==='')||${said}})()`);
  await check('Read here, it is read there', `__fixture.harbour.swarms.getState().swarms.coral.messages.filter(m=>m.toAgentId===null||m.fromAgentId==='operator'||m.read).length>0`);

  await tab('Plan');
  await settle(`__fixture.text('.there-main').includes('Check it on a phone')`);
  await evaluate(`__fixture.harbour.change('coral',r=>({...r,tasks:r.tasks.map(t=>t.id==='coral-t3'?{...t,title:'Check it on two phones',updatedAt:Date.now()}:t)}));true`);
  await check('Its plan changes here as it changes there', `(async()=>{for(let i=0;i<40;i++){if(__fixture.text('.there-main').includes('Check it on two phones'))return true;await new Promise(r=>setTimeout(r,50));}return __fixture.text('.there-main').slice(0,300)})()`);
  await shot('plan', '.rst');
  await tab('Git');
  await settle(`__fixture.text('.there-main').includes('boats.ts')`);
  await check('Its Git is the one of the folder there', `(()=>{const f=__fixture;return (f.harbour.native.some(n=>n[0]==='gitGetStatus'&&n[1]==='C:\\\\work\\\\harbour')&&f.text('.there-main').includes('boats.ts'))||JSON.stringify([f.harbour.native.slice(-5),f.text('.there-main').slice(0,300)])})()`);
  await shot('git', '.rst');
  for (const name of ['Roster', 'Activity', 'Memory', 'Board']) { await tab(name); await delay(250); await shot(name.toLowerCase(), '.rst'); }

  await evaluate(`__fixture.all('.ssv-pair button')[0].click();true`);
  await settle(`__fixture.all('.terminal-panel').length===2&&__fixture.all('.xterm-rows').some(n=>n.textContent.includes('Coordinator there'))`, 8000);
  await delay(400);
  await check('Its terminals stand in the same tiles, with what is on their screens there', `(()=>{const t=__fixture.all('.terminal-panel').map(n=>n.dataset.session+': '+n.querySelector('.xterm-rows')?.textContent.trim().slice(0,40));return (t.length===2&&t.some(x=>x.includes('Coordinator there'))&&t.some(x=>x.includes('Builder there')))||JSON.stringify(t)})()`);
  await shot('terminals', '.rst');
  await evaluate(`__fixture.harbour.print('coral-s1','\\r\\n  Now the harbour lights.');true`);
  await check('What a terminal there prints is here as it is printed', `(async()=>{for(let i=0;i<40;i++){if(__fixture.all('.terminal-panel[data-session=coral-s1] .xterm-rows').some(n=>n.textContent.includes('Now the harbour lights')))return true;await new Promise(r=>setTimeout(r,25));}return __fixture.text('.terminal-panel[data-session=coral-s1] .xterm-rows').slice(0,300)})()`);
  await evaluate(`(()=>{const f=__fixture;f.frame().focus();f.one('.terminal-panel[data-session=coral-s1] textarea').focus();return true})()`);
  await call('Input.insertText', { text: 'Paint them white' });
  await delay(120);
  await check('Typed into it, a message stands on the Operator line under it', `__fixture.text('.terminal-panel[data-session=coral-s1] .terminal-operator-line').includes('Paint them white')||__fixture.text('.terminal-panel[data-session=coral-s1] .terminal-operator-line')`);
  for (const type of ['keyDown', 'keyUp']) await call('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, ...(type === 'keyDown' ? { text: '\r' } : {}) });
  await settle(`${did('command')}`);
  await check('The Operator line stands under the terminal, not behind it', `(()=>{const f=__fixture,p=f.one('.terminal-panel[data-session=coral-s1]'),a=p.querySelector('.terminal-operator-draft').getBoundingClientRect(),b=p.querySelector('.rst-term').getBoundingClientRect();return (a.height>20&&b.bottom<=a.top+1)||JSON.stringify([a.top,a.height,b.bottom])})()`);
  await shot('operator', '.rst');
  await check('Enter sends it to that agent as the Operator, and says that it arrived', `(async()=>{for(let i=0;i<40;i++){const d=__fixture.harbour.did.find(d=>d[0]==='command');if(d?.[1]==='coral-s1'&&d[2]==='[Operator -> Coordinator]: Paint them white'&&__fixture.text('.terminal-panel[data-session=coral-s1] .terminal-operator-status').includes('Delivered'))return true;await new Promise(r=>setTimeout(r,50));}return ${said}+__fixture.text('.terminal-panel[data-session=coral-s1] .terminal-operator-status')})()`);

  await evaluate(`__fixture.harbour.print('coral-s2',Array.from({length:90},(_,i)=>'\\r\\n  boat '+i).join(''));true`);
  await settle(`__fixture.all('.terminal-panel[data-session=coral-s2] .xterm-rows').some(n=>n.textContent.includes('boat 89'))`, 4000);
  const jumps = `__fixture.all('.terminal-jump[data-visible]').length`;
  await evaluate(`(()=>{const x=__fixture.one('.terminal-panel[data-session=coral-s2] .xterm');for(let i=0;i<4;i++)x.querySelector('.xterm-screen').dispatchEvent(new (x.ownerDocument.defaultView.WheelEvent)('wheel',{deltaY:-400,bubbles:true,cancelable:true}));return true})()`);
  await delay(150);
  await evaluate(`__fixture.harbour.print('coral-s2','\\r\\n  the last boat');true`);
  await settle(`${jumps}===1`, 3000);
  const shown = await evaluate(jumps);
  await tab('Board');
  await delay(400);
  await check('Scrolled up, a terminal offers its newest output, and only while it is on show', `(${shown}===1&&${jumps}===0)||JSON.stringify([${shown},${jumps}])`);
  await evaluate(`__fixture.all('.ssv-pair button')[1].click();true`);
  await settle(`__fixture.all('.terminal-gui-layer:not([hidden])').length===2`, 8000);
  await delay(900);
  await check('All of them can be chats, as in SpaleSwarm here', `(()=>{const f=__fixture;return (f.all('.terminal-gui-layer:not([hidden]) .tile-chat:not([hidden]) textarea').length===2&&f.all('.terminal-xterm-host--parked').length===2&&f.all('.ssv-tile .terminal-view-switch').length===2)||[f.all('.terminal-gui-layer').length,f.all('.tile-chat:not([hidden])').length,f.all('.terminal-view-switch').length].join()})()`);
  await check('Of these the other computer is told, so it reads what their agents write', `(()=>{const w=__fixture.asked.filter(a=>a[0]==='swarm.watch').at(-1);return JSON.stringify(w?.[1]?.follow?.slice().sort())===JSON.stringify(['coral-s1','coral-s2'])||JSON.stringify(w)})()`);
  await evaluate(`(()=>{const at=Date.now();__fixture.harbour.screens.setState({byId:{'coral-s1':{cli:'claude',model:'Opus 9.9',effort:'high',at,modelAt:at,turn:'working',turnAt:at,work:{since:at-65000,tokens:'1.2k',thinking:true},live:{said:'The boats go in a list.'}}}});return true})()`);
  await settle(`__fixture.text('.terminal-panel[data-session=coral-s1] .tile-chat').includes('Opus 9.9')`, 4000);
  await check('The model the agent shows on its screen there is on its chip here', `__fixture.text('.terminal-panel[data-session=coral-s1] .tile-chat').includes('Opus 9.9')||__fixture.text('.terminal-panel[data-session=coral-s1] .tile-chat').slice(-300)`);
  await shot('chats', '.rst');
  await evaluate(`(()=>{const h=__fixture.harbour;h.notices.setState({history:[{id:'q1',title:'Coordinator',type:'info',timestamp:Date.now(),sessionId:'coral-s1',promptId:'p1',prompt:{question:'Run npm test?',options:[{label:'Yes',keys:'1'},{label:'No',keys:'2'}]}}]});return true})()`);
  await settle(`!!__fixture.one('.tile-ask')`);
  await check('A question of an agent there is asked here, with its answers', `(()=>{const t=__fixture.text('.tile-ask');return (t.includes('Run npm test?')&&t.includes('Yes'))||t||'no question'})()`);
  await shot('asks', '.rst');
  await evaluate(`__fixture.harbour.notices.setState({history:[]});true`);
  await settle(`!__fixture.one('.tile-ask')`);
  await check('Answered there, it goes away here', `!__fixture.one('.tile-ask')`);
  await evaluate(`__fixture.all('.ssv-pair button')[0].click();true`);

  await evaluate(`(()=>{const b=__fixture.button('Focus','.ssv-tools');b?.click();return !!b})()`);
  await settle(`!!__fixture.one('.right-panel[data-collapsed=false] .rp-view[data-view=editor]')`, 8000);
  await delay(300);
  await check('Focus opens the editor beside the Swarm, on the folder there', `(()=>{const f=__fixture,t=f.all('.right-panel .rp-tab-label').map(n=>n.textContent).join();return (t==='Editor,Git'&&f.text('.right-panel').includes('boats.ts'))||t+f.text('.right-panel').slice(0,200)})()`);
  await evaluate(`(()=>{__fixture.harbour.hook({agentId:'coral-s2',event:{hook_event_name:'PostToolUse',tool_name:'Edit',tool_input:{file_path:'C:\\\\work\\\\harbour\\\\boats.ts',old_string:'one',new_string:'two'}}});return true})()`);
  await settle(`__fixture.text('.right-panel').includes('const boats')`, 5000);
  await check('And follows what an agent there writes', `__fixture.text('.right-panel').includes('const boats')||__fixture.text('.right-panel').slice(0,300)`);
  await shot('focus', '.rst');
  await evaluate(`(()=>{__fixture.button('Focus','.ssv-tools')?.click();__fixture.button('Hide right panel')?.click();return true})()`);
  await evaluate(`(()=>{const f=__fixture;window.addEventListener('keydown',e=>{if(e.ctrlKey&&e.key==='k'){f.shortcut=true;e.preventDefault();}});const w=f.win();const e=new w.KeyboardEvent('keydown',{key:'k',code:'KeyK',ctrlKey:true,bubbles:true,cancelable:true});f.doc().body.dispatchEvent(e);f.stopped=e.defaultPrevented;return true})()`);
  await check('A shortcut of this SpaleStudio works from inside it too', `__fixture.shortcut===true&&__fixture.stopped===true`);
  await theme('light');
  await delay(300);
  await check('It follows the look of this SpaleStudio', `__fixture.doc().documentElement.dataset.theme==='light'`);
  await shot('light', '.rst');
  await theme('graphite');

  await evaluate(`(()=>{const f=__fixture;f.cut=true;for(const one of[...f.hear])one({computer:'Harbour',event:{kind:'closed'}});return true})()`);
  await delay(200);
  await check('When the connection ends the Swarm stays on the page, and it says so', `(document.querySelector('.rst-error')?.textContent.includes('ended')&&__fixture.text('.ssv-name-text')==='coral')||document.querySelector('.rst').textContent.slice(0,200)`);
  await evaluate(`(()=>{__fixture.harbour.say('coral',12,1,'Written while the line was down.');__fixture.cut=false;[...document.querySelectorAll('.rst-error button')][0]?.click();return true})()`);
  await tab('Chat');
  await check('Connected again it goes on, with what came in between', `(async()=>{for(let i=0;i<60;i++){if(__fixture.text('.there-main').includes('Written while the line was down.'))return true;await new Promise(r=>setTimeout(r,50));}return __fixture.text('.there-main').slice(0,300)})()`);
  await tab('Board');

  await evaluate(`__fixture.press('Stop')`);
  await settle(`!!__fixture.one('.ssv-pop-menu')`);
  await evaluate(`(()=>{const n=__fixture.all('.ssv-pop-menu .ssv-pop-row').find(n=>n.textContent.includes('Stop now'));n?.click();return !!n})()`);
  await settle(`${did('stopAll')}`);
  await check('Stop stops it there', `(async()=>{for(let i=0;i<40;i++){const d=__fixture.harbour.did.find(d=>d[0]==='stopAll');if(d?.[2]?.mode==='hard'&&/0 working|Swarm stopped|Stopped|Resume|Launch/.test(__fixture.text('.there-main')))return true;await new Promise(r=>setTimeout(r,50));}return ${said}+__fixture.text('.ssv-bar')})()`);
  await shot('stopped', '.rst');

  await evaluate(`__fixture.page.getState().go({kind:'new',what:'swarm'});true`);
  await settle(`!!__fixture.one('.ssw-step.is-on')`);
  await delay(400);
  await shot('new', '.rst');
  await evaluate(`(()=>{const f=__fixture;f.fill('.ssw-dir input','C:\\\\work\\\\lighthouse')||f.fill('input[placeholder*="my-app"]','C:\\\\work\\\\lighthouse');f.fill('textarea[placeholder*="mission brief"]','Paint the lighthouse');return true})()`);
  await settle(`!!__fixture.button('Next →')&&!__fixture.button('Next →').disabled`);
  await delay(300);
  await evaluate(`(()=>{const n=__fixture.one('.ssw-drop-cta');n?.click();return !!n})()`);
  await settle(`__fixture.text('.there-main').includes('notes.md')`);
  await shot('new-mission', '.rst');
  for (let i = 0; i < 4 && !await evaluate(`!!__fixture.button('Launch Swarm')`); i += 1) { await evaluate(`__fixture.press('Next →')`); await delay(350); }
  await evaluate(`__fixture.fill('.ssw-name','painters');true`);
  await delay(150);
  await shot('new-launch', '.rst');
  await evaluate(`__fixture.press('Launch Swarm')`);
  await settle(did('createSwarm'), 8000);
  await check('A new one is set up here and started there, with a file of this computer in it', `(()=>{const f=__fixture,d=f.harbour.did.find(d=>d[0]==='createSwarm');if(!d)return 'not started: '+f.text('.ssw-error')+JSON.stringify(f.toasts.getState().toasts.map(t=>t.message))+f.text('.there-main').slice(-300);const files=Object.entries(f.harbour.files);return (d[2].goal==='Paint the lighthouse'&&d[2].rootPath==='C:\\\\work\\\\lighthouse'&&d[2].name==='painters'&&files.length===1&&files[0][0].startsWith('C:\\\\work\\\\lighthouse')&&atob(files[0][1])==='Boats first.'&&d[2].supportingKnowledge[0].sourcePath===files[0][0])||JSON.stringify([d,files])})()`);
  await settle(`__fixture.text('.ssv-name-text')==='painters'`, 8000);
  await check('And it opens here once it is there', `(__fixture.text('.ssv-name-text')==='painters'&&__fixture.page.getState().pick.kind==='swarm'&&!!__fixture.page.getState().pick.id)||JSON.stringify([__fixture.text('.ssv-name-text'),__fixture.page.getState().pick])`);
  await check('Nothing of the made-up secrets reached this side', `!/never-sent|secret-signature/.test(__fixture.doc().documentElement.outerHTML+JSON.stringify(__fixture.heard??''))`);

  await evaluate(`__fixture.page.getState().go({kind:'swarm'});true`);
  await settle(`__fixture.all('.there-main button').some(b=>b.textContent.trim()==='Delete')`);
  await check('The Swarms tab leads back to the chooser', `__fixture.text('.there-main').includes('Saved swarms')`);
} });
