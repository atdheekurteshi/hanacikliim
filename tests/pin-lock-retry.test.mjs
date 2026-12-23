import assert from 'node:assert/strict';
import {test} from 'node:test';
import {build} from 'esbuild';
const {outputFiles} = await build({
  entryPoints: [process.env.PIN_SCREEN_SOURCE || 'src/components/PinLockScreen.tsx'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  packages: 'external',
  tsconfigRaw: {compilerOptions:{jsx:'react'}},
  write: false,
});

function keypad(savedPin = '2468') {
  const slots = [];
  const timers = [];
  const module = {exports:{}};
  let position = 0;
  let root;
  let unlocks = 0;
  const react = {
    useEffect() {},
    createElement(type, props, ...children) {
      return {type, props:{...props, children:children.flat(Infinity)}};
    },
    useState(initial) {
      const i = position++;
      if (!(i in slots)) slots[i] = initial;
      return [slots[i], change => { slots[i] = typeof change === 'function' ? change(slots[i]) : change; }];
    },
  };
  const load = new Function('require', 'module', 'exports', 'setTimeout', outputFiles[0].text);
  const imports = {react, 'lucide-react':{RotateCcw:'icon-clear', Delete:'icon-delete'}};
  load(name => imports[name] ?? assert.fail(name), module, module.exports,
       callback => timers.push(callback));
  const nodes = n => !n || typeof n !== 'object' ? [] : [n, ...(n.props.children ?? []).flatMap(nodes)];
  const render = () => {
    position = 0;
    root = module.exports.PinLockScreen({savedPin, onUnlockSuccess:() => unlocks++});
  };
  const control = name => {
    const button = nodes(root).find(n => n.type === 'button' &&
        (n.props['aria-label'] === name || n.props.children.includes(name)));
    assert.ok(button, name);
    return button;
  };
  const press = async name => { await control(name).props.onClick(); render(); };
  const role = name => nodes(root).find(n => n.props.role === name);
  render();
  return {press, control, role, timers, get unlocks() {return unlocks;}};
}

test('wrong PIN announces a retry and accepts the next attempt without a delayed reset', async () => {
  const h = keypad();
  for (const digit of '1111') await h.press(digit);
  assert.equal(h.unlocks, 0);
  assert.equal(h.timers.length, 0);
  assert.match(h.role('alert').props.children.join(''), /Kodi PIN është i pasaktë/);
  await h.press('2');
  assert.equal(h.role('alert'), undefined);
  for (const digit of '468') await h.press(digit);
  assert.equal(h.unlocks, 1);
});

test('named clear and backspace controls preserve immediate correction by keypad', async () => {
  const h = keypad();
  const clear = 'Pastro kodin PIN';
  const backspace = 'Fshij shifrën e fundit';
  for (const name of [clear, backspace]) assert.equal(h.control(name).props.type, 'button');
  await h.press('5');
  await h.press(clear);
  await h.press('2');
  await h.press('7');
  await h.press(backspace);
  for (const digit of '468') await h.press(digit);
  assert.equal(h.unlocks, 1);
});

test('the fifth wrong PIN in a row makes even the right PIN wait', async () => {
  const h = keypad();
  for (let i = 0; i < 5; i++) for (const digit of '1111') await h.press(digit);
  for (const digit of '2468') await h.press(digit);
  assert.equal(h.unlocks, 0);
});
