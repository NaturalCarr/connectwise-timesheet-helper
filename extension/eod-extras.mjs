export function normalizeVisitTimes(value = {}) {
 const result={};
 for(const key of ['arrivalTime','departureTime']){
  if(value[key]===undefined || value[key]==='')continue;
  if(typeof value[key]!=='string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value[key]))throw new Error(key+' must use HH:MM in 24-hour time.');
  result[key]=value[key];
 }
 return result;
}
export function renderVisitTimes(value) {
 const times=normalizeVisitTimes(value);
 const format=t=>{const [h,m]=t.split(':');return (Number(h)%12||12)+':'+m+' '+(Number(h)<12?'AM':'PM');};
 const fields=[];if(times.arrivalTime)fields.push('<strong>Arrival:</strong> '+format(times.arrivalTime));if(times.departureTime)fields.push('<strong>Departure:</strong> '+format(times.departureTime));
 const cell='border:1px solid #444;padding:8px;text-align:left;vertical-align:top';
 return fields.length?'<tr><td style="'+cell+'">Arrival time and departure time</td><td colspan="3" style="'+cell+'">'+fields.join(' &nbsp; | &nbsp; ')+'</td></tr>':'';
}
export function normalizeDocCams(value) {
 if(value == null)return null;
 if(typeof value!=='object' || Array.isArray(value))throw new Error('docCams must be an object.');
 const result={};
 if(value.inUse!==undefined){if(!Number.isSafeInteger(value.inUse)||value.inUse<0)throw new Error('DocCams in use must be a nonnegative whole number.');result.inUse=value.inUse;}
 if(value.neededIn!==undefined){if(!Array.isArray(value.neededIn) || value.neededIn.some(room=>!(typeof room==='string'&&room.trim()) && !(Number.isSafeInteger(room)&&room>=0)))throw new Error('DocCam neededIn must be an array of room designations.');result.neededIn=[...new Set(value.neededIn.map(room=>String(room).trim()))];}
 if(!Object.keys(result).length)throw new Error('Enter a DocCam count or rooms needing one.');
 return result;
}
export const formatInventoryCount = value => String(value ?? '').replace(/(\d+)\s*(?:[x×]\s*)?(M\d+)\b/gi, (_,amount,model) => amount+' x '+model.toUpperCase());
export function normalizeEodExtras(value = {}) {
 if(!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Daily Report details must be an object.');
 if(value.inventory !== undefined && !Array.isArray(value.inventory)) throw new Error('Inventory must be an array.');
 if(value.purchases !== undefined && !Array.isArray(value.purchases)) throw new Error('Purchases must be an array.');
 if(value.reportEntries !== undefined && !Array.isArray(value.reportEntries))throw new Error('reportEntries must be an array.');
 const reportEntries=(value.reportEntries||[]).map(row=>{
  if(!row || ['title','status','notes'].some(key=>typeof row[key]!=='string'||!row[key].trim()) || (row.nextStep!==undefined&&typeof row.nextStep!=='string'))throw new Error('Report-only entries require title, status and notes.');
  return {title:row.title.trim(),status:row.status.trim(),notes:row.notes.trim(),nextStep:row.nextStep?.trim()||''};
 });
 const inventory = (value.inventory || []).map(row => {
  if(!row || typeof row.item !== 'string' || !row.item.trim()) throw new Error('Each inventory row needs an item name.');
  let count = row.count;
  if(row.quantity !== undefined) {
   if(!Number.isSafeInteger(row.quantity) || row.quantity < 0) throw new Error('Inventory quantity must be a nonnegative whole number.');
   count = String(row.quantity)+(row.model ? ' x '+String(row.model).trim() : '');
  }
  if(typeof count !== 'string' || !count.trim()) throw new Error('Each inventory row needs count details or a quantity.');
  return {item:row.item.trim(),count:formatInventoryCount(count.trim())};
 });
 const grouped=[];
 for(const row of inventory){const prior=grouped.find(other=>other.item.toLowerCase()===row.item.toLowerCase());if(prior)prior.count+=', '+row.count;else grouped.push({...row});}
 const result={...normalizeVisitTimes(value),inventory:grouped,purchases:value.purchases || [],...(value.reportEntries!==undefined?{reportEntries}:{}),...(value.docCams!==undefined?{docCams:normalizeDocCams(value.docCams)}:{})}; renderEodExtras(result); return result;
}
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function renderEodExtras(record, integrated = false) {
 const cell = 'border:1px solid #444;padding:8px;text-align:left;vertical-align:top';
 const table = rows => '<table style="border-collapse:collapse;border:1px solid #444;color:#111;background:#fff" border="1" cellspacing="0" cellpadding="8">'+rows+'</table>';
 const inventory = (record.inventory || []).filter(row => String(row.item || '').trim() || String(row.count || '').trim());
 const purchases = (record.purchases || []).filter(row => row.item || row.quantity || row.url || row.reason);
 let html = inventory.length ? '<h3>Inventory</h3>'+table('<tr><th style="'+cell+'">Item</th><th style="'+cell+'">Count / details</th></tr>'+inventory.map(row => '<tr><td style="'+cell+'">'+escape(row.item)+'</td><td style="'+cell+'">'+escape(formatInventoryCount(row.count))+'</td></tr>').join('')) : '';
 if(integrated) html = inventory.length ? '<tr><th colspan="4" style="'+cell+';background-color:#eee">Inventory</th></tr>'+inventory.map(row => '<tr><th colspan="2" style="'+cell+'">'+escape(row.item)+'</th><td colspan="2" style="'+cell+'">'+escape(formatInventoryCount(row.count))+'</td></tr>').join('') : '';
 const reportRows=(record.reportEntries||[]).map(row=>'<tr>'+[row.title,row.status,row.notes,row.nextStep||'N/A'].map(value=>'<td style="'+cell+'">'+escape(value).replace(/\n/g,'<br>')+'</td>').join('')+'</tr>').join('');
 if(reportRows)html=(integrated?reportRows:table(reportRows))+html;
 const docCams=normalizeDocCams(record.docCams);
 if(docCams){const left='<strong>DocCams (In Use)</strong>: '+(docCams.inUse===undefined?'Not recorded':docCams.inUse);
 const right='<strong>DocCam needed In</strong>: '+(docCams.neededIn===undefined?'Not recorded':docCams.neededIn.length?docCams.neededIn.map(escape).join(', '):'None');
 const row='<tr><td'+(integrated?' colspan="2"':'')+' style="'+cell+'">'+left+'</td><td'+(integrated?' colspan="2"':'')+' style="'+cell+'">'+right+'</td></tr>';
 html+=integrated?row:table(row);}
 if(purchases.length) {
  const purchaseRows=purchases.map(row => {
   let url; try { url = new URL(row.url); } catch { throw new Error('Enter a valid purchase link.'); }
   if(!['https:','http:'].includes(url.protocol)) throw new Error('Purchase links must use https:// or http://.');
   if(!String(row.item || '').trim() || !Number.isSafeInteger(Number(row.quantity)) || Number(row.quantity) < 1) throw new Error('Each purchase needs an item name and a positive whole-number quantity.');
   if(row.reason!==undefined && typeof row.reason!=='string')throw new Error('Purchase reason must be text.');
   const span=integrated?' colspan="2"':'';
   return '<tr><td'+span+' style="'+cell+'"><a href="'+escape(url.href)+'">'+escape(row.item)+' × '+Number(row.quantity)+'</a></td><td'+span+' style="'+cell+'">'+escape(row.reason || '')+'</td></tr>';
  }).join('');
  const headings='<tr><th'+(integrated?' colspan="2"':'')+' style="'+cell+'">Item</th><th'+(integrated?' colspan="2"':'')+' style="'+cell+'">Reason</th></tr>';
  html+=integrated?'<tr><td colspan="4" style="'+cell+'"><h3>Recommended purchases</h3></td></tr>'+headings+purchaseRows:'<h3>Recommended purchases</h3>'+table(headings+purchaseRows);
 }

 return html;
}
