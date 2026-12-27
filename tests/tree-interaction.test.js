/* Jednotková kontrola obsluhy událostí bez prohlížeče. */
const assert=require('node:assert/strict');
global.Model=require('../js/model');require('../js/tree');
function surface(){const events={},classes=new Set();return {style:{},captured:[],classList:{add(x){classes.add(x)},remove(x){classes.delete(x)},contains(x){return classes.has(x)}},addEventListener(k,f){(events[k]??=[]).push(f)},fire(k,e){for(const f of events[k]||[])f(e)},setPointerCapture(id){this.captured.push(id)}};}
const view=surface(),world=surface();global.window=surface();global.document={getElementById(){return {textContent:''}}};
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
console.log('Ovládání stromu: všechny jednotkové kontroly prošly.');
