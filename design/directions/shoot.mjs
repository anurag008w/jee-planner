import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const browser = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'shell', args:['--no-sandbox','--disable-dev-shm-usage','--force-color-profile=srgb','--allow-file-access-from-files'] });
fs.mkdirSync('/tmp/dir/out',{recursive:true});
for (const k of ['a','b','c']) {
  const pg = await browser.newPage();
  await pg.setViewport({ width: 390, height: 900, deviceScaleFactor: 2 });
  await pg.goto(`file:///tmp/dir/${k}.html`, { waitUntil:'load' });
  await pg.evaluate(()=>document.fonts.ready);
  await new Promise(r=>setTimeout(r,400));
  const h = await pg.evaluate(()=>document.body.scrollHeight);
  await pg.setViewport({ width: 390, height: h, deviceScaleFactor: 2 });
  await new Promise(r=>setTimeout(r,300));
  await pg.screenshot({ path: `/tmp/dir/out/${k}.png` });
  console.log(k, 'height', h);
  await pg.close();
}
await browser.close();
