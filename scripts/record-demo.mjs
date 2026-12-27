// Records the captioned demo video: node scripts/record-demo.mjs URL OUTPUT.mp4   (needs Chrome, and FFMPEG=path if it is not on PATH)
// It uses the real app as a new guest. Nothing is sped up or cut; captions sit in a band below the page.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const [url, out] = process.argv.slice(2);
if (!url || !out) throw new Error('usage: node scripts/record-demo.mjs URL OUTPUT.mp4');
const [W, H, BAND] = [1440, 810, 90];
const dir = mkdtempSync(join(tmpdir(), 'demo-'));
const now = () => Date.now() / 1000;

const browser = await chromium.launch({ channel: 'chrome' });
const context = await browser.newContext({ viewport: { width: W, height: H }, colorScheme: 'light' });
// Headless Chrome draws no mouse pointer, so the page gets one.
await context.addInitScript(() => addEventListener('DOMContentLoaded', () => {
  const dot = document.createElement('div');
  dot.setAttribute('aria-hidden', 'true');
  Object.assign(dot.style, { position: 'fixed', left: '-40px', top: '0', width: '20px', height: '20px', margin: '-10px', borderRadius: '50%', background: 'rgba(255,110,30,.55)', border: '2px solid #fff', boxShadow: '0 0 0 1px rgba(0,0,0,.4)', zIndex: '2147483647', pointerEvents: 'none' });
  document.documentElement.append(dot);
  addEventListener('mousemove', (e) => { dot.style.left = `${e.clientX}px`; dot.style.top = `${e.clientY}px`; }, true);
  addEventListener('mousedown', () => { dot.style.background = 'rgba(200,40,0,.95)'; }, true);
  addEventListener('mouseup', () => { dot.style.background = 'rgba(255,110,30,.55)'; }, true);
}));
const page = await context.newPage(); page.setDefaultTimeout(15_000);
const frames = [];
const cdp = await context.newCDPSession(page);
cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
  const file = join(dir, `${String(frames.length).padStart(6, '0')}.jpg`);
  writeFileSync(file, Buffer.from(data, 'base64')); frames.push({ file, at: metadata.timestamp });
  void cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
});

const captions = [];
// Each caption stays long enough to read before the next one replaces it.
const say = async (text) => { const last = captions.at(-1); if (last) await pause(Math.max(0, last.at + 1.2 + last.text.length / 18 - now())); captions.push({ text, at: now() }); console.log(`${(now() - captions[0].at).toFixed(0)}s  ${text}`); };
const pause = (s) => page.waitForTimeout(s * 1000);
const glide = async (target) => {
  await target.scrollIntoViewIfNeeded(); const b = await target.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 22 }); await pause(0.25);
};
const click = async (target) => { await target.waitFor(); await glide(target); await target.click(); };
const button = (name, scope = page) => scope.getByRole('button', { name }).first();
const send = async (text) => { const box = page.getByLabel('Message Genie'); await click(box); await box.pressSequentially(text, { delay: 45 }); await pause(0.4); await page.keyboard.press('Enter'); };
const answered = () => page.getByRole('button', { name: /^Send/ }).waitFor();
const go = async (path) => { const link = page.locator(`a[href="${path}"]:visible`).first(); if (await link.count()) await click(link); else await page.goto(url + path); };

