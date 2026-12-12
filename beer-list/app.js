export function selectRows(rows,{query='',style='',sort='score',status=''}={}){
 const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const terms=normalize(query).trim().split(/\s+/).filter(Boolean);
 const keys={score:'score',votes:'votes',price:'price',abv:'abv'};
 return rows.filter(r=>(!style||r.group===style)&&(!status||r.status===status)&&terms.every(t=>normalize(r.name+' '+r.group+' '+(r.beer||'')).includes(t))).sort((a,b)=>{
   const k=keys[sort];if(k){const av=a[k],bv=b[k];if(av==null&&bv!=null)return 1;if(bv==null&&av!=null)return -1;if(av!=null&&bv!=null&&av!==bv)return ['score','votes'].includes(sort)?bv-av:av-bv;}
   if(sort==='score'&&a.score!=null&&b.score!=null&&(a.votes||0)!==(b.votes||0))return (b.votes||0)-(a.votes||0);
   return a.name.localeCompare(b.name,'fi');
 });
}
if(typeof document!=='undefined'){
 const $=id=>document.getElementById(id);
 const el=(tag,txt,c)=>{const a=document.createElement(tag);if(txt)a.textContent=txt;if(c)a.className=c;return a;};
 const euro=new Intl.NumberFormat('en-FI',{style:'currency',currency:'EUR'}), integer=new Intl.NumberFormat('en-FI');
 const link=(title,u)=>{const a=el('a',title);a.href=u;return a;};
 const ready=async()=>{
  const res=await fetch('./catalogue.json');if(!res.ok)throw Error('Catalogue request failed');
  const rows=await res.json();
  for(const item of [...new Set(rows.map(r=>r.group))].sort()){const o=el('option',item);o.value=item;$('style').append(o);}
  const render=()=>{
   const output=selectRows(rows,{query:$('search').value,style:$('style').value,sort:$('sort').value,status:$('status').value});
   $('count').textContent=output.length+' of '+rows.length+' store listings';$('empty').hidden=output.length>0;
   const fragment=document.createDocumentFragment();
   for(const r of output){
    const item=el('li',null,'beer'), row=el('div',null,'row');
    row.append(el('div',r.name,'name'));
    const score=r.score??r.other;
    row.append(el('div',score==null?'Unrated':score.toFixed(2)+' / 5','score'));
    const stats=[r.group,r.abv==null?null:r.abv.toFixed(1)+'% ABV',r.price==null?null:euro.format(r.price)].filter(Boolean);
    row.append(el('div',stats.join(' · '),'meta'));
    if(r.status!=='Exact')row.append(el('span',r.status==='Reference'?'Reference only':r.status,'label'));
    item.append(row);
    const d=el('details');d.append(el('summary','Sources and details'));
    const votes=r.votes??r.otherVotes;
    d.append(el('p',[votes==null?null:integer.format(votes)+' ratings',r.priceSource].filter(Boolean).join(' · '),'source'));
    if(r.note)d.append(el('p',r.note,'source'));
    if(r.url)d.append(link('Untappd',r.url));if(r.k)d.append(link('K-Ruoka',r.k));
    item.append(d);fragment.append(item);
   }
   $('list').replaceChildren(fragment);$('list').hidden=!output.length;
  };
  $('search').addEventListener('input',render);for(const id of ['style','sort','status'])$(id).addEventListener('change',render);
  render();
 };
 ready().catch(()=>$('count').textContent='The catalogue didn’t load. Refresh to try again.');
}
