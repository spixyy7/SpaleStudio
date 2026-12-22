const { inBrowser } = require('./fixture-browser.cjs');
const module_ = require('./remote-swarm-fixture.cjs');

void inBrowser({ name: 'remote-swarm-older', port: 5298, module: module_, viewport: [1300, 850], packages: ['zustand', '@xterm/xterm', '@xterm/addon-serialize', '@xterm/addon-webgl'], run: async ({ check, evaluate, settle, shot, delay, call }) => {
  await evaluate(`__fixture.older=true;__fixture.open({kind:'swarm',id:'coral'})`);
  await settle(`__fixture.text('.ssv-name-text')==='coral'`, 75000);
  await delay(600);
  await check('A computer with an older SpaleStudio shows its Swarm in the same view, and says to update it there', `(()=>{const f=__fixture,t=f.text('.there-older');return (t.includes('older version')&&t.includes('Harbour')&&f.all('.ssv-views [role=tab]').length>=5&&f.text('.there-main').includes('Builder 1')&&f.text('.ssv-tasks').includes('3'))||t+f.text('.there-main').slice(0,300)})()`);
  await shot('older', '.rst');
  await evaluate(`(()=>{__fixture.all('.ssv-views [role=tab]').find(n=>n.textContent.startsWith('Chat'))?.click();return true})()`);
  await settle(`__fixture.text('.there-main').includes('Take the list of boats first.')`);
  await evaluate(`(()=>{__fixture.harbour.say('coral',9,2,'The boats are on the page now.');return true})()`);
  await settle(`__fixture.text('.there-main').includes('The boats are on the page now.')`, 6000);
  await check('What is written there still comes here', `__fixture.text('.there-main').includes('The boats are on the page now.')`);
  await evaluate(`__fixture.fill('.ssk-panel textarea','Use the blue boat first.');true`);
  await delay(80);
  await evaluate(`__fixture.one('.ssk-send').click();true`);
  await settle(`__fixture.harbour.did.some(d=>d[0]==='sendOperatorMessage')`);
  await check('And a message can be sent to it', `__fixture.harbour.did.some(d=>d[0]==='sendOperatorMessage'&&d[3].includes('Use the blue boat first.'))||JSON.stringify([__fixture.harbour.did.slice(-3),__fixture.toasts.getState().toasts.map(t=>t.message)])`);
  await evaluate(`__fixture.all('.ssv-pair button')[0].click();true`);
  await settle(`__fixture.all('.xterm-rows').some(n=>n.textContent.includes('Coordinator there'))`, 8000);
  await check('Its terminals are live too', `__fixture.all('.xterm-rows').some(n=>n.textContent.includes('Coordinator there'))`);
  await evaluate(`(()=>{const f=__fixture;f.frame().focus();f.one('.terminal-panel[data-session=coral-s1] textarea').focus();return true})()`);
  await call('Input.insertText', { text: 'Paint them white' });
  for (const type of ['keyDown', 'keyUp']) await call('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, ...(type === 'keyDown' ? { text: '\r' } : {}) });
  await settle(`__fixture.asked.some(a=>a[0]==='session.send')`);
  await check('And what is typed into one is sent', `__fixture.asked.some(a=>a[0]==='session.send'&&a[1].sessionId==='coral-s1'&&a[1].text==='Paint them white')||JSON.stringify(__fixture.asked.slice(-4))`);
  await shot('older-terminals', '.rst');
} });
