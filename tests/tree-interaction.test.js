/* Jednotková kontrola obsluhy událostí bez prohlížeče. */
const assert=require('node:assert/strict');
global.Model=require('../js/model');require('../js/tree');
function surface(){const events={},classes=new Set();return {style:{setProperty(name,value){this[name]=value}},captured:[],classList:{add(x){classes.add(x)},remove(x){classes.delete(x)},toggle(x,on){if(on)classes.add(x);else classes.delete(x)},contains(x){return classes.has(x)}},addEventListener(k,f){(events[k]??=[]).push(f)},fire(k,e){for(const f of events[k]||[])f(e)},setPointerCapture(id){this.captured.push(id)}};}
const view=surface(),world=surface();world.firstElementChild=surface();global.window=surface();
const elements=new Map();global.document={getElementById(id){if(!elements.has(id))elements.set(id,{});return elements.get(id);}};
const selected=[];const tree=new TreeUI.TreeView(view,world,id=>selected.push(id));
const card={dataset:{node:'p1'},closest(s){return s==='[data-node]'?this:null}};
const controls={closest(){return this}};
const e=(target,x,y,extra={})=>({target,button:0,pointerId:1,isPrimary:true,clientX:x,clientY:y,cancelable:true,detail:1,preventDefault(){this.prevented=true},stopImmediatePropagation(){this.stopped=true},...extra});
// Kliknutí, případně drobný pohyb ruky, nesmí posunout strom.
view.fire('pointerdown',e(card,10,10));window.fire('pointermove',e(card,13,12));window.fire('pointerup',e(card,13,12));
const click=e(card,13,12);view.fire('click',click);if(!click.stopped)world.fire('click',click);assert.deepEqual(selected,['p1']);assert.equal(tree.x,0);assert.equal(view.captured.length,0);
// Tažení za samotné jméno/kartu posune výřez bez výběru osoby.
view.fire('pointerdown',e(card,10,10));const move=e(card,40,55);window.fire('pointermove',move);assert.equal(tree.x,30);assert.equal(tree.y,45);assert(move.prevented);assert(view.classList.contains('dragging'));assert.deepEqual(view.captured,[1]);window.fire('pointerup',e(card,40,55));assert(!view.classList.contains('dragging'));
const afterDrag=e(card,40,55);view.fire('click',afterDrag);assert(afterDrag.stopped&&afterDrag.prevented);assert.deepEqual(selected,['p1']);
// Nativní označení textu i obrázkový drag je zakázán pouze na plátně.
for(const kind of ['selectstart','dragstart']){const event=e(card,0,0);view.fire(kind,event);assert(event.prevented);}
// Zoom / ovládací prvky nejsou součástí tažení.
view.fire('pointerdown',e(controls,10,10));window.fire('pointermove',e(controls,80,80));assert.equal(tree.x,30);assert.equal(tree.y,45);
// Další kliknutí na osobu funguje a klávesnicové kliknutí není filtrováno.
view.fire('pointerdown',e(card,10,10));window.fire('pointerup',e(card,10,10));const next=e(card,10,10);view.fire('click',next);assert(!next.stopped);world.fire('click',next);assert.deepEqual(selected,['p1','p1']);
const keyboard=e(card,0,0,{detail:0});view.fire('click',keyboard);assert(!keyboard.stopped);
// Oddálení končí při zobrazení celého stromu a mění se podle obsahu a rozměrů plátna.
Object.assign(view,{clientWidth:832,clientHeight:670,getBoundingClientRect:()=>({left:0,top:0})});
tree.render(Model.sample(),null);tree.fit();
const fullScale=tree.scale;
assert.equal(fullScale,800/tree.width);
assert(document.getElementById('zoomOut').disabled);
tree.zoom(1.2);
assert(!document.getElementById('zoomOut').disabled);
for(let i=0;i<30;i++)view.fire('wheel',e(card,170,170,{deltaY:1}));
assert.equal(tree.scale,fullScale);
assert.equal(tree.x,(view.clientWidth-tree.width*fullScale)/2);
const branch={persons:[Model.sample().persons[0]],relations:[]};
tree.render(branch,null);tree.fit();
assert(tree.scale>fullScale);
tree.zoom(.5);
assert.equal(tree.scale,1.12);
tree.render({persons:[],relations:[]},null);tree.fit();
assert(document.getElementById('zoomOut').disabled);
// Zaměření ze seznamu přibližuje a posouvá mezi snímky.
tree.render(Model.sample(),null);tree.fit();
const frames=new Map();let frameId=0;
global.requestAnimationFrame=callback=>{frames.set(++frameId,callback);return frameId;};
global.cancelAnimationFrame=id=>frames.delete(id);
function frame(time){
  const pending=[...frames.values()];frames.clear();
  for(const callback of pending)callback(time);
}
tree.center('p11',true);
const startX=tree.x,startScale=tree.scale;
frame(100);assert.equal(tree.x,startX);
frame(250);assert.notEqual(tree.x,startX);assert(tree.scale>startScale);
assert.equal(world.firstElementChild.style.zoom,String(tree.scale));
frame(400);
const focused=tree.positions.get('p11');
assert(Math.abs(tree.x+(focused.x+87)*tree.scale-view.clientWidth/2)<.01);
assert(Math.abs(tree.y+(focused.y+34)*tree.scale-view.clientHeight/2)<.01);
assert.equal(frames.size,0);
tree.center('p1',true);assert.equal(frames.size,1);
tree.zoom(1.2);assert.equal(frames.size,0);

// Roztažení dvou prstů drží střed gesta nad stejným bodem stromu.
tree.fit();
const touch=(id,x,y)=>e(card,x,y,{pointerId:id,pointerType:'touch',isPrimary:id===1});
const anchorX=(200-tree.x)/tree.scale,anchorY=(200-tree.y)/tree.scale;
view.fire('pointerdown',touch(1,150,200));
view.fire('pointerdown',touch(2,250,200));
window.fire('pointermove',touch(1,100,200));
window.fire('pointermove',touch(2,300,200));
assert(Math.abs(tree.scale-fullScale*2)<.01);
assert(Math.abs(tree.x+anchorX*tree.scale-200)<.01);
assert(Math.abs(tree.y+anchorY*tree.scale-200)<.01);
window.fire('pointerup',touch(2,300,200));
const afterPinchX=tree.x;
window.fire('pointermove',touch(1,120,200));
assert.equal(tree.x,afterPinchX+20);
window.fire('pointercancel',touch(1,120,200));
assert(!view.classList.contains('dragging'));
const pinchClick=e(card,120,200);
view.fire('click',pinchClick);assert(pinchClick.stopped);

const scaleBeforeResize=tree.scale,xBeforeResize=tree.x;
view.clientWidth+=100;
tree.resize();
assert.equal(tree.scale,scaleBeforeResize);
assert.equal(tree.x,xBeforeResize+50);
console.log('Ovládání stromu: všechny jednotkové kontroly prošly.');
