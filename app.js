'use strict';
const EL=id=>document.getElementById(id);
const names={SPY:'S&P 500',RSP:'S&P 500 Equal Weight',XLK:'Technology',XLE:'Energy',XLI:'Industrials',XLC:'Communication Services',XLF:'Financials',XLU:'Utilities',XLY:'Consumer Discretionary',XLB:'Materials',XLRE:'Real Estate',XLV:'Health Care',XLP:'Consumer Staples'};
const tickers=Object.keys(names), sectors=tickers.slice(2);
const periods={daily:{title:'Daily',sub:'Previous session close to latest session close'},weekly:{title:'Weekly',sub:'Previous week’s final close to latest session close (WTD)'},monthly:{title:'Monthly',sub:'Previous month’s final close to latest session close (MTD)'},yearly:{title:'Yearly',sub:'Previous year’s final close to latest session close (YTD)'}};
const seedRows=[['SPY',3.3,414,503],['RSP',null,null,null],['XLK',5.7,68,76],['XLE',2.6,21,21],['XLI',2.2,72,83],['XLC',2.1,17,22],['XLF',2.0,69,77],['XLU',1.8,30,30],['XLY',1.8,36,48],['XLB',1.1,18,24],['XLRE',1.0,27,30],['XLV',0.8,35,59],['XLP',0.3,21,33]];
const seed=()=>({daily:seedRows.map(([ticker,change,higher,total])=>({period:'daily',ticker,change,higher,observed:total,total,date:'2026-12-17',source:'Supplied Carson / Yahoo Finance snapshot'}))});
let sharedData=seed(), data=sharedData, localOverride=false, feedState='Loading shared snapshot…';
try{const saved=JSON.parse(localStorage.getItem('mbm-public-v1')||'null');if(saved&&typeof saved==='object'&&Object.keys(saved).length){data=saved;localOverride=true}}catch(e){}
function refreshFeedLabel(){EL('feedStatus').textContent=localOverride?'Local imported snapshot':feedState;}
async function loadSharedSnapshot(){
  try{
    const res=await fetch('./breadth-snapshot.csv',{cache:'no-store'});
    if(!res.ok)throw Error('Shared snapshot unavailable');
    sharedData=validateCSV(await res.text());
    feedState='Published end-of-session snapshot';
  }catch(e){feedState='Included Dec 17 snapshot (shared feed unavailable)';}
  if(!localOverride)data=sharedData;
  render();
}
let period='daily';
const isnum=x=>typeof x==='number'&&Number.isFinite(x);
const number=x=>isnum(x)?x.toLocaleString('en-US'):'—';
const percent=(n,sign=true,suffix='%')=>!isnum(n)?'—':(sign&&n>0?'+':'')+n.toFixed(1)+suffix;
const ratio=r=>isnum(r.higher)&&isnum(r.observed)&&r.observed>0?r.higher/r.observed*100:null;
const byTicker=()=>Object.fromEntries((data[period]||[]).map(r=>[r.ticker,r]));
const getRow=(map,ticker)=>map[ticker]||{period,ticker,change:null,higher:null,observed:null,total:null,date:'',source:''};
const currentSpread=(r,spy)=>isnum(r.change)&&isnum(spy.change)?r.change-spy.change:null;
function c(caption,cls,content){const x=document.createElement(caption);if(cls)x.className=cls;if(content!=null)x.textContent=content;return x;}
function signed(el,n,suffix='%'){el.textContent=percent(n,true,suffix);el.className=!isnum(n)?'':n>0?'up':n<0?'down':'';}
function heat(n,scale){if(!isnum(n))return '#ece8df'; if(Math.abs(n)<1e-10)return '#f5efdf';const z=Math.min(1,Math.abs(n)/Math.max(scale,0.01)),a=.10+z*.86;const base=[255,249,238],target=n>0?[112,213,145]:[239,137,146];return 'rgb('+base.map((v,i)=>Math.round(v+(target[i]-v)*a)).join(',')+')';}
function displayDate(s){if(!s)return 'No snapshot';const d=new Date(s+'T12:00:00');return isNaN(d)?s:d.toLocaleDateString('en-US',{year:'numeric',month:'short',day:'numeric'});}
function details(){const map=byTicker(),spy=getRow(map,'SPY'),rsp=getRow(map,'RSP'),sort=EL('sort').value;
const items=sectors.map(t=>getRow(map,t)); const metric=r=>sort==='breadth'?ratio(r):sort==='relative'?currentSpread(r,spy):r.change;
items.sort((a,b)=>sort==='name'?names[a.ticker].localeCompare(names[b.ticker]):(metric(b)??-Infinity)-(metric(a)??-Infinity)||names[a.ticker].localeCompare(names[b.ticker]));
const records=data[period]||[];const date=records.find(r=>r.date)?.date||'';const sources=[...new Set(records.map(r=>r.source).filter(Boolean))];const source=sources.length===1?sources[0]:sources.length?'Multiple supplied sources':'No data imported';
const all=[spy,rsp,...items], max=Math.max(1,...all.filter(r=>isnum(r.change)).map(r=>Math.abs(r.change))), relmax=Math.max(1,...all.map(r=>Math.abs(currentSpread(r,spy)||0)));return {map,spy,rsp,items,all,date,source,max,relmax,has:records.some(r=>isnum(r.change)||isnum(r.higher))};}
function render(){
  const d=details();
  for(const button of document.querySelectorAll('[data-period]')){const active=button.dataset.period===period;button.classList.toggle('active',active);button.setAttribute('aria-pressed',active?'true':'false');}
  refreshFeedLabel();EL('asof').textContent=displayDate(d.date);EL('sourceLabel').textContent=d.source;EL('sourceLabel').title=d.source;
  EL('periodTitle').textContent=periods[period].title.toUpperCase()+' PARTICIPATION';
  EL('description').textContent=periods[period].sub+' · ETF price change and stock participation';
  signed(EL('spy'),d.spy.change);
  const br=ratio(d.spy); EL('breadth').textContent=percent(br,false);EL('breadth').className=!isnum(br)?'':br>50?'up':br<50?'down':'';
  EL('breadthDetail').textContent=isnum(br)?number(d.spy.higher)+' / '+number(d.spy.observed)+' observed stocks':'Higher / observed stocks';
  const priced=d.items.filter(r=>isnum(r.change)),pos=priced.filter(r=>r.change>0);
  EL('positive').textContent=priced.length?pos.length+' / '+priced.length:'—';EL('positive').className=priced.length&&pos.length>priced.length/2?'up':priced.length&&pos.length<priced.length/2?'down':'';
  EL('positiveDetail').textContent=priced.length<11?'Of '+priced.length+' sectors with price data':'Across all 11 sectors';
  signed(EL('spread'),currentSpread(d.rsp,d.spy),' pp');
  EL('spreadDetail').textContent=isnum(d.rsp.change)?'RSP '+percent(d.rsp.change)+' vs. SPY':'Equal-weight minus cap-weight';
  const frag=document.createDocumentFragment();
  for(const r of d.all){
    const tr=c('tr',r.ticker==='SPY'||r.ticker==='RSP'?'benchmark':'');const td=c('td','',names[r.ticker]);td.append(c('span','ticker',r.ticker));tr.append(td);
    const br=ratio(r),rel=currentSpread(r,d.spy);
    for(const [v,scale,txt] of [[r.change,d.max,percent(r.change)],[isnum(br)?br-50:null,50,percent(br,false)]]){
      const x=c('td','heat'+(!isnum(v)?' missing':''),txt);x.style.background=heat(v,scale);tr.append(x);}
    const count=c('td',!isnum(r.higher)?'missing':'',isnum(r.higher)&&isnum(r.observed)?number(r.higher)+' / '+number(r.observed):'—');if(isnum(r.total)&&isnum(r.observed)&&r.observed<r.total)count.title=(r.total-r.observed)+' constituents missing comparable closes';tr.append(count);
    const reltd=c('td','heat'+(!isnum(rel)?' missing':''),percent(rel,true,' pp'));reltd.style.background=heat(rel,d.relmax);tr.append(reltd);frag.append(tr);
  }
  EL('rows').replaceChildren(frag);EL('empty').hidden=d.has;EL('png').disabled=!d.has;EL('csv').disabled=!d.has;
  EL('coverage').textContent=isnum(d.spy.observed)&&isnum(d.spy.total)?'Coverage: '+number(d.spy.observed)+' / '+number(d.spy.total)+' constituent securities':'Coverage: not available';
}
const fields=['period','ticker','change','higher','observed','total','date','source'];
const quote=v=>v==null?'':/[",\r\n]/.test(String(v))?'"'+String(v).replaceAll('"','""')+'"':String(v);
function csvText(rows){return fields.join(',')+'\n'+rows.map(r=>fields.map(k=>quote(r[k])).join(',')).join('\n')+'\n';}
function download(content,name,type){const url=URL.createObjectURL(content instanceof Blob?content:new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function template(){download(csvText(Object.keys(periods).flatMap(p=>tickers.map(t=>({period:p,ticker:t,date:'',source:''})))),'breadth-template.csv','text/csv');}
function parseCSV(s){s=s.replace(/^\uFEFF/,'');let out=[],row=[],v='',quoted=false;for(let i=0;i<s.length;i++){let a=s[i];if(quoted){if(a==='"'&&s[i+1]==='"'){v+='"';i++;}else if(a==='"')quoted=false;else v+=a;}else if(a==='"'&&v===''){quoted=true;}else if(a===','){row.push(v);v='';}else if(a==='\n'||a==='\r'){if(a==='\r'&&s[i+1]==='\n')i++;row.push(v);if(row.some(x=>x.trim()!==''))out.push(row);row=[];v='';}else v+=a;}if(quoted)throw Error('Unclosed quote in CSV.');row.push(v);if(row.some(x=>x.trim()!==''))out.push(row);return out;}
function parseNumber(s,field,index){if(s==null||s.trim()==='')return null;const n=Number(s.trim().replace(/%$/,''));if(!isnum(n))throw Error('Row '+index+': invalid '+field+'.');return n;}
function validateCSV(s){const matrix=parseCSV(s);if(!matrix.length)throw Error('File is empty.');const hdr=matrix.shift().map(x=>x.trim().toLowerCase());if(fields.some(x=>!hdr.includes(x)))throw Error('Missing required columns: '+fields.filter(x=>!hdr.includes(x)).join(', '));const out={},seen=new Set();matrix.forEach((row,i)=>{
 const v=k=>(row[hdr.indexOf(k)]||'').trim(),p=v('period').toLowerCase(),t=v('ticker').toUpperCase(),date=v('date'),source=v('source');
 if(!periods[p]||!names[t])throw Error('Row '+(i+2)+': invalid period or ticker.');
 const change=parseNumber(v('change'),'change',i+2),higher=parseNumber(v('higher'),'higher',i+2),obs=parseNumber(v('observed'),'observed',i+2),total=parseNumber(v('total'),'total',i+2);
 if([change,higher,obs,total].every(x=>x==null)&&!date&&!source)return;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||isNaN(Date.parse(date)))throw Error('Row '+(i+2)+': specify a YYYY-MM-DD snapshot date.');
 if(!source)throw Error('Row '+(i+2)+': identify the data source.');
 if(change!=null&&change<-100)throw Error('Row '+(i+2)+': price change cannot be below -100%.');
 if([higher,obs,total].some(x=>x!=null&&(!Number.isInteger(x)||x<0)))throw Error('Row '+(i+2)+': counts must be nonnegative integers.');
 if(higher!=null&&(obs==null||higher>obs)||obs!=null&&(total==null||obs>total))throw Error('Row '+(i+2)+': require higher ≤ observed ≤ total.');
 const key=p+'/'+t;if(seen.has(key))throw Error('Duplicate '+key+'.');seen.add(key);
 if(out[p]?.length&&out[p][0].date!==date)throw Error('All rows in a period must have the same snapshot date.');
 (out[p]??=[]).push({period:p,ticker:t,change,higher,observed:obs,total,date,source});
 });if(!Object.keys(out).length)throw Error('No filled snapshot rows found.');return out;}
function storeData(){try{localStorage.setItem('mbm-public-v1',JSON.stringify(data));return true}catch(e){return false}}
function exportPNG(){const d=details();if(!d.has)return;const canvas=document.createElement('canvas');const W=1600, top=265, rh=53, headerH=51, footerH=109, H=top+headerH+d.all.length*rh+footerH;canvas.width=W;canvas.height=H;const g=canvas.getContext('2d');
const ink='#151515',paper='#fff7e7',white='#fffdf7',yellow='#ffd436',mint='#b1ebc5',lavender='#beb5f9';
const rect=(x,y,w,h,color)=>{g.fillStyle=color;g.fillRect(x,y,w,h)};
const stroke=(x,y,w,h,width=2)=>{g.strokeStyle=ink;g.lineWidth=width;g.strokeRect(x,y,w,h)};
const rule=(x1,y1,x2,y2,width=2)=>{g.strokeStyle=ink;g.lineWidth=width;g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.stroke()};
const label=(s,x,y,size=23,color=ink,align='left',bold=false)=>{g.font=(bold?'800 ':'500 ')+size+'px Arial, Helvetica, sans-serif';g.fillStyle=color;g.textAlign=align;g.textBaseline='middle';g.fillText(s,x,y);};
const fit=(s,x,y,max,size=19,color='#504b41',bold=false)=>{g.font=(bold?'800 ':'500 ')+size+'px Arial, Helvetica, sans-serif';while(g.measureText(s).width>max&&s.length>1)s=s.slice(0,-1);label(s,x,y,size,color,'left',bold);};
rect(0,0,W,H,paper);rect(0,0,W,9,ink);rect(36,31,8,97,ink);label('MARKET BREADTH MONITOR',58,49,20,ink,'left',true);label('S&P 500 SECTOR BREADTH',58,91,44,ink,'left',true);fit(periods[period].sub,58,127,1050,20,'#504b41');
rect(1246,38,312,66,ink);rect(1239,31,312,66,yellow);stroke(1239,31,312,66,3);label(periods[period].title.toUpperCase(),1395,54,17,ink,'center',true);label(displayDate(d.date).toUpperCase(),1395,80,22,ink,'center',true);
const priced=d.items.filter(r=>isnum(r.change)),pos=priced.filter(r=>r.change>0);
const cards=[['SPY PRICE CHANGE',percent(d.spy.change),yellow],['STOCKS ADVANCING',percent(ratio(d.spy),false),mint],['SECTORS POSITIVE',priced.length?pos.length+' / '+priced.length:'—',lavender],['RSP VS SPY',percent(currentSpread(d.rsp,d.spy),true,' pp'),white]];
const cx=36,cw=371,gap=15,cy=153,ch=86;cards.forEach(([name,value,color],i)=>{const x=cx+i*(cw+gap);rect(x+6,cy+6,cw,ch,ink);rect(x,cy,cw,ch,color);stroke(x,cy,cw,ch,3);label(name,x+15,cy+23,18,ink,'left',true);label(value,x+15,cy+60,33,ink,'left',true)});
const edges=[36,551,785,1025,1290,1564], col=[['SECTOR / ETF',54,'left'],['ETF CHANGE',770,'right'],['STOCKS HIGHER',1010,'right'],['HIGHER / OBSERVED',1275,'right'],['VS. SPY (PP)',1549,'right']];
rect(36,top,1528,headerH,lavender);stroke(36,top,1528,headerH,3);col.forEach(([s,x,a])=>label(s,x,top+headerH/2,20,ink,a,true));for(let i=1;i<edges.length-1;i++)rule(edges[i],top,edges[i],top+headerH,1);
d.all.forEach((r,i)=>{const y=top+headerH+i*rh;const br=ratio(r),rel=currentSpread(r,d.spy);rect(36,y,1528,rh,i<2?'#efe5c8':i%2?'#f0eee8':white);rect(edges[1]+1,y+1,edges[2]-edges[1]-2,rh-2,heat(r.change,d.max));rect(edges[2]+1,y+1,edges[3]-edges[2]-2,rh-2,heat(isnum(br)?br-50:null,50));rect(edges[4]+1,y+1,edges[5]-edges[4]-2,rh-2,heat(rel,d.relmax));if(i<2)rect(36,y,5,rh,ink);stroke(36,y,1528,rh,1.6);for(let j=1;j<edges.length-1;j++)rule(edges[j],y,edges[j],y+rh,1.2);label(names[r.ticker],54,y+rh/2,24,ink,'left',i<2);label(r.ticker,536,y+rh/2,20,'#504b41','right',true);label(percent(r.change),770,y+rh/2,24,ink,'right',true);label(percent(br,false),1010,y+rh/2,24,ink,'right',true);label(isnum(r.higher)?number(r.higher)+' / '+number(r.observed):'—',1275,y+rh/2,23,ink,'right',true);label(percent(rel,true,' pp'),1549,y+rh/2,23,ink,'right',true);});
const y=top+headerH+d.all.length*rh;rule(36,y,1564,y,3);fit('Source: '+d.source,36,y+24,1528,20,ink,true);fit('Price change, not total return. Breadth is based on observed constituent securities.',36,y+50,1528,18,'#504b41');let coverage=isnum(d.spy.observed)&&isnum(d.spy.total)?'Coverage: '+number(d.spy.observed)+' / '+number(d.spy.total)+' constituent securities. ':'Coverage unavailable. ';fit(coverage+'Missing data shown as —. Relative return is in percentage points.',36,y+76,1528,18,'#504b41');canvas.toBlob(blob=>{if(blob)download(blob,'sp500-breadth-'+period+'-'+(d.date||'snapshot')+'.png','image/png');},'image/png');}
for(const b of document.querySelectorAll('[data-period]'))b.addEventListener('click',()=>{period=b.dataset.period;render();});
EL('sort').addEventListener('change',render);EL('csv').addEventListener('click',()=>download(csvText(data[period]||[]),'sp500-breadth-'+period+'-'+(details().date||'snapshot')+'.csv','text/csv'));EL('png').addEventListener('click',exportPNG);
for(const id of ['openImport','emptyImport'])EL(id).addEventListener('click',()=>{EL('error').textContent='';EL('file').value='';EL('dialog').showModal();});
for(const id of ['template','dialogTemplate'])EL(id).addEventListener('click',template);
EL('file').addEventListener('change',async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>2*1024*1024)throw Error('Snapshot CSV must be smaller than 2 MB. Use the updater to summarize raw prices.');const imported=validateCSV(await f.text());data={...data,...imported};localOverride=true;const persisted=storeData();period=Object.keys(imported).includes(period)?period:Object.keys(imported)[0];render();EL('dialog').close();if(!persisted)alert('Snapshot loaded, but browser storage is unavailable.');}catch(ex){EL('error').textContent=ex.message;}});
EL('reset').addEventListener('click',()=>{if(confirm('Restore the latest shared snapshot and remove your local imported data?')){data=sharedData;localOverride=false;try{localStorage.removeItem('mbm-public-v1')}catch(e){}period='daily';render();EL('dialog').close();}});
render();
loadSharedSnapshot();
