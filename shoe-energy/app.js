
(()=>{'use strict';
if(!window.SHOE_DATA||window.CATALOGUE?.metadata?.schema_version!==2||
   window.SHOE_DATA.current_projection?.records!==window.CATALOGUE.records||!window.ShoeView){
 const warning=document.getElementById('load-error');
 warning.textContent='The ranking and catalogue could not be validated. Please reload this snapshot.';
 warning.hidden=false;
 document.querySelectorAll('button,input,select').forEach(el=>el.disabled=true);
 return;
}
const D=window.SHOE_DATA,S=D.shoes,stats=D.stats;let state={terrain:'road',lab:'rtings',zone:'forefoot',sort:'ratio',q:'',category:'all',brand:'all',plate:'all',structure:'all',evidence:'all',pairing:'all',eligibility:'all',wmin:null,wmax:null,stackzone:'heel',smin:null,smax:null,erMin:null,erMax:null,page:'ranking'},selected=[];const $=id=>document.getElementById(id),f=(n,d=1)=>n==null?'—':Number(n).toFixed(d),fmt=(n,u,d=1)=>n==null?'Not reported':f(n,d)+' '+u,escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),safeurl=url=>/^https:\/\/(www\.)?(rtings\.com|runrepeat\.com)\//i.test(url||'')?url:null;const EMPTY_MEASUREMENT=Object.freeze({});
// The published dataset uses null for a laboratory that has not measured a shoe.
// Display and filter at the same precision. Keep raw lab values for paired ratios.
const {visibleER,evidenceLabel,primary,persist,bindCopy}=window.ShoeView;
const observations=new Map();
const measurements=(shoe,source)=>observations.get(shoe)?.[source]??EMPTY_MEASUREMENT;
const plateIndex=new Map();
function classifyPlate(shoe){
 const raw=String(shoe.plate_as_recorded??'').trim().toLowerCase();
 const conflict=Object.values(shoe.labs??{}).some(m=>{
   const note=D.catalogue_dispositions?.[m?.source_url];
   return note?.zone==='plate'&&['source_summary_disagreement','pending_source_conflict'].includes(note.status);
 });
 if(conflict)return {material:'conflict',shape:'conflict'};
 if(['none','no plate'].includes(raw))return {material:'none',shape:'none'};
 // Unrecognized, missing or generic evidence is never proof of absence.
 const material=/^(?:carbon|carbon fiber(?: rods|-reinforced nylon)?)$/.test(raw)?'carbon':
   ['plastic shank','fiberglass rods','plated-other','plastic','3/4-length plastic plate','nylon'].includes(raw)?'other':'unknown';
 const shape=raw.endsWith(' rods')?'rods':raw.endsWith(' shank')?'shank':
   raw.endsWith(' plate')||raw==='plated-other'?'plate':'unknown';
 return {material,shape};
}
for(const x of S){
 const labs={};
 for(const lab of ['rtings','runrepeat']){
   const l=x.labs?.[lab];
   if(!l)continue;
   const d=D.catalogue_dispositions?.[l.source_url];
   if(d?.status==='pending_source_conflict'){
     labs[lab]={...l};
     for(const zone of ['forefoot','heel']){
       if(d.zone!==zone&&d.zone!=='both')continue;
       labs[lab][zone]=labs[lab][zone+'_ratio']=null;
     }
   }else labs[lab]=l;
 }
 observations.set(x,labs);
 plateIndex.set(x,classifyPlate(x));
}
const grade=(shoe,lab)=>D.current_projection.models[shoe.slug]?.[lab];
const defaults={...state};
const selectKeys={pairing:'pairing-select',evidence:'evidence',brand:'brand-select',plate:'plate-select',structure:'structure-select',eligibility:'eligibility-select',sort:'sort-select',stackzone:'stack-zone'};
const numberKeys={wmin:'weight-min',wmax:'weight-max',smin:'stack-min',smax:'stack-max',erMin:'er-min',erMax:'er-max'};
function restoreFilters(){
 if(!window.location)return;
 const query=new URLSearchParams(window.location.search);
 for(const key of ['terrain','lab','zone','category','page']){
   const v=query.get(key);
   if([...document.querySelectorAll('[data-'+key+']')].some(b=>b.dataset[key]===v))state[key]=v;
 }
 if(state.terrain==='trail')state.lab='runrepeat';
 if(state.terrain!=='road')state.category='all';
 for(const [key,id] of Object.entries(selectKeys)){
   const v=query.get(key);
   if(!$(id).disabled&&[...$(id).options].some(o=>o.value===v))state[key]=v;
   $(id).value=state[key];
 }
 for(const [key,id] of Object.entries(numberKeys)){
   const v=query.get(key);
   $(id).value=v??'';
   const n=$(id).valueAsNumber;
   if(Number.isFinite(n)&&(n>=0||key.startsWith('er')))state[key]=n;
   else $(id).value='';
 }
 $('search').value=query.get('q')??'';
 state.q=$('search').value;
 selected=[...new Set(query.getAll('compare').filter(slug=>S.some(x=>x.slug===slug)))].slice(0,3);
 if(['plate','structure','evidence','pairing','brand','stackzone',...Object.keys(numberKeys)].some(k=>state[k]!==defaults[k]))$('more-filters').open=true;
}
function saveFilters(){
 if(!window.location)return;
 const params=new URLSearchParams();
 for(const [key,v] of Object.entries(state)){
   if(v!=null&&v!==defaults[key])params.set(key,String(v));
 }
 for(const slug of selected)params.append('compare',slug);
 persist(params);
}
let opener=null;
const batch=60;
let shown=batch;
let lastFilter;

const validRatio=(shoe,source,zone)=>{
 const l=measurements(shoe,source),er=l?.[zone],weight=l?.weight;
 if(!Number.isFinite(er)||!Number.isFinite(weight)||weight<=0)return null;
 const ratio=er/weight,stored=l?.[zone+'_ratio'];
 // Both observations must be paired within their original laboratory.
 if(stored==null||!Number.isFinite(stored)||Math.abs(stored-ratio)>0.0001)return null;
 return ratio;
};
const combinedRatio=(shoe,zone)=>{
 const rt=validRatio(shoe,'rtings',zone),rr=validRatio(shoe,'runrepeat',zone);
 return rt!=null&&rr!=null?(rt+rr)/2:null;
};
const labName=()=>state.lab==='combined'?'Combined':state.lab==='rtings'?'RTINGS':'RunRepeat';
const data=shoe=>state.lab==='combined'?{
 forefoot_ratio:combinedRatio(shoe,'forefoot'),heel_ratio:combinedRatio(shoe,'heel'),
 forefoot:null,heel:null,weight:null,evidence:'cross_lab_ratio_only'
}:measurements(shoe,state.lab);
const val=shoe=>{
 const l=data(shoe);
  return state.sort==='ratio'?l[state.zone+'_ratio']:
        state.sort==='er'?l[state.zone]:
        state.sort==='weight'?l.weight:
         state.sort==='stack-high'||state.sort==='stack-low'?(shoe.stack?.[state.stackzone]??null):
         state.sort==='lug'?(shoe.trail_metrics?.lug_depth_mm??null):
         state.sort==='traction'?(shoe.trail_metrics?.forefoot_traction??null):
         state.sort==='shock'?(shoe.trail_metrics?.shock_absorption_heel_sa??null):null;
};
const catalogue=window.CATALOGUE.metadata,fullRanks=catalogue.ranking_source_counts;
const formatCount=n=>Number.isFinite(n)?n.toLocaleString('en-GB'):'—';
const showBadge=(id,count,label)=>{if($(id))$(id).textContent=formatCount(count);if(label&&$(id+'-label'))$(id+'-label').textContent=label;};
showBadge('n-shoes',S.length);
showBadge('n-rt',fullRanks.rtings.forefoot,'RTINGS forefoot ER');
showBadge('n-rr',fullRanks.runrepeat.forefoot,'RunRepeat forefoot ER');
showBadge('n-both',catalogue.review_rows,'source reviews');
$('scope-counts').textContent=formatCount(catalogue.models_with_er)+' models have ER in at least one lab; '+formatCount(catalogue.models_without_er)+' have none. Reviews are counted separately for each lab.';
const snapshotDate=new Date(D.built_utc);
if($('snapshot-badge')&&Number.isFinite(snapshotDate.valueOf())){
 const dateLabel=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(snapshotDate).toUpperCase();
 $('snapshot-badge').textContent='SNAPSHOT · '+dateLabel;
}
$('coverage-description').textContent=`${stats.shoes} shoe identities: ${stats.terrain_counts?.road??0} road and ${stats.terrain_counts?.trail??0} trail. The trail backfill verifies ${stats.trail?.original_reviews_verified??0} original reviews, with ${stats.trail?.energy_return_pairs??0} same-source ER/weight pairs, ${stats.trail?.complete_stack_pairs??0} complete stack pairs, ${stats.trail?.lug_depth??0} lug-depth observations and ${stats.trail?.forefoot_traction??0} forefoot-traction observations. Exact trail matches in the pinned shoe-lab mirror: ${stats.trail?.exact_mirror_details_matches??0}. Road purpose labels remain ${stats.category_counts?.supershoe??0} supershoes, ${stats.category_counts?.supertrainer??0} supertrainers and ${stats.category_counts?.eva_other_daily_trainers??0} Other daily trainers.`;
const trails=S.filter(x=>x.terrain==='trail');
const missingTrail=key=>trails.filter(x=>!Number.isFinite(x.trail_metrics?.[key])).length;
$('coverage-gaps').textContent=trails.length+' trail models: '+missingTrail('lug_depth_mm')+' without lug depth, '+missingTrail('heel_traction')+' without heel traction, '+trails.filter(x=>x.eligibility==='screened_non_eva').length+' eligible. Catalogue review counts include separate observations of the same shoe. Model rankings require the selected metric, source and zone.';
$('snapshot-details').textContent=`Built from ${D.snapshot}. Generated ${new Date(D.built_utc).toLocaleString()}. The original immutable parent is not altered.`;
[...new Set(S.map(x=>x.brand))].sort((a,b)=>a.localeCompare(b)).forEach(b=>{let o=document.createElement('option');o.value=b;o.textContent=b;$('brand-select').appendChild(o)});
function available(x){return state.sort==='name'||val(x)!=null}
function inRange(v,lo,hi){return lo==null&&hi==null||v!=null&&(lo==null||v>=lo)&&(hi==null||v<=hi)}
function readERFilter(){
 const min=$('er-min'),max=$('er-max');
 state.erMin=min.value===''?null:min.valueAsNumber;
 state.erMax=max.value===''?null:max.valueAsNumber;
 return min.validity?.valid===false||max.validity?.valid===false?'Enter an energy return from 0 to 100%.':
   state.erMin!=null&&state.erMax!=null&&state.erMin>state.erMax?'Minimum energy return cannot exceed maximum.':'';
}
const hasERFilter=()=>state.erMin!=null||state.erMax!=null;
function matchesER(shoe){
 if(!hasERFilter())return true;
 const sources=state.lab==='combined'?['rtings','runrepeat']:[state.lab];
 return sources.every(lab=>{
   const measurement=measurements(shoe,lab), value=measurement[state.zone];
   return Number.isFinite(value)&&inRange(visibleER(value),state.erMin,state.erMax);
 });
}
// ER/g requires a valid ratio in the selected lab and zone. Pairing is stricter
// than matching product names or editions, and independent of the primary ER flag.
const labsForView=()=>state.lab==='combined'?['rtings','runrepeat']:[state.lab];
const labTitle=k=>k==='rtings'?'RTINGS':'RunRepeat';
const pairingText={same_specimen:'Same specimen',same_review_only:'Same review only',unknown:'Pairing unknown',unavailable:'ER/g unavailable'};
function extension(x,k){
 return D.lab_extensions?.schema_version===1?D.lab_extensions.models?.[x.slug]?.[k]:null;
}
function pairingOf(x,k,z){
 if(validRatio(x,k,z)==null)return 'unavailable';
 const pair=extension(x,k)?.pairing?.[z];
 return ['same_specimen','same_review_only'].includes(pair)?pair:'unknown';
}
function pairingForView(x){
 const list=labsForView().map(k=>pairingOf(x,k,state.zone));
 // Combined is limited by the weaker of its two independent within-lab matches.
 return ['unavailable','unknown','same_review_only','same_specimen'].find(p=>list.includes(p));
}
function shoeBadges(x){
 const p=plateIndex.get(x);
 const plate=({unknown:'Plate unreported',none:'No plate',conflict:'Plate conflict'})[p.material]||
   (x.plate_as_recorded==='plated-other'?'Other plate':p.shape==='unknown'?'Plate: '+x.plate_as_recorded:x.plate_as_recorded);
 const foamTypes=[...new Set((x.foams||[]).filter(o=>['lab_identified','source_reported'].includes(o.chemistry_status))
   .map(o=>o.chemistry_family?.trim()).filter(Boolean))];
 const foam=foamTypes.map(t=>t==='TPE'?'TPE (broad family)':t).join(' / ')||'type unknown';
 const extensions=labsForView().map(k=>extension(x,k));
 const hasMeasure=(key,fields,accept=()=>true)=>extensions.some(lab=>
   lab?.[key]?.some(o=>accept(o)&&fields.some(k=>Number.isFinite(o[k]))));
 const rocker=hasMeasure('rocker',['angle_deg','apex_pct','length_mm','height_mm','radius_mm','area_cm2'],
   o=>['heel','forefoot'].includes(o.zone));
 const cold=x.terrain==='trail'&&extensions.some(lab=>lab?.cold_compression?.some(o=>
   ['heel','forefoot'].includes(o.zone)&&[o.room_er_pct,o.cold_er_pct,o.cold_temp_c,o.delta_pp].every(Number.isFinite)));
 const bending=hasMeasure('bending',['stiffness_n_mm','stiffness_nm_deg','force_n','bending_er_pct']);
 return '<div class="shoe-bottom">'+
   '<span class="pill'+(p.material==='conflict'?' warn':'')+'">'+escape(plate)+'</span>'+
   '<span class="pill">Foam: '+escape(foam)+'</span>'+
   (rocker?'<span class="pill test-badge">Rocker measured</span>':'')+
   (bending?'<span class="pill test-badge">Bending measured</span>':'')+
   (cold?'<span class="pill test-badge">Cold ER measured</span>':'')+'</div>';
}
function labContext(x){
 const parts=[];
 if(state.lab==='combined')parts.push('NOT_HARMONIZED');
 else if(x.comparability==='NOT_HARMONIZED')parts.push('2 labs');
 for(const k of labsForView()){
   const info=grade(x,k);
   if(info&&info.evidence_grade!=='no_er'){
     const label=primary(info,state.zone)?'Primary ER':info.evidence_grade==='review_pair'?'Non-primary zone':evidenceLabel(info);
     parts.push(labTitle(k)+' · '+label);
   }else if(!info&&k==='runrepeat'&&measurements(x,k).evidence==='third_party_mirror')parts.push('RunRepeat Mirror');
   else if(!info&&k==='rtings'&&x.table)parts.push('RTINGS table · provisional');
 }
 if(x.terrain==='trail'&&x.trail_metrics?.lug_depth_mm!=null)parts.push(f(x.trail_metrics.lug_depth_mm)+' mm lugs');
 if(x.issues.length)parts.push(x.issues.length+' flags');
 return parts.length?'<div class="subtitle lab-context">'+escape(parts.join(' · '))+'</div>':'';
}
function labFields(x){
 const labs=['rtings','runrepeat'],zones=['forefoot','heel'],num=Number.isFinite;
 const rows=(key,format)=>labs.map(k=>{
   const lab=extension(x,k);
   return (lab?.[key]||[]).map(o=>{
     const label=format(o);
     if(!label)return '';
     const context=[o.protocol,o.test_version,o.revision_anchor].filter(Boolean).join(' · ');
     const link=sourceHref(o.protocol_url||o.source_url||lab.source_url,labTitle(k)+' source')+
       (o.protocol_default?sourceHref(o.protocol_default.protocol_url,'Method default only'):'');
     return '<p><b>'+labTitle(k)+'</b> · '+escape(label)+(context?'<br><small>'+escape(context)+'</small>':'')+link+'</p>';
   }).join('');
 }).join('');
 const pairing=labs.map(k=>'<p><b>'+labTitle(k)+'</b> · '+zones.map(z=>z+': '+pairingText[pairingOf(x,k,z)]).join(' · ')+'</p>').join('');
 const cold=rows('cold_compression',o=>{
   if(!zones.includes(o.zone)||![o.room_er_pct,o.cold_er_pct,o.cold_temp_c,o.delta_pp].every(num))return '';
   return o.zone+' · room '+(num(o.room_temp_c)?o.room_temp_c+' °C':'(temperature unreported)')+': '+o.room_er_pct+'% → '+o.cold_temp_c+' °C: '+o.cold_er_pct+'% · '+(o.delta_pp>0?'+':'')+o.delta_pp+' pp';
 });
 const fields=(o,keys)=>Object.entries(keys).filter(([k])=>num(o[k])).map(([k,[label,unit]])=>label+' '+o[k]+unit).join(' · ');
 const rocker=rows('rocker',o=>{
   const value=fields(o,{angle_deg:['angle','°'],apex_pct:['apex','%'],length_mm:['length',' mm'],height_mm:['height',' mm'],radius_mm:['radius',' mm'],area_cm2:['area',' cm²']});
   return value&&zones.includes(o.zone)?o.zone+' · '+value:'';
 });
 const bending=rows('bending',o=>fields(o,{stiffness_n_mm:['stiffness',' N/mm'],stiffness_nm_deg:['stiffness',' N·m/°'],force_n:['force',' N'],angle_deg:['bend','°'],bending_er_pct:['bending ER','%']}));
 const surface=o=>{
   const d=o.protocol_default;
   const later=o.context_methodology?'Later review v'+o.context_methodology+' reports '+o.condition+' '+o.surface+' for this score; original conditions not confirmed':'';
   const method=d?'Method v'+d.test_version+' default: '+d.protocol+' · '+d.condition+' '+d.surface+'; actual conditions unconfirmed':'';
   return [later,method].filter(Boolean).join(' · ')||((o.surface||'surface unreported')+' · '+(o.condition||'wet/dry unreported'));
 };
 const traction=x.terrain==='trail'?rows('traction',o=>num(o.value)&&zones.includes(o.zone)?
   o.zone+' · '+o.value+({coefficient:' (coefficient)',N:' N'}[o.unit]||' (reported score)')+' · '+surface(o):''):'';
 const coldFirming=x.terrain==='trail'&&x.runrepeat_url?
   '<section class="lab-part"><h4>Cold foam firmness</h4><p class="smallmuted">A freezer durometer test measures how much the foam firms up, not how much energy it returns. See the review for any cold readings.</p>'+
   sourceHref(x.runrepeat_url,'RunRepeat review')+
   sourceHref('https://runrepeat.com/testing-methodology','RunRepeat freezer test method')+'</section>':'';
 const part=(title,body,note='')=>'<section class="lab-part"><h4>'+title+'</h4>'+(body||'<p class="smallmuted">Not reported</p>')+(note?'<p class="smallmuted">'+note+'</p>':'')+'</section>';
 return '<div class="detail-section lab-fields"><h3>ER/g pairing</h3>'+pairing+
  '<p class="smallmuted">Same review only does not establish that the same physical shoe was weighed and tested.</p>'+
  part('Cold compression ER',cold,cold?'Change = cold minus room, in percentage points.':'')+
  coldFirming+part('Rocker geometry',rocker)+part('Bending test',bending,bending?'Bending ER is not compression ER and does not enter the ranking.':'')+
  (x.terrain==='trail'?part('Traction by test surface',traction,'Concrete grip does not establish grip on wet roots or rocks. Unspecified conditions are not assumed wet or dry.'):'')+'</div>';
}


function filtered(){
 return S.filter(x=>{
   if(state.terrain!=='all'&&(x.terrain||'road')!==state.terrain)return false;
   if(state.eligibility!=='all'&&x.eligibility!==state.eligibility)return false;
   if(state.category!=='all'&&x.category!==state.category)return false;
   if(state.brand!=='all'&&x.brand!==state.brand)return false;
   if(state.evidence==='primary'){
     const labs=state.lab==='combined'?['rtings','runrepeat']:[state.lab];
     if(!labs.every(k=>primary(grade(x,k),state.zone)&&Number.isFinite(measurements(x,k)[state.zone])))return false;
   }
   if(state.pairing!=='all'&&pairingForView(x)!==state.pairing)return false;
   const plate=plateIndex.get(x);
   if(state.plate!=='all'&&plate.material!==state.plate)return false;
   if(state.structure!=='all'&&plate.shape!==state.structure)return false;
   if(state.q&&!(x.name+' '+x.brand).toLowerCase().includes(state.q.toLowerCase()))return false;
   // Combined requires both labs for the SELECTED zone, even when sorting by name or stack.
   if(state.lab==='combined'&&combinedRatio(x,state.zone)==null)return false;
   if(state.lab==='combined'){
      if(!inRange(measurements(x,'rtings').weight,state.wmin,state.wmax)||!inRange(measurements(x,'runrepeat').weight,state.wmin,state.wmax))return false;
   }else if(!inRange(data(x).weight,state.wmin,state.wmax))return false;
   return matchesER(x)&&inRange(x.stack?.[state.stackzone],state.smin,state.smax);
 }).sort((a,b)=>{
    if(state.sort==='name')return a.name.localeCompare(b.name);
    const va=val(a),vb=val(b);
    if(va==null)return vb==null?a.name.localeCompare(b.name):1;if(vb==null)return -1;
    return state.sort==='weight'||state.sort==='stack-low'?va-vb:vb-va||a.name.localeCompare(b.name);
 });
}
function metricHtml(x){
 const l=data(x);
 if(state.sort==='ratio'||state.sort==='name'){
   const z=l[state.zone+'_ratio'];
   return `<div class="big">${f(z,3)}</div><div class="tinyunit">${state.lab==='combined'?'avg · % points / g':'% points / g'}</div>`;
 }
 if(state.sort==='er')return `<div class="big">${f(l[state.zone],1)}${l[state.zone]==null?'':'%'}</div><div class="tinyunit">${state.zone} ER</div>`;
 if(state.sort==='weight')return `<div class="big">${f(l.weight,1)}</div><div class="tinyunit">grams</div>`;
 if(state.sort==='stack-high'||state.sort==='stack-low')return `<div class="big">${f(x.stack?.[state.stackzone],1)}</div><div class="tinyunit">${state.stackzone} mm · sourced</div>`;
  if(state.sort==='lug')return `<div class="big">${f(x.trail_metrics?.lug_depth_mm,1)}</div><div class="tinyunit">lug depth · mm</div>`;
  if(state.sort==='traction')return `<div class="big">${escape(x.trail_metrics?.forefoot_traction??'—')}</div><div class="tinyunit">forefoot traction · lab test</div>`;
  if(state.sort==='shock')return `<div class="big">${f(x.trail_metrics?.shock_absorption_heel_sa,1)}</div><div class="tinyunit">heel shock · SA</div>`;
 return `<div class="big">${f(l[state.zone+'_ratio'],3)}</div><div class="tinyunit">% points / g</div>`;
}
function updateFilterSummary(){
 const lab=labName();
 const zone=state.zone==='forefoot'?'Forefoot':'Heel';
 const eligibility={screened_non_eva:'Eligible',all:'All shoes',pending_foam:'Pending foam',excluded_eva:'EVA only',below_30:'Below 30 mm',pending_stack:'Stack missing'}[state.eligibility]||state.eligibility;
 const purpose={all:'All purposes',supershoe:'Supershoes',supertrainer:'Supertrainers',eva_other_daily_trainers:'Other daily trainers'}[state.category]||state.category;
 const terrain={road:'Road',trail:'Trail',all:'All terrain'}[state.terrain]||state.terrain;
 const active=[terrain,lab,zone,eligibility];
 if(state.terrain==='road')active.push(purpose);
 if(state.evidence==='primary')active.push('Primary review ER only');
 if(state.pairing!=='all')active.push('ER/g: '+pairingText[state.pairing]);
 if(state.brand!=='all')active.push(state.brand);
 if(state.plate!=='all')active.push('Plate: '+$('plate-select').selectedOptions[0].textContent);
 if(state.structure!=='all')active.push('Structure: '+$('structure-select').selectedOptions[0].textContent);
 if(state.wmin!=null||state.wmax!=null)active.push((state.wmin!=null?state.wmin:'Any')+'–'+(state.wmax!=null?state.wmax:'Any')+' g');
 if(state.smin!=null||state.smax!=null)active.push((state.stackzone==='heel'?'Heel':'Forefoot')+' stack '+(state.smin!=null?state.smin:'Any')+'–'+(state.smax!=null?state.smax:'Any')+' mm');
 if(hasERFilter()){
   const range=state.erMin==null?'≤ '+state.erMax+'%':state.erMax==null?'≥ '+state.erMin+'%':state.erMin+'–'+state.erMax+'%';
   active.push('ER '+range+(state.lab==='combined'?' in both labs':''));
 }
 if(state.q.trim())active.push('Search: '+state.q.trim());
 const summary=active.join(' · ');$('active-filter-summary').textContent=summary;$('active-filter-summary').title=summary;
 const n=Number(state.pairing!=='all')+Number(state.evidence!=='all')+Number(state.brand!=='all')+Number(state.plate!=='all')+Number(state.structure!=='all')+Number(state.wmin!=null||state.wmax!=null)+Number(state.smin!=null||state.smax!=null)+Number(hasERFilter());
 const badge=$('advanced-filter-count');badge.textContent=n+' active';badge.hidden=!n;
}
function render(){
 document.querySelectorAll('[data-terrain]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.terrain===state.terrain)));
 document.querySelectorAll('[data-lab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lab===state.lab)));
 document.querySelectorAll('[data-category]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.category===state.category)));
 document.querySelectorAll('[data-zone]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.zone===state.zone)));
 // Combined does not create a cross-lab raw ER% or combined whole-shoe weight.
 for(const b of document.querySelectorAll('[data-lab]'))b.disabled=state.terrain==='trail'&&b.dataset.lab!=='runrepeat';
 for(const o of $('sort-select').options){if(o.value==='er'||o.value==='weight')o.disabled=state.lab==='combined';if(['lug','traction','shock'].includes(o.value))o.disabled=state.terrain==='road'}
 if(state.terrain==='road'&&['lug','traction','shock'].includes(state.sort))state.sort='ratio';
 if(state.lab==='combined'&&(state.sort==='er'||state.sort==='weight'))state.sort='ratio';
 $('sort-select').value=state.sort;
 $('combined-lab-note').hidden=state.lab!=='combined';
 $('weight-source-label').textContent=state.lab==='combined'?'Both laboratories · g':'Selected laboratory · g';
 $('eligibility-select').value=state.eligibility;
 $('purpose-filter').hidden=state.terrain!=='road';
 $('selected-count').textContent=selected.length;
 $('rank-desc').textContent=({road:'Road',trail:'Trail',all:'All terrain'}[state.terrain])+' · '+labName()+' '+state.zone+(state.lab==='combined'?' · NOT_HARMONIZED':'')+(state.sort.startsWith('stack')?' · '+state.stackzone+' stack':'');
 const erError=readERFilter(), erZone=state.zone==='heel'?'Heel':'Forefoot';
 $('er-source-label').textContent=erZone+' · '+(state.lab==='combined'?'both labs must match':labName());
 $('er-error').textContent=erError;$('er-error').hidden=!erError;
 for(const id of ['er-min','er-max'])$(id).setAttribute('aria-invalid',String(!!erError));
 updateFilterSummary();
 const arr=erError?[]:filtered(),count=arr.filter(available).length;
 saveFilters();
 const key=JSON.stringify(state);
 if(lastFilter!==key)shown=batch;
 lastFilter=key;
 const n=Math.min(arr.length,shown);
 $('result-count').textContent=(state.sort==='name'?'Alphabetical':count+' ranked')+' / '+arr.length+' found · '+n+' shown';
 $('load-more').hidden=n>=arr.length;
 $('load-more').textContent='Show '+Math.min(batch,arr.length-n)+' more models ('+(arr.length-n)+' remaining)';
 let max=Math.max(0.00001,...arr.map(x=>val(x)||0).filter(n=>n>0));
 $('shoe-list').innerHTML=arr.length?arr.slice(0,n).map((x,i)=>{
  const l=data(x),v=val(x),has=available(x),isSelected=selected.includes(x.slug),rr=measurements(x,'runrepeat');
  const detail=state.lab==='combined'?
   `${f(validRatio(x,'rtings',state.zone),3)} RTINGS · ${f(validRatio(x,'runrepeat',state.zone),3)} RunRepeat`:
   `${l[state.zone]==null?'ER missing':f(l[state.zone],1)+'% ER'} · ${l.weight==null?'weight missing':f(l.weight,1)+' g'}`;
   return `<article class="shoe"><div class="shoe-top"><div class="rank">${has?String(i+1).padStart(2,'0'):'—'}</div><div style="flex:1;min-width:0"><div class="shoe-name">${escape(x.name)}</div><div class="subtitle">${escape(x.brand)} · ${escape(purposeLabel(x))} · ${detail} · ${x.stack?.heel==null?'stack missing':f(x.stack.heel,1)+' mm heel stack*'}</div></div><div class="shoe-val">${metricHtml(x)}</div></div>${shoeBadges(x)}${labContext(x)}<div class="mini-bar"><span style="width:${has&&v!=null&&state.sort!=='name'?Math.min(100,Math.max(0,Math.round((state.sort==='weight'||state.sort==='stack-low'?max-v+10:v)/max*100))):0}%"></span></div><div class="shoe-actions"><button data-open="${escape(x.slug)}" aria-label="View lab data for ${escape(x.name)}">View lab data</button><button class="primary ${isSelected?'selected':''}" data-add="${escape(x.slug)}" aria-label="${isSelected?'Remove':'Add'} ${escape(x.name)} ${isSelected?'from':'to'} compare">${isSelected?'✓ Selected':'+ Compare'}</button></div></article>`;
 }).join(''):`<div class="empty">${erError||(state.pairing==='same_specimen'?'No shoe here has a documented same-specimen match for the selected zone and filters. A review alone is not proof. For Combined, both labs must qualify.':'No shoes match these filters.')}</div>`;
 renderCompare();
}
function renderCompare(){
 const list=selected.map(slug=>S.find(x=>x.slug===slug)).filter(Boolean);
 $('compare-list').innerHTML=list.length?list.map(x=>{
  const l=data(x),rt=measurements(x,'rtings'),rr=measurements(x,'runrepeat'),avg=combinedRatio(x,state.zone);
  if(state.lab==='combined'){
    const body=avg==null?'<div class="note warning">No combined result: both laboratories need same-zone ER and their own shoe weight.</div>':
      `<div class="comp-ratio">${f(avg,3)}</div><div class="smallmuted">Average ${state.zone} ER/g · % points/g · NOT_HARMONIZED</div>`;
    return `<article class="comparison-card"><h3>${escape(x.name)}</h3>${shoeBadges(x)}<div class="smallmuted">${escape(x.brand)} · Combined</div>${body}<div class="comp-metrics"><div class="comp-cell"><span>RTINGS ${state.zone} ER/g</span><strong>${f(validRatio(x,'rtings',state.zone),3)}</strong></div><div class="comp-cell"><span>RunRepeat ${state.zone} ER/g</span><strong>${f(validRatio(x,'runrepeat',state.zone),3)}</strong></div><div class="comp-cell"><span>RTINGS weight</span><strong>${fmt(rt.weight,'g',1)}</strong></div><div class="comp-cell"><span>RunRepeat weight</span><strong>${fmt(rr.weight,'g',1)}</strong></div><div class="comp-cell"><span>Heel stack*</span><strong>${fmt(x.stack?.heel,'mm',1)}</strong></div><div class="comp-cell"><span>Forefoot stack*</span><strong>${fmt(x.stack?.forefoot,'mm',1)}</strong></div></div><button data-remove="${escape(x.slug)}">Remove from comparison</button></article>`;
  }
  return `<article class="comparison-card"><h3>${escape(x.name)}</h3>${shoeBadges(x)}<div class="smallmuted">${escape(x.brand)} · ${labName()}</div><div class="comp-ratio">${f(l[state.zone+'_ratio'],3)}</div><div class="smallmuted">${state.zone} ER percentage points / g</div><div class="comp-metrics"><div class="comp-cell"><span>Forefoot ER</span><strong>${fmt(l.forefoot,'%',1)}</strong></div><div class="comp-cell"><span>Heel ER</span><strong>${fmt(l.heel,'%',1)}</strong></div><div class="comp-cell"><span>Lab weight</span><strong>${fmt(l.weight,'g',1)}</strong></div><div class="comp-cell"><span>Heel stack*</span><strong>${fmt(x.stack?.heel,'mm',1)}</strong></div><div class="comp-cell"><span>Forefoot stack*</span><strong>${fmt(x.stack?.forefoot,'mm',1)}</strong></div><div class="comp-cell"><span>Other lab ER</span><strong>${fmt(measurements(x,state.lab==='rtings'?'runrepeat':'rtings')[state.zone],'%',1)}</strong></div></div><button data-remove="${escape(x.slug)}">Remove from comparison</button></article>`;
 }).join(''):`<div class="empty">No shoes selected yet. Go to Rankings and tap <b>+ Compare</b> on up to three shoes.</div>`;
}
function add(slug){let i=selected.indexOf(slug);if(i>=0)selected.splice(i,1);else if(selected.length<3)selected.push(slug);else {alert('Compare up to 3 shoes. Remove one first.');return}render()}
function switchpage(p){state.page=p;document.querySelectorAll('.page').forEach(el=>el.classList.toggle('active',el.id===p+'-page'));document.querySelectorAll('[data-page]').forEach(el=>el.classList.toggle('active',el.dataset.page===p));document.querySelectorAll('[data-page]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.page===p)));saveFilters();if(p==='compare')renderCompare();window.scrollTo({top:0,behavior:'instant'})}
function sourceHref(url,label){const safe=safeurl(url);return safe?`<a class="source-link" href="${escape(safe)}" target="_blank" rel="noopener noreferrer"><span>${escape(label)}</span><strong>Open original ↗</strong></a>`:''}
function combinedDetail(x){
 const ff=combinedRatio(x,'forefoot'),h=combinedRatio(x,'heel');
 if(ff==null&&h==null)return '<div class="note">No combined ratio available: both laboratories must report ER and shoe weight for the same zone.</div>';
 return `<div class="combined-summary"><strong>Combined ER/g · NOT_HARMONIZED</strong><div class="big">${f(ff,3)} <span style="font-size:12px">forefoot</span> · ${f(h,3)} <span style="font-size:12px">heel</span></div><dl class="data-list"><div><dt>RTINGS forefoot / heel</dt><dd>${f(validRatio(x,'rtings','forefoot'),3)} / ${f(validRatio(x,'rtings','heel'),3)}</dd></div><div><dt>RunRepeat forefoot / heel</dt><dd>${f(validRatio(x,'runrepeat','forefoot'),3)} / ${f(validRatio(x,'runrepeat','heel'),3)}</dd></div></dl><div class="smallmuted">Each ER% divided by the SAME lab's weight first; then average the two ratios equally. Not calibrated between laboratories.</div></div>`;
}
// A purpose bucket is not a statement about the material.
function purposeLabel(x){
 return x.category==='eva_other_daily_trainers'?'Other daily trainers':x.category_label||x.category||'Unclassified';
}
function foamSource(item){
 const link=item.source_url;
 if(!link)return '';
 try{
   const url=new URL(link);
   if(url.protocol!=='https:'||url.username||url.password||url.port)return '';
   if(item.source!=='manufacturer'&&!safeurl(link))return '';
   const label=item.source==='manufacturer'?'Manufacturer':item.source==='runrepeat'?'RunRepeat':item.source==='rtings'?'RTINGS':'Source';
   return `<a class="source-link" href="${escape(url.href)}" target="_blank" rel="noopener noreferrer"><span>${label} · ${escape(url.hostname)}</span><strong>Foam source ↗</strong></a>`;
 }catch{return ''}
}
function foamRow(item){
 const where=({full_midsole:'Full midsole',top_layer:'Top layer',bottom_layer:'Bottom layer',insert:'Insert',carrier:'Carrier',heel:'Heel',forefoot:'Forefoot',other:'Midsole · layer unspecified'})[item.component]||'Midsole';
 const family=item.chemistry_family;
 const attribution=item.chemistry_status==='lab_identified'?'Lab-identified':item.source==='manufacturer'?'Manufacturer-reported':item.source==='runrepeat'?'Reviewer-reported':'Source-reported';
 const chemistry=family==='TPE'?'Reviewer-reported broad TPE; exact polymer unknown':family?attribution+' chemistry: '+family:'Exact polymer unknown';
 const notes=[...new Set([item.chemistry_detail,item.evidence_note].filter(Boolean))];
 const date=item.source_updated_at?'Source updated '+item.source_updated_at.slice(0,10):item.source_published_at?'Source published '+item.source_published_at.slice(0,10):'';
 return `<div class="foam-row"><p><strong>${escape(item.branded_foam_name||'Brand not reported')}</strong> · ${escape(where)}<br>${escape(chemistry)}</p>${notes.map(t=>'<p class="smallmuted">'+escape(t)+'</p>').join('')}${date?'<p class="smallmuted">'+escape(date)+'</p>':''}${foamSource(item)}</div>`;
}
function archivedStack(shoe){
 return (shoe.paired_stack_observations||[]).filter(pair=>
   pair.source==='runrepeat'&&pair.source_url===shoe.labs?.runrepeat?.source_url&&
   Number.isFinite(pair.heel_stack_mm)&&Number.isFinite(pair.forefoot_stack_mm)
 ).map(pair=>`<div class="archived-stack"><h3>Archived RunRepeat paired stack</h3>
   <p>Heel ${fmt(pair.heel_stack_mm,'mm')} · Forefoot ${fmt(pair.forefoot_stack_mm,'mm')}</p>
   <p class="smallmuted">Same review, methodology ${escape(pair.methodology)}. Separate reference only; not used for rankings or filters.</p>
   ${sourceHref(pair.source_url,'RunRepeat stack source')}</div>`).join('');
}
function showDetails(slug,trigger){const canonical=D.ranking_aliases?.[slug]??slug;let x=S.find(z=>z.slug===canonical);if(!x)return;const ref=measurements(x,'rtings').evidence==='user_supplied_table_unverified_revision'?D.ranking_review_crossrefs?.[canonical]:null;let r=measurements(x,'rtings'),rr=measurements(x,'runrepeat');$('detail-title').textContent=x.name;$('detail-eyebrow').textContent=(purposeLabel(x))+' · '+(x.plate_as_recorded||'plate unreported');let card=(l,label)=>`<div class="data-card"><div class="source">${label}</div><div class="big">${f(l.forefoot_ratio,3)}</div><div class="smallmuted">Forefoot % points/g</div><dl class="data-list"><div><dt>Forefoot</dt><dd>${fmt(l.forefoot,'%',2)}</dd></div><div><dt>Heel</dt><dd>${fmt(l.heel,'%',2)}</dd></div><div><dt>Weight</dt><dd>${fmt(l.weight,'g',1)}</dd></div><div><dt>Heel ER/g</dt><dd>${f(l.heel_ratio,3)}</dd></div></dl></div>`;
let delta=x.cross_lab_deltas?`<div class="note warning"><strong>NOT_HARMONIZED · Lab differences</strong><div>Forefoot: ${x.cross_lab_deltas.forefoot==null?'N/A':f(x.cross_lab_deltas.forefoot,2)+' pp'} · Heel: ${x.cross_lab_deltas.heel==null?'N/A':f(x.cross_lab_deltas.heel,2)+' pp'} · Weight: ${x.cross_lab_deltas.weight==null?'N/A':f(x.cross_lab_deltas.weight,1)+' g'}</div>These tests are not equivalent. Only an explicitly NOT_HARMONIZED average of the two independently calculated ER/g ratios is offered as a comparison.</div>`:'';
let tablefoam=x.table?.foam&&!/^(unknown|not reported|n\/a)$/i.test(x.table.foam)?`<div class="note warning"><strong>Separate RTINGS table entry:</strong> ${escape(x.table.foam||'not reported')}. User-supplied snapshot; individual source attribution may still require verification.</div>`:'';let chemistry=x.foam_evidence?.chemistry_mentions||[];let status=x.terrain==='trail'&&!x.foams?.length?`<div class="note"><strong>Original-review text checked.</strong> ${chemistry.length?'Explicit chemistry terms: '+escape(chemistry.join(', '))+'.':'No explicit polymer chemistry term was found.'} Branded foam names are not treated as chemistry proof; eligibility follows the individual evidence below.</div>`:x.foams.length?x.foams.map(foamRow).join(''):'<div class="note">Individual-review foam details <strong>not collected</strong> in the audited database. Branded names and polymer chemistry remain unreported here, not inferred.</div>';
let quality=['rtings','runrepeat'].map(s=>{let l=measurements(x,s);return l.forefoot==null&&l.heel==null?'':`<div class="provenance"><b>${s.toUpperCase()}</b> · ${escape(l.evidence||'evidence unreported')} · checked ${escape(l.verified_at?new Date(l.verified_at).toLocaleDateString():'not recorded')} · methodology ${escape(l.test_version||'not recorded')}${l.legacy_pairing?' · legacy observations (revision keys absent)':''}</div>`}).join('');
let tm=x.trail_metrics;
const oldTraction=['forefoot','heel'].map(z=>{
 if(['runrepeat','rtings'].some(k=>extension(x,k)?.traction?.some(o=>o.zone===z&&o.value===tm?.[z+'_traction'])))return '';
 const v=tm?.[z+'_traction'];
 return '<div><dt>'+ (z==='heel'?'Heel':'Forefoot')+' traction</dt><dd>'+(Number.isFinite(v)?escape(v)+' · surface and condition unreported':'Not reported')+'</dd></div>';
}).join('');
let trailSection=x.terrain==='trail'?`<div class="detail-section"><h3>Trail laboratory metrics</h3><dl class="data-list"><div><dt>Lug depth</dt><dd>${fmt(tm?.lug_depth_mm,'mm',1)}</dd></div>${oldTraction}<div><dt>Heel shock absorption</dt><dd>${fmt(tm?.shock_absorption_heel_sa,'SA',1)}</dd></div><div><dt>Forefoot shock absorption</dt><dd>${fmt(tm?.shock_absorption_forefoot_sa,'SA',1)}</dd></div><div><dt>RunRepeat terrain</dt><dd>${escape((tm?.trail_terrain||[]).join(', ')||'Not reported')}</dd></div></dl><div class="smallmuted">Missing metrics are shown as unavailable, never zero.</div></div>`:'';let stackNote='Heel: '+(x.stack?.heel_source||'source not recorded')+' · Forefoot: '+(x.stack?.forefoot_source||'source not recorded')+'. Drop is not forefoot stack.';
const sourceNotes=[...new Set([r,rr].map(l=>D.catalogue_dispositions?.[l.source_url]?.note).filter(Boolean))].map(note=>'<p class="note warning">'+escape(note)+'</p>').join('');
const pairing=['rtings','runrepeat'].map(k=>{
 const info=grade(x,k);
 if(!info)return '';
 return '<p class="provenance">'+(k==='rtings'?'RTINGS':'RunRepeat')+' · '+escape(evidenceLabel(info))+' · primary ER zones: '+escape(info.verified_zones?.join(', ')||'none')+' · '+escape(info.reason||'')+'</p>';
}).join('');
$('detail-content').innerHTML=`<div class="detail-section" style="border:0;padding-top:12px"><div class="data-grid">${card(r,'RTINGS')}${card(rr,'RUNREPEAT')}</div>${combinedDetail(x)}${delta}<div class="smallmuted" style="margin-top:12px">Individual ratios use their respective lab weights. The optional Combined figure is the arithmetic mean of those two ratios and is NOT_HARMONIZED.</div></div><div class="detail-section"><h3>Stack height*</h3><dl class="data-list"><div><dt>Heel stack</dt><dd>${fmt(x.stack?.heel,'mm',1)}</dd></div><div><dt>Forefoot stack</dt><dd>${fmt(x.stack?.forefoot,'mm',1)}</dd></div><div><dt>Drop</dt><dd>${fmt(x.stack?.drop,'mm',1)}</dd></div></dl><div class="smallmuted">${escape(stackNote)}</div>${archivedStack(x)}</div>${labFields(x)}${trailSection}<div class="detail-section"><h3>Foam identification</h3>${status}${tablefoam}</div><div class="detail-section"><h3>RTINGS table import</h3>${x.table?`<div class="note warning"><strong>Table snapshot · review revision pending</strong><p>Lab method: ${escape(x.table.version||'unreported')}. Review publication date not provided. RTINGS heel: ${fmt(x.table.heel_stack,'mm',1)}; <strong>drop</strong>: ${fmt(x.table.heel_drop,'mm',1)} (the pasted column was mislabeled). Heel absorbed at 1900 N: ${fmt(x.table.heel_absorbed_j,'J',2)}; forefoot at 2050 N: ${fmt(x.table.forefoot_absorbed_j,'J',2)}. This snapshot is not a verified new revision of an individual review.</p></div>`:'<p>No RTINGS table row in this snapshot.</p>'}<div class="smallmuted">Eligibility: ${escape(x.eligibility||'unreported')} · ${escape(x.eligibility_evidence||'')}</div></div><div class="detail-section"><h3>Sources & provenance</h3>${sourceHref(r.source_url||x.rtings_url,x.table?'RTINGS source / comparison-table snapshot':'RTINGS individual review')}${ref?sourceHref(ref.url,'Related RTINGS original review (table series retained)')+'<p>This link identifies the original review. The stored scores still come from the comparison-table snapshot.'+(ref.bench_status==='bench_label_conflict'?' The bench labels differ.':'')+'</p>':''}${sourceHref(rr.source_url||x.runrepeat_url,rr.evidence==='third_party_mirror'?'Related RunRepeat review (model scores from mirror)':'RunRepeat original review')}${quality}${pairing}${sourceNotes}</div><div class="detail-section"><h3>Quality flags</h3>${x.issues.length?x.issues.map(i=>`<div class="note warning"><strong>${escape(i.issue_code)}</strong> · ${escape(i.status)}<p>${escape(i.detail)}</p></div>`).join(''):'<div class="note">No shoe-specific audit flags recorded. This does not mean every source measurement has been independently reverified.</div>'}</div><div class="detail-section"><h3>Identity & classification</h3><dl class="data-list"><div><dt>${x.terrain==='trail'?'Terrain':'Purpose label'}</dt><dd>${escape(purposeLabel(x))}${x.terrain==='trail'?' (official)':' (provisional)'}</dd></div><div><dt>Classification evidence</dt><dd>${escape(x.category_evidence?.type||"not recorded")}</dd></div><div><dt>Rationale</dt><dd>${escape(x.category_evidence?.note||"not recorded")}</dd></div><div><dt>Classification source</dt><dd>${x.category_evidence?.source_url?sourceHref(x.category_evidence.source_url,"Open cited review or source"):"Not recorded"}</dd></div><div><dt>Eligibility status</dt><dd>${escape(x.eligibility||"not recorded")}</dd></div><div><dt>Plate</dt><dd>${escape(x.plate_as_recorded||'not recorded')}</dd></div><div><dt>Identity audit</dt><dd>${escape(x.identity?.identity_status||'unreported')}</dd></div><div><dt>Release date value</dt><dd>${escape(x.release_date_source_value||'not recorded')}</dd></div></dl></div>`;
opener=trigger||document.activeElement;
for(const el of document.querySelectorAll('body > .hero, body > .scope-note, body > nav, body > main, body > .footer'))el.inert=true;
$('dialog').scrollTop=0;
$('dialog-overlay').classList.add('open');document.body.style.overflow='hidden';$('close-dialog').focus()}
function close(){
 if(!$('dialog-overlay').classList.contains('open'))return;
 $('dialog-overlay').classList.remove('open');
 document.body.style.overflow='';
 for(const el of document.querySelectorAll('body > .hero, body > .scope-note, body > nav, body > main, body > .footer'))el.inert=false;
 (opener?.isConnected?opener:$('search')).focus();
 opener=null;
}
document.addEventListener('keydown',e=>{
 if(!$('dialog-overlay').classList.contains('open'))return;
 if(e.key==='Escape'){e.preventDefault();close();return}
 if(e.key!=='Tab')return;
 const items=[...$('dialog').querySelectorAll('button:not([disabled]),a[href]')];
 const first=items[0],last=items[items.length-1];
 if(!items.includes(document.activeElement)||document.activeElement===(e.shiftKey?first:last)){
   e.preventDefault();(e.shiftKey?last:first).focus();
 }
});
$('load-more').addEventListener('click',()=>{
 const next=shown;
 shown+=batch;render();
 $('shoe-list').querySelectorAll('[data-open]')[next]?.focus();
});
$('structure-select').addEventListener('change',e=>{state.structure=e.target.value;render()});
document.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>switchpage(b.dataset.page)));
document.querySelectorAll('[data-terrain]').forEach(b=>b.addEventListener('click',()=>{state.terrain=b.dataset.terrain;state.category='all';state.sort='ratio';if(state.terrain==='road'){state.lab='rtings';state.eligibility='all'}else{state.lab='runrepeat';state.eligibility='all'}$('eligibility-select').value=state.eligibility;render()}));
document.querySelectorAll('[data-lab]').forEach(b=>b.addEventListener('click',()=>{state.lab=b.dataset.lab;if(state.lab==='combined'&&(state.sort==='er'||state.sort==='weight'))state.sort='ratio';render()}));document.querySelectorAll('[data-category]').forEach(b=>b.addEventListener('click',()=>{state.category=b.dataset.category;if(state.category!=='all'){state.eligibility='all';$('eligibility-select').value='all'}render()}));document.querySelectorAll('[data-zone]').forEach(b=>b.addEventListener('click',()=>{state.zone=b.dataset.zone;render()}));$('sort-select').addEventListener('change',e=>{state.sort=e.target.value;render()});let searchTimer=null;$('search').addEventListener('input',e=>{state.q=e.target.value;clearTimeout(searchTimer);searchTimer=setTimeout(render,150)});$('brand-select').addEventListener('change',e=>{state.brand=e.target.value;render()});$('plate-select').addEventListener('change',e=>{state.plate=e.target.value;render()});$('eligibility-select').addEventListener('change',e=>{state.eligibility=e.target.value;render()});
for(let [id,key] of [['weight-min','wmin'],['weight-max','wmax'],['stack-min','smin'],['stack-max','smax']])$(id).addEventListener('input',e=>{let raw=e.target.value.trim(),n=Number(raw);state[key]=raw!==''&&Number.isFinite(n)&&n>=0?n:null;render()});
for(const id of ['er-min','er-max'])$(id).addEventListener('input',render);
$('stack-zone').addEventListener('change',e=>{state.stackzone=e.target.value;render()});$('reset').addEventListener('click',()=>{clearTimeout(searchTimer);state.q='';state.terrain='road';state.lab='rtings';state.zone='forefoot';state.sort='ratio';state.category='all';state.brand='all';state.plate='all';state.structure='all';state.pairing='all';$('pairing-select').value='all';state.evidence='all';$('evidence').value='all';$('structure-select').value='all';state.eligibility='all';state.wmin=null;state.wmax=null;state.smin=null;state.smax=null;state.stackzone='heel';$('search').value='';$('sort-select').value='ratio';$('eligibility-select').value='all';$('brand-select').value='all';$('plate-select').value='all';$('stack-zone').value='heel';['weight-min','weight-max','stack-min','stack-max','er-min','er-max'].forEach(id=>$(id).value='');render()});$('read-method').addEventListener('click',e=>{e.preventDefault();switchpage('about')});$('shoe-list').addEventListener('click',e=>{let p=e.target.closest('[data-add]'),d=e.target.closest('[data-open]');if(p){const slug=p.dataset.add;add(slug);[...$('shoe-list').querySelectorAll('[data-add]')].find(el=>el.dataset.add===slug)?.focus({preventScroll:true});}else if(d)showDetails(d.dataset.open,d)});$('compare-list').addEventListener('click',e=>{let b=e.target.closest('[data-remove]');if(b){add(b.dataset.remove);($('compare-list').querySelector('[data-remove]')||document.querySelector('[data-page=ranking]')).focus()}});$('close-dialog').addEventListener('click',close);$('dialog-overlay').addEventListener('click',e=>{if(e.target===$('dialog-overlay'))close()});$('evidence').disabled=!D.current_projection?.models;
if($('evidence').disabled)$('evidence-note').textContent='Evidence filter unavailable for this snapshot.';
$('pairing-select').addEventListener('change',e=>{state.pairing=e.target.value;render()});
$('evidence').addEventListener('change',e=>{state.evidence=e.target.value;render()});
bindCopy(()=>{clearTimeout(searchTimer);saveFilters()});
restoreFilters();
render();
switchpage(state.page);
})();
