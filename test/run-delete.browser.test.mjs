import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const require=createRequire(import.meta.url);let chromium;try{({chromium}=require('playwright'));}catch{}
test('History deletes only unused validations and Undo survives reload without browser actions',{skip:!chromium},async()=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',headless:true});
 try{const page=await browser.newPage();
 await page.route('https://helper.test/**',async route=>{const path=new URL(route.request().url()).pathname.slice(1);try{await route.fulfill({body:readFileSync(new URL('../extension/'+path,import.meta.url)),contentType:path.endsWith('.mjs')||path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':'text/html'});}catch{await route.fulfill({status:404,body:''});}});
 await page.addInitScript(()=>{
  const plan={date:'2026-12-02',tickets:[{ticket:{summary:'Example validated work'},timeEntries:[]}]};
  if(!localStorage.getItem('runs'))localStorage.setItem('runs',JSON.stringify(Object.fromEntries(['ready','stopped','completed'].map((state,i)=>['runHistory:'+state,{id:state,state,plan,createdAt:'2026-12-02T08:00:00Z',updatedAt:'2026-12-02T08:00:00Z',diagnostics:[],...(i?{result:{ok:false,results:[]}}:{})}]))));
  const data=()=>JSON.parse(localStorage.getItem('runs'));
  window.chrome={runtime:{getURL:path=>'https://helper.test/'+path,async sendMessage(){throw Error('No CW action allowed');}},storage:{local:{async get(keys){const d=data();return keys===null?d:Object.fromEntries((Array.isArray(keys)?keys:[keys]).map(k=>[k,d[k]]));},async set(values){localStorage.setItem('runs',JSON.stringify({...data(),...values}));},async remove(key){const d=data();delete d[key];localStorage.setItem('runs',JSON.stringify(d));}}}};
 });
 await page.goto('https://helper.test/history.html');await page.waitForFunction(()=>document.querySelectorAll('#runs article').length===3);
 assert.equal(await page.getByRole('button',{name:'Delete validated run',exact:true}).count(),1);
 await page.getByRole('button',{name:'Delete validated run',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('#runs article').length===2);
 await page.reload();await page.getByRole('button',{name:'Undo last deletion',exact:true}).waitFor({state:'visible'});
 await page.getByRole('button',{name:'Undo last deletion',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('#runs article').length===3);
 assert.equal(await page.getByRole('button',{name:'Delete validated run',exact:true}).count(),1);
 }finally{await browser.close();}
});
