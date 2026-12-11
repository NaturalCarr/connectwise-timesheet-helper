import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {validateSiteContacts,siteFallbackContact} from '../extension/site-contacts.mjs';
import {validateDefaults,configFields} from '../extension/config-settings.mjs';
const row={company:'Example',site:'North',contact:'Helpdesk',email:'desk@example.org'};
test('site fallback is optional and scoped to exact Company and Site',()=>{
 const settings={siteFallbackContacts:[row]};assert.deepEqual(validateSiteContacts(),[]);
 assert.equal(siteFallbackContact(settings,'Other','North'),null);assert.equal(siteFallbackContact(settings,'Example','South'),null);
 assert.deepEqual(siteFallbackContact(settings,' example ','NORTH'),{name:'Helpdesk',email:'desk@example.org'});
 assert.throws(()=>validateSiteContacts([row,{...row,site:'north'}]),/Duplicate/);
 assert.throws(()=>validateSiteContacts([{...row,email:''}]),/email/);
 assert.throws(()=>validateSiteContacts([{...row,unexpected:true}]),/Invalid/);
 const defaults={...Object.fromEntries(configFields.map(k=>[k,'Example'])),siteFallbackContacts:[row]};
 assert.deepEqual(validateDefaults(defaults).siteFallbackContacts,[row]);
});
const source=readFileSync(new URL('../extension/quality-browser.js',import.meta.url),'utf8');
async function fixture(primary,{fallbackUnique=true,fallbackConfigured=true,rejectEmail=false,changeContact=false,dropEmailOnReload=false}={}){
 const calls=[],ticket={company:'Example',site:'North',requestor:{name:'Original Staff',email:'staff@example.org'},...(fallbackConfigured?{fallbackContact:{name:'Helpdesk',email:'desk@example.org'}}:{})};
 let selected=false,activeEmail='',saved=false,overrideEmail='';
 const record={};
 const context={structuredClone,setTimeout:fn=>fn(),cwActiveAction:record,cwActionJournal:async()=>calls.push('journal'),connectwiseTab:async()=>{},inspectTicketFrame(){},matchingFrame:async()=>({frameId:0,state:{status:'Working Issue Now'}}),clearStatusEmailRecipients(){},verifyTicketStatus(){},trustedTicketSave:async()=>{calls.push('save');saved=true;},reloadConnectWiseSafely:async()=>{calls.push('reload');if(dropEmailOnReload)overrideEmail='';},
 trustedTicketText:async(_tab,_frame,selector,email)=>{assert.equal(selector,'input.cw_emailAddress');calls.push('email:'+email);if(rejectEmail)throw Error('Email field is read-only.');overrideEmail=email;},
 executeConnectWiseScript:async({func,args})=>{
  if(func.name==='contactExceptionSurface'){calls.push('keep-contact');return [{result:{valid:true,contact:'Existing Contact',email:'it@example.org',picker:false}}];}
  if(func.name==='inspectTicketQuality'){
   const expected=args[1],contact=changeContact&&overrideEmail?'Other Contact':selected?'Helpdesk':'Existing Contact',email=overrideEmail||(selected?activeEmail:'it@example.org');
   const matched=email===(expected.emailOverride?.email||expected.requestor.email)&&(!expected.emailOverride||contact===expected.emailOverride.contact);
   return [{result:{valid:true,verified:matched,mismatches:matched?[]:['requestor'],state:{contact,email}}}];
  }
  if(func.name==='contactEmailPickerStep'){
   const email=args[2],action=args[3];calls.push(action+':'+email);
   if(action==='open')return [{result:{opened:true}}];if(action==='ready')return [{result:{ready:true}}];
   if(action==='search'){activeEmail=email;return [{result:{searched:true}}];}
   if(action==='select'){selected=true;return [{result:{selected:true}}];}
   return [{result:email==='staff@example.org'?primary:fallbackUnique?{ready:true}:{ready:false,count:2,exact:2}}];
  }
  if(func.name==='verifyTicketStatus')return [{result:{verified:saved}}];
  return [{result:true}];
 }};
 const run=runInNewContext(source+';ensureTicketQualityInTab',context);
 try{return {result:await run({tabId:7,ticketId:123,ticket}),calls,record,ticket};}catch(error){return {error,calls,record,ticket};}
}
test('confirmed fresh empty result uses unique fallback, journals before selection, saves once and verifies reload',async()=>{
 const {result,calls,record,ticket}=await fixture({ready:false,empty:true,fresh:true});
 assert.equal(result.verified,true);assert.equal(result.contactFallback.status,'saved_verified');
 assert.equal(result.contactFallback.requested.email,'staff@example.org');assert.equal(ticket.requestor.email,'staff@example.org');
 assert.equal(record.contactFallback.reason,'confirmed_empty_email_search');assert.ok(calls.indexOf('journal')<calls.indexOf('select:desk@example.org'));
 assert.equal(calls.filter(c=>c==='save').length,1);assert.ok(calls.includes('reload'));
 assert.ok(calls.includes('email:staff@example.org'));assert.equal(result.contactFallback.ticketEmail,'staff@example.org');assert.equal(result.contactFallback.mode,'site_contact_with_requestor_email');
});
test('stale empty, unavailable and ambiguous searches never fall back or save',async()=>{
 for(const [primary,options] of [[{ready:false,empty:true,fresh:false},{}],[{ready:false,waiting:true},{}],[{ready:false,count:2,exact:2},{}],[{ready:false,empty:true,fresh:true},{fallbackUnique:false}]]){
  const {error,calls}=await fixture(primary,options);assert.ok(error);assert.equal(calls.includes('save'),false);assert.equal(calls.includes('select:desk@example.org'),false);
  if(options.fallbackUnique!==false)assert.equal(calls.includes('search:desk@example.org'),false);
 }
});
test('confirmed missing requestor without a site fallback keeps Contact and saves their email independently',async()=>{
 const {result,error,calls,record}=await fixture({ready:false,empty:true,fresh:true},{fallbackConfigured:false});
 assert.equal(error,undefined);assert.equal(result.verified,true);assert.ok(calls.includes('keep-contact'));assert.ok(calls.includes('email:staff@example.org'));
 assert.equal(calls.filter(c=>c==='save').length,1);assert.equal(result.contactFallback.mode,'email_only');assert.equal(result.contactFallback.selected.name,'Existing Contact');
 assert.equal(record.contactFallback.ticketEmail,'staff@example.org');assert.equal(calls.some(c=>c.startsWith('select:')),false);
});
test('read-only Email or a changed Contact blocks Save; lost email after reload never repeats Save',async()=>{
 for(const options of [{rejectEmail:true},{changeContact:true},{dropEmailOnReload:true}]){
  const {error,calls}=await fixture({ready:false,empty:true,fresh:true},{fallbackConfigured:false,...options});
  assert.ok(error);assert.equal(calls.filter(c=>c==='save').length,options.dropEmailOnReload?1:0);
 }
});
