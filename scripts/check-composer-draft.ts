import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { terminalComposerAt, terminalComposerHasDraft } from '../src/renderer/lib/agent-session-input';

const page = globalThis as Record<string, unknown>;
page.self ??= globalThis;
page.window ??= globalThis;
const { Terminal } = createRequire(__filename)('@xterm/xterm') as typeof import('@xterm/xterm');

const COLS = 90, ROWS = 31, NBSP = '\u00a0';
const dim = (text: string) => '\x1b[2m' + text + '\x1b[22m';
const sent = (text: string) => '\x1b[48;2;55;55;55m' + text.padEnd(COLS) + '\x1b[49m';
const rule = '─'.repeat(COLS);
const mode = '  ⏵⏵ bypass permissions on (shift+tab to cycle)';

async function screen(rows: string[], cursor: [number, number], full = true) {
  const term = new Terminal({ cols: COLS, rows: ROWS, allowProposedApi: true });
  const width = (row: string) => row.replace(/\x1b\[[\d;]*m/g, '').length;
  const painted = rows.map((row, at) => at === rows.length - 1 ? row
    : full && row ? row + ' '.repeat(Math.max(0, COLS - width(row))) : row + '\r\n').join('');
  await new Promise<void>(done => term.write('\x1b[?1049h\x1b[H' + painted + `\x1b[${cursor[1] + 1};${cursor[0] + 1}H`, done));
  return term;
}

let passed = 0;
async function check(name: string, rows: string[], cursor: [number, number], text: string | null, full = true, row?: number) {
  const term = await screen(rows, cursor, full);
  const composer = terminalComposerAt(term);
  assert.equal(composer?.text ?? null, text, name);
  assert.equal(terminalComposerHasDraft(term), !!text, name);
  if (row !== undefined) assert.deepEqual([composer?.row, composer?.column], [row, 2], name + ': its place');
  term.dispose();
  passed++;
  console.log('PASS ' + name);
}

async function main() {
  for (const full of [true, false]) {
    const how = full ? ' (rows painted to the edge)' : ' (rows with their own ends)';
    const box = (input: string[]) => ['● Done.', ' ', rule, ...input, rule, mode];
    await check('an empty input line is empty' + how, box(['❯' + NBSP]), [2, 3], '', full, 3);
    await check('the next message Claude Code suggests is not a draft' + how, box(['❯' + NBSP + dim('run the tests and push')]), [2, 3], '', full, 3);
    await check('its line about queued messages is not a draft' + how, box(['❯' + NBSP + dim('Press up to edit queued messages')]), [2, 3], '', full, 3);
    await check('its example after a no-break space is not a draft' + how, box(['❯' + NBSP + 'Try "fix typecheck errors"']), [2, 3], '', full, 3);
    await check('typed text is a draft' + how, box(['❯' + NBSP + 'run the tests']), [15, 3], 'run the tests', full, 3);
    await check('typed text stays a draft with the cursor at its start' + how, box(['❯' + NBSP + 'run the tests']), [2, 3], 'run the tests', full, 3);
    await check('typed text with a dim completion is a draft' + how, box(['❯' + NBSP + '/mod' + dim('el')]), [6, 3], '/model', full, 3);
    await check('a draft is found from its second line' + how, box(['❯' + NBSP + 'first line', '  second line']), [13, 4], 'first line' + (full ? ' '.repeat(COLS - 12) : '') + '\n  second line', full, 3);
    await check('a draft is found below an empty line in it' + how, box(['❯' + NBSP + 'first line', full ? ' ' : '', '  third']), [7, 5],
      'first line' + (full ? ' '.repeat(COLS - 12) + '\n' + ' '.repeat(COLS) : '\n') + '\n  third', full, 3);
    await check('a message already sent is not the draft of an empty input' + how,
      ['● Earlier.', sent('❯ why is the page slow'), sent('  on the phone'), ' ', '* Working… (3s)', ' ', rule, '❯' + NBSP, rule, mode], [2, 7], '', full, 7);
    await check('a queued message is not the draft of an empty input' + how,
      ['● Earlier.', sent('❯ why is the page slow'), '  ⎿  Queued · ctrl+x ctrl+s to send now', ' ', '* Working… (3s)', ' ', rule, '❯' + NBSP + dim('Press up to edit queued messages'), rule, mode], [2, 7], '', full, 7);
    await check('nothing is read below the input box' + how, box(['❯' + NBSP + 'typed']), [2, 5], null, full);
  }
  console.log(`composer draft: ${passed} screens read right.`);
}
main().then(() => process.exit(0), error => { console.error(error); process.exit(1); });
