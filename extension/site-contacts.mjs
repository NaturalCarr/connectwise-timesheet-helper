const norm=value=>String(value??'').trim().toLowerCase();
export function validateSiteContacts(rows=[]){
 if(!Array.isArray(rows))throw Error('Site fallback contacts must be a list.');
 const seen=new Set();
 return rows.map(row=>{
  if(!row||typeof row!=='object'||Object.keys(row).some(k=>!['company','site','contact','email'].includes(k)))throw Error('Invalid site fallback Contact.');
  if(['company','site','email'].some(k=>typeof row[k]!=='string'||!row[k].trim())||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email.trim()))throw Error('Each site fallback needs an exact Company, Site and Contact email.');
  if(row.contact!==undefined&&(typeof row.contact!=='string'||!row.contact.trim()))throw Error('Fallback Contact name must be nonempty when supplied.');
  const entry={company:row.company.trim(),site:row.site.trim(),email:norm(row.email),...(row.contact?{contact:row.contact.trim()}:{})};
  const key=JSON.stringify([norm(entry.company),norm(entry.site)]);if(seen.has(key))throw Error('Duplicate fallback Contact for Company and Site.');seen.add(key);return entry;
 });
}
export function siteFallbackContact(settings,company,site){
 const row=validateSiteContacts(settings.siteFallbackContacts).find(row=>norm(row.company)===norm(company)&&norm(row.site)===norm(site));
 return row?{email:row.email,...(row.contact?{name:row.contact}:{})}:null;
}
