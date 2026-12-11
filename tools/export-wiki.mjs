import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

// Export only public documentation. Publishing remains a separate Git action.
const root=fileURLToPath(new URL('../',import.meta.url));
const output=resolve(process.argv[2]||resolve(root,'.local/wiki-pages'));
const repo='https://github.com/NaturalCarr/connectwise-timesheet-helper';
const wiki=repo+'/wiki';
const source=repo+'/blob/codex/reconstructed-history/docs/';
const read=name=>readFileSync(resolve(root,name),'utf8').replace(/\r\n/g,'\n');
const topics=[
 ['ticket-instructions','Tickets-and-Time','Tickets and time'],
 ['timesheet-and-report-instructions','Timesheets-and-Reports','Timesheets and reports'],
 ['rake-instructions','IIQ-Rake','IIQ Rake'],
 ['history-and-resume','History-and-Resume','History and Resume'],
 ['run-controls','Run-Controls','Run controls'],
 ['contact-and-owner-recovery','Contacts-and-Owners','Contacts and Owners'],
 ['site-acronym-settings','Site-Acronyms','Site Acronyms'],
 ['conflicting-extensions','Conflicting-Extensions','Conflicting Extensions'],
 ['updating-the-helper','Updating-the-Helper','Updating the helper'],
 ['cli-and-private-data','CLI-and-Privacy','CLI and private data']
];
const slug=text=>text.toLowerCase().replace(/[^\w\s-]/g,'').replace(/\s+/g,'-');
const topicByAnchor=new Map(topics.map(topic=>[topic[0],topic]));
function links(text){
 return text.replace(/\]\(([^)]+)\)/g,(match,target)=>{
  if(/^(?:docs\/)?USAGE\.md#/.test(target)){
   const topic=topicByAnchor.get(target.split('#')[1]);if(!topic)throw Error('Unknown guide anchor: '+target);
   return ']('+wiki+'/'+topic[1]+')';
  }
  if(target==='README.md')return ']('+wiki+')';
  if(target==='FAQ.md'||target==='docs/FAQ.md')return ']('+wiki+'/FAQ)';
  if(target==='../README.md')return ']('+repo+')';
  if(/^[A-Z_]+\.md$/.test(target))return ']('+source+target+')';
  return match;
 });
}
const pages=new Map();
const guide=read('docs/USAGE.md');
const sections=[...guide.matchAll(/^## (.+)\n([\s\S]*?)(?=^## |$(?![\s\S]))/gm)];
if(sections.length!==topics.length)throw Error('User guide topics changed; update the Wiki topic map before exporting.');
for(const section of sections){
 const topic=topicByAnchor.get(slug(section[1]));if(!topic)throw Error('Unknown user guide topic: '+section[1]);
 pages.set(topic[1]+'.md','# '+topic[2]+'\n\n[Home]('+wiki+') · [User guide]('+wiki+'/User-guide) · [FAQ]('+wiki+'/FAQ)\n\n'+links(section[2].trim())+'\n');
}
const readme=read('README.md');
const compatibility=readme.match(/## Browser compatibility\n([\s\S]*?)(?=\n## )/)?.[1]?.trim();
if(!compatibility)throw Error('README compatibility list was not found.');
const wikiCompatibility=compatibility.replaceAll('src="docs/assets/','src="https://raw.githubusercontent.com/NaturalCarr/connectwise-timesheet-helper/codex/reconstructed-history/docs/assets/');
const install=readme.match(/## Install\n([\s\S]*?)(?=\n## )/)?.[1]?.trim();
if(!install)throw Error('README installation steps were not found.');
const navigation=topics.map(([,page,title])=>'- ['+title+']('+wiki+'/'+page+')').join('\n');
pages.set('User-guide.md','# User guide\n\n## Browser compatibility\n\n'+wikiCompatibility+'\n\n## Install\n\n'+install+'\n\n## Workflows\n\n'+navigation+'\n\n[Frequently asked questions]('+wiki+'/FAQ)\n');
pages.set('FAQ.md',links(read('docs/FAQ.md')));
pages.set('Home.md','# ConnectWise Timesheet Helper\n\nGuides and answers for tickets, timesheets, Daily Reports, IIQ Rake, and recovery.\n\n## Browser compatibility\n\n'+wikiCompatibility+'\n\n- [Install and get started]('+wiki+'/User-guide)\n- [Frequently asked questions]('+wiki+'/FAQ)\n- [Download the extension]('+repo+'/releases/latest)\n- [Project repository]('+repo+')\n\nUse **Find a page or section** on the right to find a topic, or choose a guide below.\n\n## Guides\n\n'+navigation+'\n\n## JSON and development\n\n- [Prepare work JSON]('+source+'AGENTS.md)\n- [Daily JSON reference]('+source+'DAILY_JSON.md)\n- [Agent protocol and CLI commands]('+source+'AGENT_PROTOCOL.md)\n');
pages.set('_Sidebar.md','## Helper docs\n\n- [Home]('+wiki+')\n- [Install and user guide]('+wiki+'/User-guide)\n- [FAQ]('+wiki+'/FAQ)\n\n## Guides\n\n'+navigation+'\n\n## Links\n\n- [Download]('+repo+'/releases/latest)\n- [Repository]('+repo+')\n- [JSON reference]('+source+'DAILY_JSON.md)\n');
pages.set('_Footer.md','[Wiki home]('+wiki+') · [FAQ]('+wiki+'/FAQ) · [Repository]('+repo+')\n\nDocumentation is maintained from the repository’s public docs.\n');
for(const [name,text] of pages){
 for(const match of text.matchAll(/\]\(([^)]+)\)/g)){
  const target=match[1];
  if(target.startsWith(wiki+'/')){const page=target.slice(wiki.length+1).split('#')[0];if(page&&!pages.has(page+'.md'))throw Error(name+': missing Wiki target '+page);}
  else if(!/^https?:|^#/.test(target))throw Error(name+': unresolved relative link '+target);
 }
}
mkdirSync(output,{recursive:true});
for(const [name,text] of pages)writeFileSync(resolve(output,name),text.trimEnd()+'\n');
console.log('Exported and checked '+pages.size+' Wiki files to '+output);
