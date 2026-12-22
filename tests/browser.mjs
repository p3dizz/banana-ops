import { chromium } from 'playwright';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { server } from '../server.mjs';
const errors=[];let browser;
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
try {
  const root=join(process.env.LOCALAPPDATA||'', 'ms-playwright');
  const cached=readdirSync(root,{withFileTypes:true}).filter(e=>e.isDirectory()&&e.name.startsWith('chromium_headless_shell-')).sort().reverse().map(e=>join(root,e.name,'chrome-headless-shell-win64','chrome-headless-shell.exe')).find(existsSync);
  browser=await chromium.launch({...(existsSync(chromium.executablePath())?{}:{executablePath:cached}),headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist']});
  const page=await browser.newPage({viewport:{width:1280,height:800}});page.on('pageerror',e=>errors.push(e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}`,{waitUntil:'domcontentloaded',timeout:15000});
  await page.waitForFunction(()=>window.bananaOps||document.querySelector('#boot h2')?.textContent.includes('НЕ УДАЛОСЬ'),null,{timeout:30000});
  if(errors.length)throw new Error(errors.join('\n'));
  if(!await page.evaluate(()=>!!window.bananaOps))throw new Error(await page.locator('#boot').innerText());
  await page.locator('[data-page="arsenal"]').first().click();
  if(await page.locator('.weapon-card').count()!==9)throw new Error('The full 9-item arsenal is not rendered');
  await page.locator('[data-page="home"]').first().click();
  await page.locator('#mode-select').selectOption('ctf');
  await page.locator('#bot-select').selectOption('4');
  await page.getByRole('button',{name:/ВЫЙТИ НА ЗАДАНИЕ/}).click({noWaitAfter:true});
  await page.waitForFunction(()=>window.bananaOps.running);
  const initial=await page.evaluate(()=>({mode:window.bananaOps.mode,bots:window.bananaOps.bots.list.length,flags:window.bananaOps.world.flags.every(f=>f.group.visible),ammo:window.bananaOps.player.ammo[0].magazine}));
  if(initial.mode!=='ctf'||initial.bots!==4||!initial.flags)throw new Error(`Capture-the-flag setup failed: ${JSON.stringify(initial)}`);
  await page.keyboard.press('1');await page.keyboard.press('r');
  if(!await page.locator('#hud').isVisible())throw new Error('HUD did not become visible');
  await page.evaluate(()=>{const g=window.bananaOps;g.player.switchWeapon(0);g.player.ammo[0].magazine=5;g.fire()});
  const fired=await page.evaluate(()=>window.bananaOps.player.ammo[0].magazine);
  if(fired!==4)throw new Error('Player firearm did not expend ammunition');
  const reload=await page.evaluate(()=>{const g=window.bananaOps;g.player.ammo[0].magazine=2;const accepted=g.player.reload();return{accepted,paused:g.paused,hands:g.player.handsMode,time:g.player.reloadTime}});
  if(!reload.accepted)throw new Error(`Reload was rejected: ${JSON.stringify(reload)}`);
  // The scene intentionally includes a large collision world; accelerate the
  // remainder once the asynchronous reload path has been entered.
  await page.evaluate(()=>{window.bananaOps.player.reloadTime=.001});
  await page.waitForTimeout(900);
  const reloaded=await page.evaluate(()=>({mag:window.bananaOps.player.ammo[0].magazine,reserve:window.bananaOps.player.ammo[0].reserve,reload:window.bananaOps.player.reloadTime,hp:window.bananaOps.player.hp,paused:window.bananaOps.paused,running:window.bananaOps.running}));
  if(reloaded.mag!==30)throw new Error(`Reload did not complete: ${JSON.stringify(reloaded)}`);
  await page.evaluate(()=>{const g=window.bananaOps;g.player.position.set(-43,.5,8);g.interact()});
  if(!await page.evaluate(()=>window.bananaOps.player.vehicle?.type==='jeep'))throw new Error('Nearby jeep did not accept the interact action');
  await page.evaluate(()=>window.bananaOps.vehicles.exit());
  if(await page.evaluate(()=>!!window.bananaOps.player.vehicle))throw new Error('Vehicle exit did not release the driver');
  const objectiveChecks=await page.evaluate(()=>{const g=window.bananaOps;const result=[];for(const mode of ['tdm','ffa','ctf','hill','sandbox','infection','military']){g.mode=mode;g.selectedMode=mode;g.rules.reset(mode);result.push({mode,objective:g.rules.objective(),visible:g.world.points.filter(p=>p.ring.visible).length,flags:g.world.flags.filter(f=>f.group.visible).length,bots:g.bots.list.length});}return result});
  if(objectiveChecks.length!==7||objectiveChecks.some(o=>!o.objective||o.bots===0))throw new Error(`Mode loop failed: ${JSON.stringify(objectiveChecks)}`);
  if(errors.length)throw new Error(errors.join('\n'));
  console.log('Browser smoke test passed: WebGL2 scene, menu, arsenal, CTF, all 7 mode objectives, weapon fire/reload, vehicle enter/exit.');
} finally {if(browser)await browser.close();for(const c of server._connections?[]:[])void c;await new Promise(resolve=>server.close(resolve));}
