
// Basic helpers
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const tpl = document.getElementById('rowTemplate');
const tbody = document.querySelector('#linesTable tbody');

// Elements
const addRowBtn = $('#addRowBtn');
const totalHtSpan = $('#totalHt');
const remiseInput = $('#remise');
const previewBtn = $('#previewBtn');
const generatePack = $('#generatePack');
const downloadCsv = $('#downloadCsv');
const downloadJson = $('#downloadJson');
const mailtoBtn = $('#mailtoBtn');
const resetBtn = $('#resetBtn');
const saveDbBtn = $('#saveDb');
const exportJsonBtn = $('#exportJson');
const xlsxInput = $('#xlsxInput');
const banner = $('#bannerMissing');
const bannerList = $('#bannerList');
const logoInput = $('#logoInput');
const logoPreview = $('#logoPreview');

// IndexedDB simple wrapper
function openDb(){
  return new Promise((resolve, reject)=>{
    const r = indexedDB.open('devis_dps_db',1);
    r.onupgradeneeded = ()=>{ r.result.createObjectStore('devis',{keyPath:'id'}); };
    r.onsuccess = ()=> resolve(r.result);
    r.onerror = ()=> reject(r.error);
  });
}
async function saveToDb(obj){
  const db = await openDb();
  return new Promise((res,rej)=>{
    const tx = db.transaction('devis','readwrite');
    const store = tx.objectStore('devis');
    obj.id = obj.id || ('d'+Date.now());
    store.put(obj);
    tx.oncomplete = ()=>{ res(obj.id); db.close(); };
    tx.onerror = ()=> rej(tx.error);
  });
}

// Rows
function createRow(data){
  const node = tpl.content.cloneNode(true);
  const tr = node.querySelector('tr');
  if(data){
    tr.querySelector('.postename').value = data.name||'';
    tr.querySelector('.desc').value = data.desc||'';
    tr.querySelector('.qty').value = data.qty||1;
    tr.querySelector('.unit').value = data.unit||'h';
    tr.querySelector('.pu').value = data.pu||0;
    tr.querySelector('.tva').value = data.tva||20;
  }
  attachRowEvents(tr);
  tbody.appendChild(node);
}
function attachRowEvents(tr){
  const qty = tr.querySelector('.qty');
  const pu = tr.querySelector('.pu');
  const tva = tr.querySelector('.tva');
  const del = tr.querySelector('.del');
  const montant = tr.querySelector('.montant');
  const inputs = [qty,pu,tva, tr.querySelector('.postename'), tr.querySelector('.desc'), tr.querySelector('.unit')];
  function recompute(){
    const q = parseFloat(qty.value)||0;
    const p = parseFloat(pu.value)||0;
    const m = q*p;
    montant.textContent = m.toFixed(2);
    saveAndRecalc();
  }
  inputs.forEach(i=>i.addEventListener('input',recompute));
  del.addEventListener('click',()=>{ tr.remove(); saveAndRecalc(); });
  recompute();
}

function getLines(){
  return Array.from(tbody.querySelectorAll('tr')).map(tr=>({
    name: tr.querySelector('.postename').value,
    desc: tr.querySelector('.desc').value,
    qty: parseFloat(tr.querySelector('.qty').value)||0,
    unit: tr.querySelector('.unit').value,
    pu: parseFloat(tr.querySelector('.pu').value)||0,
    tva: parseFloat(tr.querySelector('.tva').value)||0,
    montant: parseFloat(tr.querySelector('.montant').textContent)||0
  }));
}

function computeTotals(){
  const lines = getLines();
  let total = lines.reduce((s,l)=>s + (l.qty*l.pu),0);
  const remise = parseFloat(remiseInput.value)||0;
  total = total * (1 - remise/100);
  totalHtSpan.textContent = total.toFixed(2);
  return {total,lines,remise};
}

function validate(){
  const miss = [];
  if(!$('#clientName').value.trim()) miss.push('Nom du client');
  if(!$('#eventDate').value.trim()) miss.push('Date');
  if(!$('#city').value.trim()) miss.push('Ville');
  const lines = getLines();
  if(lines.length===0) miss.push('Au moins une ligne de devis');
  else{
    const validLine = lines.some(l=> l.name && l.qty>0 && l.pu>0);
    if(!validLine) miss.push('Lignes valides (quantité & PU)');
  }
  if(miss.length){ banner.classList.remove('hidden'); bannerList.textContent = miss.join(', '); return false; }
  banner.classList.add('hidden'); bannerList.textContent=''; return true;
}

