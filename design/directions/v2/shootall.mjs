import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const dir = '/tmp/dir/screens';
const files = fs.readdirSync(dir).filter(f => f.endsWith('.html')).sort();
const browser = await puppeteer.launch({ executablePath:'/usr/bin/google-chrome', headless:'shell', args:['--no-sandbox','--disable-dev-shm-usage','--force-color-profile=srgb','--allow-file-access-from-files'] });
fs.mkdirSync('/tmp/dir/png',{recursive:true});
for (const f of files) {
  const pg = await browser.newPage();
  await pg.setViewport({ width: 390, height: 900, deviceScaleFactor: 2 });
  await pg.goto(`file://${dir}/${f}`, { waitUntil:'load' });
  await pg.evaluate(()=>document.fonts.ready);
  await new Promise(r=>setTimeout(r,250));
  const h = await pg.evaluate(()=>Math.ceil(document.body.getBoundingClientRect().height));
  await pg.setViewport({ width: 390, height: h, deviceScaleFactor: 2 });
  await new Promise(r=>setTimeout(r,200));
  await pg.screenshot({ path: `/tmp/dir/png/${f.replace('.html','.png')}` });
  console.log(f, h);
  await pg.close();
}
await browser.close();
