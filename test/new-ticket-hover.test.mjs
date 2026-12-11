import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../extension/background.js',import.meta.url),'utf8');
function fixture({continuous=false,wrongTarget=false,role='new-ticket-option'}={}){
 let x=10,moves=0;const events=[],checks=[];
 const ctx={setTimeout:fn=>fn(),chrome:{runtime:{onMessage:{addListener(){}}},tabs:{update:async()=>{}},debugger:{detach:async()=>{},sendCommand:async(_target,_method,params)=>{events.push(params);if(params.type==='mouseMoved'){moves++;if(continuous||moves===1)x+=40;}}}},
 attach:async()=>null,read:async()=>[{result:{x,y:20}}],hit:async(_target,point)=>{checks.push(point.x);if(wrongTarget&&point.x!==10)throw Error('wrong ticket document');}};
 const run=()=>runInNewContext(source+';attachConnectWiseDebugger=attach;executeConnectWiseScript=read;verifyTicketClickHit=hit;trustedTicketControlClick(7,0,null,role,"Example Board","input.cw_serviceBoard");',{...ctx,role});
 return {run,events,checks};
}
test('a New Ticket option may settle after hover, with one press/release at the reverified position',async()=>{
 const f=fixture();await f.run();assert.deepEqual(f.events.map(e=>e.type),['mouseMoved','mouseMoved','mousePressed','mouseReleased']);assert.equal(f.events.at(-1).x,50);assert.ok(f.checks.filter(x=>x===50).length>=2);
});
test('continuously moving options stop before a mouse press',async()=>{
 const f=fixture({continuous:true});await assert.rejects(f.run(),/did not settle.*No click/);assert.equal(f.events.filter(e=>e.type==='mouseMoved').length,12);assert.equal(f.events.some(e=>e.type==='mousePressed'),false);
});
test('changed ticket or covered target after hover stops before a mouse press',async()=>{
 const f=fixture({wrongTarget:true});await assert.rejects(f.run(),/wrong ticket/);assert.equal(f.events.some(e=>e.type==='mousePressed'),false);
});
test('hover recovery never broadens Save retry behavior',async()=>{
 const f=fixture({role:'save'});await assert.rejects(f.run(),/did not settle/);assert.equal(f.events.filter(e=>e.type==='mouseMoved').length,1);assert.equal(f.events.some(e=>e.type==='mousePressed'),false);
});
