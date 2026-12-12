// Shared ranking semantics. Do not write to the source records or round raw ER/g inputs.
(() => {
 'use strict';
 const visibleER = value => Number.isFinite(value) ? Number(value.toFixed(1)) : null;
 const grades = {
   verified_specimen:'Verified specimen', review_pair:'Review pair', mirror:'Mirror',
   table_only:'Table only', conflict:'Conflict', unverified:'Unverified', no_er:'No ER'
 };
 const evidenceLabel = info => info && (grades[info.evidence_grade] || 'Unverified');
 const primary = (info, zone) => info?.verified === true &&
   Array.isArray(info.verified_zones) && info.verified_zones.includes(zone);
 function ratioDescription(info,zones=['forefoot','heel']){
   const terms={same_review:'same review',confirmed_specimen:'same specimen',unverified:'unverified',withheld:'withheld',not_available:'unavailable',mixed_sources:'mixed sources'};
   const describe=z=>terms[info.ratio_by_zone?.[z]??info.ratio_evidence]||'unverified';
   return 'ER/g pairing: '+zones.map(z=>z+' '+describe(z)).join(', ');
 }
 const $ = id => document.getElementById(id);
 let currentLink = '';
 function persist(params) {
   if (!window.location) return;
   const url = new URL(window.location.href);
   url.search = params.toString();
   if (url.href !== currentLink) {
     $('copy-feedback').textContent = '';
     $('manual-link').hidden = true;
     $('manual-link').value = '';
     currentLink = url.href;
   }
   // Clipboard still gets a correct URL if a browser throttles replaceState.
   if (url.href !== window.location.href && /^https?:$/.test(url.protocol)) {
     try {window.history.replaceState(null, '', url.href)} catch { /* restricted history */ }
   }
 }
 function bindCopy(flush) {
   $('copy-link').addEventListener('click', async () => {
     flush();
     const link = currentLink;
     if (!link) return;
     try {
       await navigator.clipboard.writeText(link);
       if (link !== currentLink) return;
       $('manual-link').hidden = true;
       $('copy-feedback').textContent = 'Link copied.';
     } catch {
       if (link !== currentLink) return;
       const input = $('manual-link');
       input.hidden = false;
       input.value = link;
       input.focus();
       input.select();
       $('copy-feedback').textContent = 'Select and copy the link below.';
     }
   });
 }
 window.ShoeView = Object.freeze({ratioDescription,visibleER, evidenceLabel, primary, persist, bindCopy});
})();
