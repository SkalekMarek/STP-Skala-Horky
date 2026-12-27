/* Kontrola oddělených rodinných spojnic, středů a okrajů stromu. */
const assert=require('node:assert/strict');const M=require('../js/model');global.Model=M;require('../js/tree');
const t=M.sample(),L=TreeUI.layout(t),G=TreeUI.geometry(t,L.pos);
assert.deepEqual(TreeUI.families(t).parents.get('p7').sort(),['p1','p2']);
assert.deepEqual(TreeUI.families(t).parents.get('p6').sort(),['p3','p4']);
assert(L.pos.get('p7').x<L.pos.get('p5').x,'Jana má být pod svou rodinou, Petr vedle ní');
assert(L.pos.get('p5').x<L.pos.get('p6').x,'Petr a Eva jsou vedle sebe, Eva pod svými rodiči');
for(const boundary of G.boundaries.values()){
  const lanes=boundary.groups.map(a=>a.lane);assert.equal(new Set(lanes).size,lanes.length);
  for(const group of boundary.groups){
    if(!group.paired)continue;
    const [a,b]=group.parents.map(id=>L.pos.get(id)).sort((a,b)=>a.x-b.x);
    const mid=(a.x+174+b.x)/2;assert.equal(group.from[0].x,mid);
    const rel=t.relations.find(r=>r.kind==='partner'&&group.parents.includes(r.a)&&group.parents.includes(r.b));
    assert.equal(G.partners.filter(p=>p.relation===rel.id).length,3);
    assert(G.partners.filter(p=>p.relation===rel.id).every(p=>p.mid===mid&&p.y===a.y+34));
  }
}
const svg=TreeUI.connectors(t,L.pos);assert(svg.lastIndexOf('parent-edge')<svg.indexOf('partner-edge'),'Rodičovské vazby musí být pod partnerskými.');
// Široká generace využívá dostupnou šířku se stejnými okraji po stranách.
for(let i=0;i<5;i++){const p=M.person({first:'Osoba',last:String(i)});t.persons.push(p);M.addRelation(t,'parent','p1',p.id);M.addRelation(t,'parent','p2',p.id);}
const wide=TreeUI.layout(t),nodes=[...wide.pos.values()];
assert.equal(Math.min(...nodes.map(node=>node.x)),40);
assert.equal(wide.width-Math.max(...nodes.map(node=>node.x+174)),40);
// Uměle prohozená starší geometrie vyvolá kolize v pruzích. Dvě různé rodiny mají rozdílné kanály.
const oldPos=new Map(L.pos);oldPos.set('p5',{x:264,y:172});oldPos.set('p6',{x:464,y:172});oldPos.set('p7',{x:664,y:172});
const crossed=TreeUI.geometry(M.sample(),oldPos),first=[...crossed.boundaries.values()][0];assert.equal(first.groups.length,2);assert.notEqual(first.groups[0].lane,first.groups[1].lane);
const overlaps=[];for(const m of crossed.verticals)for(const n of crossed.verticals)if(m.group!==n.group&&m.x===n.x&&Math.max(m.y1,n.y1)<Math.min(m.y2,n.y2))overlaps.push([m,n]);assert.equal(overlaps.length,0,'Nesouvisející svislé vazby nesmějí splývat.');
console.log('Zarovnání a oddělení rodinných vazeb: kontroly prošly.');
