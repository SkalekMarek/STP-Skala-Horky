/* Datová vrstva prototypu. Bez závislostí na uživatelském rozhraní. */
(function (root) {
  'use strict';
  const KEY = 'stp.rodokmen.v2';
  const id = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
  const NOTE_TYPES = Object.freeze({ general:'Obecné', personality:'Povaha a osobnost', interests:'Zájmy a záliby', relationships:'Rodina a vztahy', memories:'Vzpomínky a příběhy' });
  const SORTS = Object.freeze({ nameAsc:'Příjmení A–Z', nameDesc:'Příjmení Z–A', birthAsc:'Nejstarší narození', birthDesc:'Nejmladší narození' });
  const PALETTES = Object.freeze({ classic:'Klasická hnědá', forest:'Lesní zelená', navy:'Námořnická modrá', plum:'Vínová' });
  const notesOf = p => {const a=Array.isArray(p?.notes)?p.notes:(p?.note?[{type:'general',text:p.note}]:[]);return a.filter(n=>n&&typeof n.text==='string'&&n.text.trim()).map(n=>({type:Object.hasOwn(NOTE_TYPES,n.type)?n.type:'general',text:n.text}));};
  const person = (data = {}) => ({ id: id(), first: '', last: '', sex: 'unknown', birth: '', death: '', place: '', job: '', note: '', photo: '', ...data, notes:notesOf(data) });
  const preferences = p => ({ theme:p?.theme==='dark'?'dark':'light', palette:Object.hasOwn(PALETTES,p?.palette)?p.palette:'classic', sort:Object.hasOwn(SORTS,p?.sort)?p.sort:'nameAsc' });
  function sortPersons(list, mode='nameAsc'){
    const name=(a,b)=>(a.last||'').localeCompare(b.last||'','cs')||(a.first||'').localeCompare(b.first||'','cs');
    return [...list].sort((a,b)=>{if(mode==='nameDesc')return -name(a,b);if(mode==='birthAsc'||mode==='birthDesc'){if(!a.birth&&!b.birth)return name(a,b);if(!a.birth)return 1;if(!b.birth)return -1;const d=a.birth.localeCompare(b.birth);return (mode==='birthDesc'?-d:d)||name(a,b);}return name(a,b);});
  }
  const tree = (name = 'Můj rodokmen', description = '') => ({id:id(),name,description,persons:[],relations:[]});
  const fullname = p => [p?.first,p?.last].filter(Boolean).join(' ') || 'Neznámá osoba';
  const get = (t,i) => t.persons.find(p=>p.id===i);
  const year = s => s ? s.substring(0,4) : '';
  const lifespan = p => p.birth || p.death ? `${year(p.birth)||'?'} – ${year(p.death)||''}` : 'Životní data neznámá';
  const relationsOf = (t,i) => t.relations.filter(r=>r.a===i||r.b===i);
  const related = (r,i) => r.a===i?r.b:r.a;
  function sample() {
    const t=tree('Rodina Novákových','Ukázkový rodokmen se smyšlenými údaji.');
    const make=(key,first,last,sex,birth,death,place,job,note='')=>person({id:key,first,last,sex,birth,death,place,job,note});
    t.persons=[
      make('p1','Antonín','Novák','male','1931-02-14','2007-09-10','Nymburk','Truhlář'),
      make('p2','Marie','Nováková','female','1934-06-08','2016-04-22','Poděbrady','Švadlena'),
      make('p3','Josef','Dvořák','male','1933-11-02','2012-01-15','Kolín','Železničář'),
      make('p4','Anna','Dvořáková','female','1938-03-19','2021-08-03','Kolín','Učitelka'),
      make('p5','Petr','Novák','male','1959-05-21','','Nymburk','Elektrotechnik'),
      make('p6','Eva','Nováková','female','1962-01-17','','Kolín','Knihovnice','Rozená Dvořáková. Ráda zaznamenává rodinné příběhy a uchovává staré fotografie.'),
      make('p7','Jana','Nováková','female','1964-09-24','','Nymburk','Zdravotní sestra'),
      make('p8','Martin','Novák','male','1987-07-12','','Praha','Projektant'),
      make('p9','Klára','Nováková','female','1990-04-04','','Praha','Grafička'),
      make('p10','Lucie','Nováková','female','1993-10-13','','Nymburk','Překladatelka'),
      make('p11','Tereza','Nováková','female','2015-03-08','','Praha',''),
      make('p12','Adam','Novák','male','2018-12-11','','Praha','')
    ];
    const add=(kind,a,b)=>t.relations.push({id:id(),kind,a,b});
    [['p1','p2'],['p3','p4'],['p5','p6'],['p8','p9']].forEach(([a,b])=>add('partner',a,b));
    [['p1','p5'],['p2','p5'],['p1','p7'],['p2','p7'],['p3','p6'],['p4','p6'],['p5','p8'],['p6','p8'],['p5','p10'],['p6','p10'],['p8','p11'],['p9','p11'],['p8','p12'],['p9','p12']].forEach(([a,b])=>add('parent',a,b));
    return t;
  }
  function fresh(){const t=sample();return {version:2,active:t.id,trees:[t],preferences:preferences()};}
  function load(storage){try{const raw=storage.getItem(KEY);if(raw){const x=JSON.parse(raw);if(x.version===2&&Array.isArray(x.trees)&&x.trees.length&&x.trees.every(t=>Array.isArray(t.persons)&&Array.isArray(t.relations))){if(!x.trees.some(t=>t.id===x.active))x.active=x.trees[0].id;x.preferences=preferences(x.preferences);return x;}}}catch(e){console.warn('Načtení dat selhalo',e);}return fresh();}
  function save(db,storage){storage.setItem(KEY,JSON.stringify(db));}
  function validatePerson(p){if(!p.first.trim()&&!p.last.trim())throw Error('Zadejte alespoň jméno nebo příjmení.');if(p.birth&&p.death&&p.death<p.birth)throw Error('Datum úmrtí nesmí předcházet narození.');}
  // Každá partnerská dvojice je ve stejné generační úrovni. Rodič musí být o úroveň výše.
  // BFS odhaluje i cykly a generačně nekonzistentní smyčky. Skutečné netypické rodinné vazby jsou mimo rozsah prototypu.
  function generations(t){
    const adj=new Map(t.persons.map(p=>[p.id,[]]));
    for(const r of t.relations){if(!adj.has(r.a)||!adj.has(r.b))continue;const d=r.kind==='parent'?1:0;adj.get(r.a).push([r.b,d]);adj.get(r.b).push([r.a,-d]);}
    const seen=new Map(),components=[];
    for(const p of t.persons){if(seen.has(p.id))continue;const q=[p.id];seen.set(p.id,0);for(let i=0;i<q.length;i++){const a=q[i];for(const [b,d] of adj.get(a)){const n=seen.get(a)+d;if(seen.has(b)){if(seen.get(b)!==n)throw Error('Vazba by vytvořila generační rozpor nebo cyklus.');}else{seen.set(b,n);q.push(b);}}}const min=Math.min(...q.map(a=>seen.get(a)));const rows=[];for(const a of q){const g=seen.get(a)-min;(rows[g]??=[]).push(a);}components.push(rows);}
    return components;
  }
  function addRelation(t,kind,a,b){
    if(!['parent','partner'].includes(kind))throw Error('Neplatný druh vztahu.');if(a===b||!get(t,a)||!get(t,b))throw Error('Vyberte dvě různé osoby.');
    const same=t.relations.some(r=>r.kind===kind&&(r.a===a&&r.b===b||kind==='partner'&&r.a===b&&r.b===a));if(same)throw Error('Tento vztah již existuje.');
    if(kind==='parent'&&t.relations.filter(r=>r.kind==='parent'&&r.b===b).length>=2)throw Error('Prototyp umožňuje nejvýše dva rodiče jedné osoby.');
    const rel={id:id(),kind,a,b};const candidate={...t,relations:[...t.relations,rel]};generations(candidate);t.relations.push(rel);return rel;
  }
  function removePerson(t,i){t.persons=t.persons.filter(p=>p.id!==i);t.relations=t.relations.filter(r=>r.a!==i&&r.b!==i);}
  function descendants(t,start){const found=new Set([start]),q=[start];for(let i=0;i<q.length;i++){for(const r of t.relations){if(r.kind==='parent'&&r.a===q[i]&&!found.has(r.b)){found.add(r.b);q.push(r.b);}}}return found;}
  function ancestors(t,start){const found=new Set([start]),q=[start];for(let i=0;i<q.length;i++){for(const r of t.relations){if(r.kind==='parent'&&r.b===q[i]&&!found.has(r.a)){found.add(r.a);q.push(r.a);}}}return found;}
  function branch(t,start){const ids=new Set([...ancestors(t,start),...descendants(t,start)]);for(const r of t.relations){if(r.kind==='partner'&&(ids.has(r.a)||ids.has(r.b))){ids.add(r.a);ids.add(r.b);}}return {...t,persons:t.persons.filter(p=>ids.has(p.id)),relations:t.relations.filter(r=>ids.has(r.a)&&ids.has(r.b))};}
  const api={KEY,NOTE_TYPES,SORTS,PALETTES,notesOf,preferences,sortPersons,id,person,tree,fullname,get,year,lifespan,relationsOf,related,sample,fresh,load,save,validatePerson,generations,addRelation,removePerson,ancestors,descendants,branch};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Model=api;
})(globalThis);
