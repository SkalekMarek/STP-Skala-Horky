/* Spuštění: node tests/model.test.js */
const assert=require('node:assert/strict');
const M=require('../js/model');
const t=M.sample();
assert.equal(t.persons.length,12);
assert.equal(t.relations.length,18);
assert.deepEqual(M.generations(t).map(c=>c.map(r=>r.length)),[[4,3,3,2]]);
assert.throws(()=>M.addRelation(t,'parent','p1','p1'),/různé/);
assert.throws(()=>M.addRelation(t,'parent','p2','p5'),/existuje/);
assert.throws(()=>M.addRelation(t,'parent','p12','p1'),/rozpor|cyklus/);
assert.throws(()=>M.addRelation(t,'parent','p3','p5'),/nejvýše/);
assert.throws(()=>M.validatePerson(M.person({first:'X',birth:'2000-01-01',death:'1999-12-31'})),/úmrtí/);
assert.throws(()=>M.validatePerson(M.person()),/jméno/);
const x=M.person({first:'Dana',last:'Testovací'});t.persons.push(x);M.addRelation(t,'parent','p11',x.id);assert(M.descendants(t,'p8').has(x.id));
M.removePerson(t,x.id);assert(!M.get(t,x.id));assert(!t.relations.some(r=>r.a===x.id||r.b===x.id));
const db={version:2,active:t.id,trees:[t],preferences:M.preferences()}, storage={v:null,setItem(k,v){this.v=v},getItem(){return this.v}};M.save(db,storage);assert.deepEqual(M.load(storage),db);
assert(M.branch(t,'p6').persons.length<t.persons.length);
console.log('Datový model: všechny základní kontroly prošly.');
// Ověření čistého výpočtu rozmístění, bez prohlížeče.
global.Model=M;require('../js/tree');const l=global.TreeUI.layout(t);assert.equal(l.pos.size,t.persons.length);assert(l.width>0&&l.height>0);
for(const r of t.relations){const a=l.pos.get(r.a),b=l.pos.get(r.b);if(r.kind==='parent')assert(b.y>a.y);else assert.equal(b.y,a.y);}
for(const a of l.pos.values())for(const b of l.pos.values())if(a!==b)assert(!(Math.abs(a.x-b.x)<174&&Math.abs(a.y-b.y)<68));
console.log('Rozložení stromu: základní geometrické kontroly prošly.');
// Řazení, přechod ze starších dat a uživatelské předvolby.
assert.equal(M.sortPersons(t.persons,'birthAsc')[0].id,'p1');
assert.equal(M.sortPersons(t.persons,'birthDesc')[0].id,'p12');
const undated=M.person({first:'Bez',last:'Data'});
for(const mode of ['birthAsc','birthDesc'])assert.equal(M.sortPersons([...t.persons,undated],mode).at(-1).id,undated.id);
assert.equal(M.sortPersons(t.persons,'nameAsc')[0].last,'Dvořák');
assert.equal(M.sortPersons(t.persons,'nameDesc')[0].last,'Nováková');
const oldPerson={id:'legacy',note:'Původní poznámka'};
assert.deepEqual(M.notesOf(oldPerson),[{type:'general',text:'Původní poznámka'}]);
const notes=[{type:'interests',text:'Čtení'},{type:'memories',text:'Rodinná oslava'}];
assert.deepEqual(M.notesOf(M.person({notes})),notes);
const oldDb={version:2,active:t.id,trees:[t]};storage.v=JSON.stringify(oldDb);assert.deepEqual(M.load(storage).preferences,M.preferences());
const preferred={...oldDb,preferences:{theme:'dark',palette:'navy',sort:'birthDesc'}};M.save(preferred,storage);assert.deepEqual(M.load(storage).preferences,preferred.preferences);
console.log('Řazení, poznámky a předvolby: kontroly prošly.');