function saveAndRecalc(){
  computeTotals();
  const state = {
    clientName: $('#clientName').value,
    eventDate: $('#eventDate').value,
    city: $('#city').value,
    devisRef: $('#devisRef').value,
    structureInfo: $('#structureInfo').value,
    mailBody: $('#mailBody').value,
    remise: $('#remise').value,
    lines: getLines(),
    logoData: logoPreview.src || ''
  };
  localStorage.setItem('devis_dps_v2', JSON.stringify(state));
  validate();
}

function loadState(){
  const raw = localStorage.getItem('devis_dps_v2');
  if(!raw) return;
  try{ const s = JSON.parse(raw);
    $('#clientName').value = s.clientName||'';
    $('#eventDate').value = s.eventDate||'';
    $('#city').value = s.city||'';
    $('#devisRef').value = s.devisRef||'';
    $('#structureInfo').value = s.structureInfo||$('#structureInfo').value;
    $('#mailBody').value = s.mailBody||$('#mailBody').value;
    $('#remise').value = s.remise||0;
    if(s.logoData){ logoPreview.src = s.logoData; logoPreview.classList.remove('hidden'); }
    tbody.innerHTML=''; (s.lines||[]).forEach(l=>createRow(l)); saveAndRecalc();
  }catch(e){console.warn(e)}
}

// UI actions
addRowBtn.addEventListener('click',()=>createRow());
remiseInput.addEventListener('input',saveAndRecalc);
$('#clientName').addEventListener('input',saveAndRecalc);
$('#eventDate').addEventListener('input',saveAndRecalc);
$('#city').addEventListener('input',saveAndRecalc);
$('#devisRef').addEventListener('input',saveAndRecalc);
$('#structureInfo').addEventListener('input',saveAndRecalc);
$('#mailBody').addEventListener('input',saveAndRecalc);
resetBtn.addEventListener('click',()=>{ if(confirm('Supprimer toutes les lignes et réinitialiser le devis ?')){ localStorage.removeItem('devis_dps_v2'); location.reload(); }});

previewBtn.addEventListener('click',()=>{ if(!validate()) return alert('Complétez les champs manquants indiqués en rouge.'); const {total,lines,remise} = computeTotals(); const html = buildPreviewHtml(total,lines,remise,false); const w = window.open('','_blank'); w.document.write(html); w.document.close(); });

generatePack.addEventListener('click', async ()=>{ await generatePackageZip(); });

downloadCsv.addEventListener('click',()=>{
  const {lines, total, remise} = computeTotals();
  let csv = 'Poste;Description;Quantité;Unité;PU;TVA;Montant HT\n';
  lines.forEach(l=>{
    csv += `${escapeCsv(l.name)};${escapeCsv(l.desc)};${l.qty};${l.unit};${l.pu};${l.tva};${(l.qty*l.pu).toFixed(2)}\n`;
  });
  csv += `;;;;;Remise;${remise}%\n`;
  csv += `;;;;;Total HT;${total.toFixed(2)}\n`;
  downloadBlob(csv,'devis.csv','text/csv');
});

downloadJson.addEventListener('click',()=>{
  const state = buildState();
  downloadBlob(JSON.stringify(state, null, 2),'devis.json','application/json');
});

mailtoBtn.addEventListener('click',()=>{
  if(!validate()) return alert('Complétez les champs manquants indiqués en rouge.');
  const {total,lines,remise} = computeTotals();
  const subject = encodeURIComponent(`Devis DPS - ${$('#devisRef').value || ''} ${$('#clientName').value || ''}`);
  let body = `${$('#mailBody').value}\n\n`;
  body += `Référence: ${$('#devisRef').value}\nDate: ${$('#eventDate').value}\nVille: ${$('#city').value}\n\n`;
  body += "Lignes:\n";
  lines.forEach(l=> body += `${l.name} - ${l.qty}${l.unit} x ${l.pu} = ${ (l.qty*l.pu).toFixed(2)} EUR\n`);
  body += `\nRemise: ${remise}%\nTotal HT: ${total.toFixed(2)} EUR\n\n`;
  body += `\n${$('#structureInfo').value}\n`;
  const mailto = `mailto:?subject=${subject}&body=${encodeURIComponent(body)}`;
  window.location.href = mailto;
});

