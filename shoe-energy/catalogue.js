/* No independent inventory, URL overlay or stale fallback. Current contract v2 is generated with data.js. */
(()=>{
  'use strict';
  const data = window.SHOE_DATA, p = data?.current_projection;
  window.CATALOGUE = null;
  if (!p || p.metadata?.schema_version !== 2 || p.metadata.snapshot !== data.snapshot ||
      !Array.isArray(p.records) || !Array.isArray(data.shoes) || p.metadata.review_rows !== p.records.length ||
      p.metadata.model_count !== data.shoes.length || !p.models) return;
  const keys = new Set(), byLab = {rtings:[], runrepeat:[]};
  for (const row of p.records) {
    if (!Array.isArray(row) || row.length !== 12 || !row[11] ||
        !Object.hasOwn(byLab,row[0]) || typeof row[2] !== 'string' ||
        ![row[6],row[7]].every(v=>v===null||(Number.isFinite(v)&&v>=0&&v<=100)) ||
        !(row[8]===null || (Number.isFinite(row[8])&&row[8]>0))) return;
    if (keys.has(row[2])) return;
    if (row[11].slug && p.models[row[11].slug]?.[row[0]]?.url !== row[2]) return;
    keys.add(row[2]);
    byLab[row[0]].push(row);
  }
  for(const [lab,rows] of Object.entries(byLab)) {
    if (p.metadata.source_counts?.[lab] !== rows.length ||
        p.metadata.ranking_source_counts?.[lab]?.forefoot !== rows.filter(r=>r[6]!==null).length ||
        p.metadata.ranking_source_counts?.[lab]?.heel !== rows.filter(r=>r[7]!==null).length) return;
  }
  window.CATALOGUE = {metadata:p.metadata,records:p.records};
})();