try {
  await page.goto(url); await pause(1);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W, maxHeight: H });
  await say('Twiggy Genie: order food by talking to it. Restaurants and orders are simulated.'); await pause(3.5);
  const craving = page.getByLabel(/craving/i).first();
  await click(craving); await craving.pressSequentially('Kuch spicy chahiye 600 ke andar', { delay: 50 });
  await say('Ask in English, Hindi or Hinglish. Here: "I want something spicy under 600".'); await pause(1.5);
  await click(button('Ask Genie')); if (await button(/guest/i).isVisible().catch(() => false)) await click(button(/guest/i));
  await page.getByRole('heading', { name: 'How do you eat?' }).waitFor();
  await say('A new guest sets the food rules once. The backend enforces them, not the AI.'); await pause(1);
  await click(page.getByText('No meat, fish or egg')); await click(button('Continue'));
  await click(button('Peanut')); await pause(0.6); await click(button('Continue')); await click(button('Start ordering'));

  await page.getByRole('article').first().waitFor({ timeout: 40_000 }); await answered();
  await say('Genie understood the Hinglish and the limit, and searched the menu.'); await pause(3);
  await click(page.getByText('How Genie found this').first());
  await say('How Genie found this: real counts for each rule, and the tools that ran.'); await pause(4.5);
  await click(page.getByText('How Genie found this').first());
  await send('order the first one');
  const preview = page.getByRole('article', { name: 'Order preview' }).last(); await preview.waitFor({ timeout: 40_000 }); await answered();
  await say('An itemised preview. Nothing has been ordered yet.'); await pause(3.5);
  await send('yes but make it two'); await pause(1);
  await page.getByText(/2 × /).first().waitFor({ timeout: 40_000 }); await answered();
  await say('"Yes, but make it two" is not a clear yes. The cart changes, and Genie asks again.'); await pause(4);
  await click(button('Yes, place it', preview));
  const order = page.getByRole('article', { name: /^Order TG-/ }); await order.waitFor({ timeout: 30_000 });
  await say('Only a clear yes places the order. Tracking starts live.'); await pause(4);

  await go('/thali'); await click(page.getByRole('region', { name: 'Kitchens' }).getByRole('button').first());
  await say('Living Thali: your cart is a plate. Tap a dish to add it, or drag it on.');
  const shelf = page.getByRole('region', { name: 'Dishes to add' }); const plate = page.getByRole('list', { name: 'On your plate' }).getByRole('button');
  await click(shelf.getByRole('button', { name: /^Add / }).first()); await plate.nth(0).waitFor(); await pause(1);
  const dish = shelf.getByRole('button', { name: /^Add / }).nth(2); await glide(dish);
  const rim = await page.locator('[data-plate]').boundingBox();
  await page.mouse.down(); await page.mouse.move(rim.x + 60, rim.y + rim.height * 0.7, { steps: 30 }); await pause(0.2); await page.mouse.up();
  await plate.nth(1).waitFor(); await pause(2.5);

  await page.goto(`${url}/what-if`); await say('What-if Explorer: calculated alternatives, side by side. No AI guessing.'); await pause(1.2);
  await click(button('Get it 10 minutes sooner'));
  const option = page.getByRole('article').first(); await option.waitFor(); await option.scrollIntoViewIfNeeded(); await pause(3.5);
  await click(button('Use this plate', option)); await say('The cart changes only when you choose an option.'); await pause(2.5);
  await page.goto(`${url}/cart`); await click(button(/^Review order/)); await page.getByRole('dialog').waitFor();
  await say('Before checkout, the backend checks every rule again.'); await pause(4); await page.keyboard.press('Escape'); await pause(0.5);

  await page.goto(`${url}/groups`); await say('Group ordering: one cart, and each person keeps their own food rules.');
  const what = page.getByLabel('What is it for?'); await click(what); await what.pressSequentially('Friday lunch', { delay: 45 }); await click(button('Create group'));
  const invite = await page.getByLabel('Send this link to your group').inputValue();
  const friend = await (await browser.newContext()).newPage();
  await friend.goto(invite); await friend.getByLabel('Your name').fill('Kabir'); await friend.getByText('Jain-friendly vegetarian dishes only').click();
  await friend.getByRole('button', { name: 'Join the group' }).click(); await friend.getByRole('button', { name: /South Indian/ }).first().click();
  await friend.getByRole('button', { name: /^Add / }).first().click();
  const shared = page.getByRole('complementary', { name: 'Group cart' }); await shared.getByText('for Kabir').waitFor(); await glide(shared.getByText('for Kabir'));
  await say('Kabir joined from a second browser. The dish appears here without a reload.'); await pause(4);
  await click(button(/^Review order/, shared)); await click(button('Place order')); await page.waitForURL(/\/orders\/TG-/);
  await say('Only the host can place the order. The invite stops working afterwards.'); await pause(3);

  await page.goto(`${url}/connect`); await say('Any AI client can use the same 14 tools over MCP, under the same rules.'); await pause(4.5);
  await page.goto(`${url}/orders`); await click(page.locator('main a[href^="/orders/TG-"]').last());
  await say('Back to the first order: its status moved on while we looked around.'); await pause(5);
  await page.goto(url); await say('Try it: twiggy-genie-sesh.onrender.com'); await pause(4);
} catch (e) { await page.screenshot({ path: join(dir, 'failed.png') }).catch(() => {}); console.error('stopped at', page.url(), join(dir, 'failed.png')); throw e; }
finally { await cdp.send('Page.stopScreencast').catch(() => {}); var end = now(); await browser.close(); }

// Frames arrive only when the page changes, so each one is shown until the next.
const start = captions[0].at;
const shown = frames.map((f, i) => ({ file: f.file, from: Math.max(f.at, start), to: frames[i + 1]?.at ?? end })).filter((f) => f.to > start);
writeFileSync(join(dir, 'list.txt'), shown.map((f) => `file '${f.file.replaceAll('\\', '/')}'\nduration ${Math.max(0.001, f.to - f.from).toFixed(4)}`).join('\n'));
const text = captions.map((c, i) => {
  writeFileSync(join(dir, `c${i}.txt`), c.text);
  return `drawtext=fontfile='C\\:/Windows/Fonts/segoeui.ttf':textfile=c${i}.txt:expansion=none:fontsize=30:fontcolor=white:x=(w-text_w)/2:y=${H}+(${BAND}-text_h)/2:enable='between(t,${(c.at - start).toFixed(2)},${((captions[i + 1]?.at ?? end) - start - 0.01).toFixed(2)})'`;
});
writeFileSync(join(dir, 'filter.txt'), [`fps=25,scale=${W}:${H},pad=${W}:${H + BAND}:0:0:color=0x2b1a12`, ...text, 'format=yuv420p'].join(','));
execFileSync(process.env.FFMPEG ?? 'ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', 'list.txt', '-/vf', 'filter.txt', '-c:v', 'libx264', '-crf', '26', '-preset', 'veryfast', '-movflags', '+faststart', resolve(out)], { cwd: dir, stdio: 'inherit' });
console.log(`${out}: ${(end - start).toFixed(0)} s, ${frames.length} frames`);
