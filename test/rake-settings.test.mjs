import test from 'node:test';
import assert from 'node:assert/strict';
import {validateRakeSettings} from '../extension/rake-settings.mjs';
test('Rake defaults validate without permitting reverse sync or closed-ticket scope',()=>{
 const value={origin:'https://example.incidentiq.com/',resourcesFilter:' *agent* ',scope:'cw-recent',limit:'5'};
 assert.deepEqual(validateRakeSettings(value),{origin:'https://example.incidentiq.com',resourcesFilter:'*agent*',scope:'cw-recent',limit:5});
 for(const invalid of [{origin:'http://example.incidentiq.com'},{origin:'https://example.incidentiq.com/agent/dashboard'},{origin:'https://evil.test'},{resourcesFilter:''},{scope:'closed'},{limit:0},{limit:-1},{limit:1.5}])assert.throws(()=>validateRakeSettings({...value,...invalid}));
});