saveDbBtn.addEventListener('click', async ()=>{ const state = buildState(); try{ const id = await saveToDb(state); alert('Enregistré localement (IndexedDB) — id: '+id); }catch(e){ alert('Erreur enregistrement: '+e); }});
exportJsonBtn.addEventListener('click',()=>{ const state = buildState(); downloadBlob(JSON.stringify(state,null,2),'devis-export.json','application/json'); });

function buildState(){ const {total,lines,remise} = computeTotals(); return {
  id: 'd'+Date.now(), createdAt: new Date().toISOString(),
  clientName: $('#clientName').value, eventDate: $('#eventDate').value, city: $('#city').value, devisRef: $('#devisRef').value,
  structureInfo: $('#structureInfo').value, mailBody: $('#mailBody').value, remise, total, lines, logoData: logoPreview.src||''
}; }

function downloadBlob(text,filename,type){ const blob = new Blob([text],{type}); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url); }
function escapeCsv(s){ return '"'+String(s||'').replace(/"/g,'""')+'"'; }

// Logo handling
logoInput.addEventListener('change', e=>{
  const f = e.target.files[0]; if(!f) return; const reader = new FileReader(); reader.onload = ()=>{ logoPreview.src = reader.result; logoPreview.classList.remove('hidden'); saveAndRecalc(); }; reader.readAsDataURL(f);
});

// XLSX import (client-side) using SheetJS if provided
xlsxInput.addEventListener('change', async (e)=>{
  const f = e.target.files[0]; if(!f) return;
  // load SheetJS from CDN dynamically
  const url = 'https://cdn.sheetjs.com/xlsx-latest/package/dist/xlsx.full.min.js';
  await loadScript(url);
  const data = await f.arrayBuffer();
  const workbook = XLSX.read(data);
  // assume first sheet contains template lines
  const first = workbook.SheetNames[0];
  const sheet = workbook.Sheets[first];
  const json = XLSX.utils.sheet_to_json(sheet,{header:1});
  // try to detect header row
  const headers = json[0].map(h=>String(h||'').toLowerCase());
  // map columns: recherche des colonnes type poste, description, qty, pu, tva
  const col = (names)=>{ for(let n=0;n<headers.length;n++){ if(names.some(x=>headers[n].includes(x))) return n; } return -1 };
  const nameCol = col(['poste','intitule','nom']);
  const descCol = col(['desc','description']);
  const qtyCol = col(['qte','quant','quantité','qty']);
  const puCol = col(['pu','prix','price','tarif']);
  const tvaCol = col(['tva']);
  // clear existing
  tbody.innerHTML='';
  for(let i=1;i<json.length;i++){
    const row = json[i]; if(!row) continue;
    createRow({
      name: nameCol>=0?row[nameCol]:row[0]||'',
      desc: descCol>=0?row[descCol]:'',
      qty: qtyCol>=0?(parseFloat(row[qtyCol])||1):1,
      unit:'h',
      pu: puCol>=0?(parseFloat(row[puCol])||0):0,
      tva: tvaCol>=0?(parseFloat(row[tvaCol])||20):20
    });
  }
  saveAndRecalc();
});
async function loadScript(src){ return new Promise((res,rej)=>{ if(window.XLSX){ return res(); } const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }

// Build printable HTML (single or multi)
function buildPreviewHtml(total,lines,remise,multi){
  const client = $('#clientName').value;
  const date = $('#eventDate').value;
  const ref = $('#devisRef').value;
  const struct = $('#structureInfo').value.replace(/\n/g,'<br/>');
  const logo = logoPreview.src || '';
  let rows = '';
  lines.forEach(l=> rows += `<tr><td>${esc(l.name)}</td><td>${esc(l.desc)}</td><td>${l.qty}</td><td>${l.unit}</td><td>${l.pu.toFixed(2)}</td><td>${(l.qty*l.pu).toFixed(2)}</td></tr>`);
  // Devis section
  const devisHtml = `\n<section style="page-break-after:always">\n  <div style="display:flex;justify-content:space-between;align-items:center">\n    <div>\n      <h2>Devis - ${esc(ref)}</h2>\n      <div><strong>Client :</strong> ${esc(client)}<br/><strong>Date :</strong> ${esc(date)}<br/><strong>Ville :</strong> ${esc($('#city').value)}</div>\n    </div>\n    <div style="text-align:right">${logo?`<img src="${logo}" style="height:80px">`:''}<div style="margin-top:10px;font-size:12px;color:#666">${esc($('#structureInfo').value)}</div></div>\n  </div>\n  <hr/>\n  <table style="width:100%;border-collapse:collapse;margin-top:12px">\n    <thead><tr><th>Poste</th><th>Description</th><th>Qté</th><th>Unité</th><th>PU HT</th><th>Montant HT</th></tr></thead><tbody>${rows}</tbody></table>\n  <h3>Total HT: ${total.toFixed(2)} EUR</h3>\n</section>`;
  // Convention (simple template, can be expanded)
  const conventionHtml = `\n<section style="page-break-after:always">\n  <h2>Convention - Dispositif Prévisionnel de Secours</h2>\n  <p>Entre ${esc($('#structureInfo').value.split('\n')[0]||'La structure')} et ${esc(client)} pour la prestation du ${esc(date)} à ${esc($('#city').value)}.</p>\n  <p>Référence devis : ${esc(ref)} - Total HT : ${total.toFixed(2)} EUR</p>\n  <div style="margin-top:30px">Signature structure: _____________________ &nbsp;&nbsp; Signature client: _____________________</div>\n</section>`;
  // Annexes & DPS evaluation (keeps prices visible)
  let annexRows = '';
  lines.forEach(l=> annexRows += `<tr><td>${esc(l.name)}</td><td>${esc(l.desc)}</td><td>${(l.qty*l.pu).toFixed(2)}</td></tr>`);
  const annexHtml = `\n<section style="page-break-after:always">\n  <h2>Annexes - Détail du devis</h2>\n  <table style="width:100%;border-collapse:collapse"><thead><tr><th>Poste</th><th>Description</th><th>Montant HT</th></tr></thead><tbody>${annexRows}</tbody></table>\n</section>`;
  const dpsHtml = `\n<section style="page-break-after:always">\n  <h2>Evaluation des risques - DPS</h2>\n  <p>Résumé des risques identifiés et mesures prévues. (Insérez ici le détail spécifique de l'évaluation — ce modèle conserve la visibilité des prix pour chaque mesure/ligne).</p>\n  <table style="width:100%;border-collapse:collapse"><thead><tr><th>Poste / Mesure</th><th>Description</th><th>Coût (EUR)</th></tr></thead><tbody>${annexRows}</tbody></table>\n</section>`;

  const full = `<!doctype html><html><head><meta charset=\"utf-8\"><title>Pack - ${esc(ref)}</title><style>body{font-family:Arial;padding:20px}table,th,td{border:1px solid #ddd;border-collapse:collapse}th,td{padding:6px;text-align:left}</style></head><body>${devisHtml}${conventionHtml}${annexHtml}${dpsHtml}<script>window.print();

window.print();


// --- New: generate package as a ZIP containing pack.html, devis.json and annex.csv ---
async function generatePackageZip() {
  // Ensure validation passed
  if(!validate()) { alert('Complétez les champs manquants indiqués en rouge.'); return; }
  const state = buildState();
  // Build full HTML package (multi-section) without auto-print script
  const fullHtml = buildPreviewHtml(state.total, state.lines, state.remise, true)
    .replace('<script>window.print();</script>', ''); // remove auto print in file

  // Build CSV annex
  let csv = 'Poste;Description;Quantité;Unité;PU;TVA;Montant HT\n';
  state.lines.forEach(l=>{
    csv += `${escapeCsv(l.name)};${escapeCsv(l.desc)};${l.qty};${l.unit};${l.pu};${l.tva};${(l.qty*l.pu).toFixed(2)}\n`;
  });
  csv += `;;;;;Remise;${state.remise}%\n`;
  csv += `;;;;;Total HT;${state.total.toFixed(2)}\n`;

  // Load JSZip dynamically
  if(!window.JSZip) {
    await loadScript('https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js');
  }
  const zip = new JSZip();
  zip.file(`${state.devisRef || 'devis'}-pack.html`, fullHtml);
  zip.file(`${state.devisRef || 'devis'}-devis.json`, JSON.stringify(state, null, 2));
  zip.file(`${state.devisRef || 'devis'}-annexes.csv`, csv);
  // add a simple README
  zip.file('README.txt', 'Package généré par Générateur Devis — Protection Civile. Contient: pack.html, devis.json, annexes.csv');

  const content = await zip.generateAsync({type:"blob"});
  const url = URL.createObjectURL(content);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${state.devisRef || 'devis'}-package.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);

  // Also save to IndexedDB
  try{ await saveToDb(state); }catch(e){ console.warn('save db', e); }
}
