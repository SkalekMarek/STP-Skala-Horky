/* Výpočet souřadnic rodokmenu a ovládání jeho plátna. */
(function(root){
  'use strict';
  const M=root.Model, W=174,H=68,GAP=26,LEFT=40,TOP=40,MAX_ZOOM=2.2;
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const initials=p=>[p.first,p.last].filter(Boolean).map(s=>s.trim().slice(0,1).toUpperCase()).join('')||'?';
  const avatar=(p,big=false)=>`<span class="avatar ${esc(p.sex)}${big?' big':''}">${p.photo?`<img alt="" draggable="false" src="${esc(p.photo)}">`:esc(initials(p))}</span>`;
  // Rodičovské skupiny mají vlastní vodorovnou linku. Dítě nikdy nesdílí
  // přípojnou linku s nesouvisející rodičovskou dvojicí.
  function families(t){
    const parents=new Map(t.persons.map(p=>[p.id,[]]));
    for(const r of t.relations)if(r.kind==='parent'&&parents.has(r.b)&&parents.has(r.a))parents.get(r.b).push(r.a);
    const groups=new Map();
    for(const [child,par] of parents){if(!par.length)continue;const key=[...par].sort().join('|');if(!groups.has(key))groups.set(key,{key,parents:[...par].sort(),children:[]});groups.get(key).children.push(child);}
    return {parents,groups:[...groups.values()]};
  }
  function ordered(t,ids,pos,parents){
    const index=new Map(t.persons.map((p,i)=>[p.id,i])),anchor=id=>{const ps=(parents.get(id)||[]).map(p=>pos.get(p)).filter(Boolean);return ps.length?ps.reduce((sum,p)=>sum+p.x+W/2,0)/ps.length:null;};
    const remain=new Set([...ids].sort((a,b)=>index.get(a)-index.get(b))),units=[];
    while(remain.size){const a=remain.values().next().value;remain.delete(a);const unit=[a];
      for(let j=0;j<unit.length;j++)for(const r of t.relations){if(r.kind==='partner'&&(r.a===unit[j]||r.b===unit[j])){const b=M.related(r,unit[j]);if(remain.has(b)){unit.push(b);remain.delete(b);}}}
      // U dvojice preferujeme polohu pod vlastními rodiči; partneři zůstanou vedle sebe.
      if(unit.length===2&&anchor(unit[0])!==null&&anchor(unit[1])!==null&&anchor(unit[0])>anchor(unit[1]))unit.reverse();
      const anchors=unit.map(anchor).filter(n=>n!==null);units.push({ids:unit,anchor:anchors.length?anchors.reduce((a,b)=>a+b,0)/anchors.length:Infinity,index:Math.min(...unit.map(i=>index.get(i)))});
    }
    units.sort((a,b)=>a.anchor===b.anchor?a.index-b.index:a.anchor-b.anchor);return units.flatMap(u=>u.ids);
  }
  function layout(t){
    const comps=M.generations(t),{parents,groups}=families(t),pos=new Map();let y=TOP,maxW=0,bottom=0;
    for(const component of comps){
      const max=Math.max(...component.map(r=>r.length)),width=max*W+(max-1)*GAP;maxW=Math.max(maxW,width+LEFT+40);
      component.forEach((ids,g)=>{
        const row=ordered(t,ids,pos,parents),rw=row.length*W+(row.length-1)*GAP;
        const start=LEFT+(width-rw)/2;
        row.forEach((a,k)=>pos.set(a,{x:start+k*(W+GAP),y}));bottom=y+H;
        if(g<component.length-1){const next=new Set(component[g+1]);const count=groups.filter(group=>group.children.some(id=>next.has(id))).length;y+=H+Math.max(64,(count+1)*16+8);}
      });
      y=bottom+94;
    }
    return {pos,width:maxW,height:bottom?bottom+48:0};
  }
  const svgLine=(d,partner=false)=>`<path class="${partner?'partner-edge':'parent-edge'}" d="${d}" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`;
  function geometry(t,positions){
    const {groups}=families(t),boundaries=new Map(),verticals=[],horizontals=[],partners=[];
    const partnerExists=(a,b)=>t.relations.some(r=>r.kind==='partner'&&(r.a===a&&r.b===b||r.a===b&&r.b===a));
    // Každá rodičovská skupina dostane ve volné mezeře vlastní výškovou úroveň.
    for(const group of groups){
      const ps=group.parents.map(id=>({id,...positions.get(id)})).filter(p=>Number.isFinite(p.x)).sort((a,b)=>a.x-b.x);
      const cs=group.children.map(id=>({id,...positions.get(id)})).filter(p=>Number.isFinite(p.x)).sort((a,b)=>a.x-b.x);if(!ps.length||!cs.length)continue;
      const paired=ps.length===2&&partnerExists(ps[0].id,ps[1].id)&&ps[1].x-ps[0].x===W+GAP;
      const from=paired?[{x:(ps[0].x+W+ps[1].x)/2,y:ps[0].y+H/2}]:ps.map(p=>({x:p.x+W/2,y:p.y+H}));
      const to=cs.map(p=>({x:p.x+W/2,y:p.y})),parentBottom=ps[0].y+H,childTop=cs[0].y,key=`${parentBottom}|${childTop}`;
      if(!boundaries.has(key))boundaries.set(key,{parentBottom,childTop,groups:[]});
      boundaries.get(key).groups.push({...group,from,to,paired});
    }
    const vert=(g,x,a,b)=>{if(a!==b)verticals.push({group:g,x,y1:Math.min(a,b),y2:Math.max(a,b)});};
    const horiz=(g,y,a,b)=>{if(a!==b)horizontals.push({group:g,y,x1:Math.min(a,b),x2:Math.max(a,b)});};
    for(const {parentBottom,childTop,groups:gs} of boundaries.values()){
      gs.sort((a,b)=>a.from[0].x-b.from[0].x||a.key.localeCompare(b.key));
      // Pokud dva různé spojovací svazky leží na shodném X, použijeme krátký
      // odskok v mezeře, aby jejich svislé úseky nesplynuly v jednu vazbu.
      const channels=new Map();for(const g of gs)for(const p of [...g.from,...g.to]){if(!channels.has(p.x))channels.set(p.x,new Set());channels.get(p.x).add(g.key);}
      const channel=(p,key)=>{const a=[...channels.get(p.x)],i=a.indexOf(key);return p.x+(i-(a.length-1)/2)*10;};
      gs.forEach((g,i)=>{const lane=Math.round(parentBottom+(childTop-parentBottom)*(i+1)/(gs.length+1));g.lane=lane;
        const xs=[];for(const p of g.from){const x=channel(p,g.key),entry=parentBottom+5;xs.push(x);vert(g.key,p.x,p.y,entry);horiz(g.key,entry,p.x,x);vert(g.key,x,entry,lane);}
        for(const p of g.to){const x=channel(p,g.key),exit=childTop-5;xs.push(x);vert(g.key,x,lane,exit);horiz(g.key,exit,x,p.x);vert(g.key,p.x,exit,p.y);}
        horiz(g.key,lane,Math.min(...xs),Math.max(...xs));
      });
    }
    for(const r of t.relations){if(r.kind!=='partner')continue;let a=positions.get(r.a),b=positions.get(r.b);if(!a||!b)continue;if(a.x>b.x)[a,b]=[b,a];
      if(b.x-a.x===W+GAP){
        // Tři souměrné proužky. Střed prostředního je současně osou rodičovské vazby.
        const left=a.x+W,right=b.x,mid=(left+right)/2,y=a.y+H/2;
        for(const x of [mid-9,mid,mid+9])partners.push({d:`M${x-2.5} ${y} H${x+2.5}`,mid,y,relation:r.id});
      }else{const y=a.y-12;partners.push({d:`M${a.x+W/2} ${a.y} V${y} H${b.x+W/2} V${b.y}`,dashed:true,relation:r.id});}
    }
    return {verticals,horizontals,partners,boundaries};
  }
  function connectors(t,positions){
    const {verticals,horizontals,partners}=geometry(t,positions);let lines='';
    for(const v of verticals)lines+=svgLine(`M${v.x} ${v.y1} V${v.y2}`);
    for(const h of horizontals){
      // Skutečné křížení cizí rodiny označíme přerušením vodorovné linky.
      // Průsečík tím nelze zaměnit za spojení rodičů a dětí.
      const crosses=verticals.filter(v=>v.group!==h.group&&v.y1<h.y&&v.y2>h.y&&v.x>=h.x1&&v.x<=h.x2).map(v=>v.x).sort((a,b)=>a-b);
      let start=h.x1;for(const x of crosses){const end=Math.max(h.x1,x-5);if(end>start)lines+=svgLine(`M${start} ${h.y} H${end}`);start=Math.max(start,x+5);}if(start<h.x2)lines+=svgLine(`M${start} ${h.y} H${h.x2}`);
    }
    // Partnerství musí být vykresleno až nad rodičovskými spojnicemi.
    for(const p of partners)lines+=p.dashed?svgLine(p.d,true).replace('class="partner-edge"','class="partner-edge partner-long"'):svgLine(p.d,true);
    return lines;
  }
  class TreeView{
    constructor(view,world,onSelect){
      this.view=view;this.world=world;this.content=world.firstElementChild;this.onSelect=onSelect;
      this.x=0;this.y=0;this.scale=1;this.width=0;this.height=0;
      this.positions=new Map();this.focusFrame=null;this.drag=null;this.suppressClick=false;
      this.touches=new Map();this.controlsOverlay=true;this.fitted=false;
      // Text ani fotografie na pracovní ploše nesmí spustit nativní označování či přetahování prohlížeče.
      view.addEventListener('selectstart',e=>e.preventDefault());
      view.addEventListener('dragstart',e=>e.preventDefault());
      // Rozlišení kliknutí na osobu a posunu stromu. Přetahovat lze i přímo za kartu.
      view.addEventListener('pointerdown',e=>{
        if(e.button!==0||(e.isPrimary===false&&e.pointerType!=='touch'))return;
        if(e.target.closest('button:not([data-node]),select,.viewport-legend,.zoom-controls,.empty-state'))return;
        this.stopFocus();
        if(e.pointerType==='touch'){
          if(this.touches.size===2)return;
          this.touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
          if(this.touches.size===2){
            this.drag=null;this.suppressClick=true;
            view.classList.add('dragging');
            for(const id of this.touches.keys())this.capture(id);
            return;
          }
        }
        this.suppressClick=false;
        this.drag={id:e.pointerId,x:e.clientX,y:e.clientY,ox:this.x,oy:this.y,moved:false};
      });
      // Okno zachytí i velmi rychlý pohyb mimo hranice plátna.
      window.addEventListener('pointermove',e=>{
        if(this.touches.has(e.pointerId)){
          if(this.touches.size===2){
            if(e.cancelable)e.preventDefault();
            this.pinch(e.pointerId,{x:e.clientX,y:e.clientY});
            return;
          }
          this.touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
        }
        const d=this.drag;if(!d||e.pointerId!==d.id)return;
        const dx=e.clientX-d.x,dy=e.clientY-d.y;
        if(!d.moved){
          if(Math.hypot(dx,dy)<5)return;
          d.moved=true;this.suppressClick=true;view.classList.add('dragging');
          this.capture(e.pointerId);
        }
        if(e.cancelable)e.preventDefault();
        this.fitted=false;this.x=d.ox+dx;this.y=d.oy+dy;this.apply();
      },{passive:false});
      const end=e=>{
        if(this.touches.delete(e.pointerId)&&this.touches.size===1){
          const [[id,{x,y}]]=this.touches;
          this.drag={id,x,y,ox:this.x,oy:this.y,moved:true};
          return;
        }
        if(this.drag?.id!==e.pointerId)return;
        this.drag=null;view.classList.remove('dragging');
      };
      window.addEventListener('pointerup',end);window.addEventListener('pointercancel',end);
      view.addEventListener('lostpointercapture',e=>{if(e.target===view)end(e);});
      // Prohlížeč může po puštění myši syntetizovat kliknutí; po posunu ho zrušíme.
      // Klávesnicové kliknutí (detail 0) zůstává funkční.
      view.addEventListener('click',e=>{if(this.suppressClick&&e.detail!==0){e.preventDefault();e.stopImmediatePropagation();this.suppressClick=false;}},true);
      view.addEventListener('wheel',e=>{if(e.target.closest('.zoom-controls,.viewport-legend'))return;e.preventDefault();const rect=view.getBoundingClientRect();this.zoom(e.deltaY<0?1.12:1/1.12,e.clientX-rect.left,e.clientY-rect.top);},{passive:false});
      view.addEventListener('keydown',e=>{
        if(e.target!==view)return;
        const offsets={ArrowLeft:[30,0],ArrowRight:[-30,0],ArrowUp:[0,30],ArrowDown:[0,-30]};
        if(Object.hasOwn(offsets,e.key)){
          this.stopFocus();
          const [dx,dy]=offsets[e.key];this.fitted=false;this.x+=dx;this.y+=dy;this.apply();
        }else if(e.key==='+')this.zoom(1.2);
        else if(e.key==='-')this.zoom(1/1.2);
        else return;
        e.preventDefault();
      });
      world.addEventListener('click',e=>{const btn=e.target.closest('[data-node]');if(btn)this.onSelect(btn.dataset.node);});
    }
    capture(id){
      try{this.view.setPointerCapture(id);}catch{/* Další pohyb zachytí okno. */}
    }
    pinch(id,point){
      const start=this.touches.get(id);
      this.touches.set(id,point);
      if(!this.width)return;
      const other=[...this.touches].find(([key])=>key!==id)[1];
      const {left,top}=this.view.getBoundingClientRect();
      const oldX=(start.x+other.x)/2-left,oldY=(start.y+other.y)/2-top;
      const newX=(point.x+other.x)/2-left,newY=(point.y+other.y)/2-top;
      const distance=Math.max(1,Math.hypot(start.x-other.x,start.y-other.y));
      const factor=Math.hypot(point.x-other.x,point.y-other.y)/distance;
      const next=Math.max(this.fitScale(),Math.min(MAX_ZOOM,this.scale*factor));
      this.x=newX-(oldX-this.x)*next/this.scale;
      this.y=newY-(oldY-this.y)*next/this.scale;
      this.scale=next;this.fitted=false;this.apply();
    }
    fitScale(){
      const {clientWidth:w,clientHeight:h}=this.view;
      if(!this.width||!w||!h)return 1;
      return Math.min(1.12,Math.max(1,w-32)/this.width,Math.max(1,h-(this.controlsOverlay?70:24))/this.height);
    }
    apply(){
      this.world.style.left=`${this.x}px`;
      this.world.style.top=`${this.y}px`;
      // Rozměry a text se vykreslí přímo v cílovém měřítku.
      this.content.style.zoom=String(this.scale);
      this.content.style.setProperty('--tree-scale',this.scale);
      this.content.classList.toggle('tree-overview',!this.controlsOverlay&&this.scale<.55);
      document.getElementById('zoomLabel').textContent=Math.round(this.scale*100)+' %';
      document.getElementById('zoomOut').disabled=!this.width||this.scale<=this.fitScale();
      document.getElementById('zoomIn').disabled=!this.width||this.scale>=MAX_ZOOM;
    }
    zoom(f,cx=this.view.clientWidth/2,cy=this.view.clientHeight/2){
      if(!this.width)return;
      this.stopFocus();
      const min=this.fitScale(),n=Math.max(min,Math.min(MAX_ZOOM,this.scale*f));
      if(n===this.scale)return;
      if(n===min){this.fit();return;}
      this.fitted=false;
      this.x=cx-(cx-this.x)*n/this.scale;this.y=cy-(cy-this.y)*n/this.scale;this.scale=n;this.apply();
    }
    fit(){
      this.stopFocus();
      const {clientWidth:w,clientHeight:h}=this.view;
      if(!w||!h)return;
      this.viewWidth=w;this.viewHeight=h;this.fitted=true;
      this.scale=this.fitScale();this.x=(w-this.width*this.scale)/2;
      this.y=Math.max(9,(h-this.height*this.scale-(this.controlsOverlay?48:0))/2);this.apply();
    }
    resize(){
      const {clientWidth:w,clientHeight:h}=this.view;
      if(!w||!h||(w===this.viewWidth&&h===this.viewHeight))return;
      if(this.fitted||!this.viewWidth||this.scale<this.fitScale()){this.fit();return;}
      this.stopFocus();
      this.x+=(w-this.viewWidth)/2;this.y+=(h-this.viewHeight)/2;
      this.viewWidth=w;this.viewHeight=h;this.apply();
    }
    render(t,selected,fit=false){const l=layout(t);this.stopFocus();this.width=l.width;this.height=l.height;this.positions=l.pos;this.content.style.width=l.width+'px';this.content.style.height=l.height+'px';let html=`<svg width="${l.width}" height="${l.height}" aria-hidden="true">${connectors(t,l.pos)}</svg>`;
      for(const p of t.persons){
        const q=l.pos.get(p.id);
        if(!q)continue;
        const name=esc(M.fullname(p)), first=String(p.first??'').trim(), last=String(p.last??'').trim();
        const short=first&&last?esc(`${Array.from(first.normalize('NFC'))[0]}. ${last}`):name;
        html+=`<button class="tree-node ${esc(p.sex)}${p.id===selected?' selected':''}" type="button" data-node="${esc(p.id)}" aria-label="${name}" ${p.id===selected?'aria-current="true"':''} style="left:${q.x}px;top:${q.y}px">
          ${avatar(p)}<span class="node-text"><strong class="node-name-full">${name}</strong><strong class="node-name-short" aria-hidden="true">${short}</strong><small>${esc(M.lifespan(p))}</small></span>
        </button>`;
      }
      this.content.innerHTML=html;this.world.hidden=!t.persons.length;document.getElementById('emptyTree').hidden=!!t.persons.length;if(fit)requestAnimationFrame(()=>this.fit());else this.apply();
    }
    highlight(i){for(const node of this.world.querySelectorAll('[data-node]')){const active=node.dataset.node===i;node.classList.toggle('selected',active);if(active)node.setAttribute('aria-current','true');else node.removeAttribute('aria-current');}}
    stopFocus(){
      if(this.focusFrame===null)return;
      cancelAnimationFrame(this.focusFrame);
      this.focusFrame=null;
    }

    center(id,fromList=false){
      this.stopFocus();
      const card=this.positions.get(id);
      const {clientWidth:w,clientHeight:h}=this.view;
      if(!card||!w||!h)return;
      const cx=card.x+W/2,cy=card.y+H/2;
      const screenX=this.x+cx*this.scale,screenY=this.y+cy*this.scale;
      if(!fromList&&screenX>=80&&screenX<=w-80&&screenY>=50&&screenY<=h-70)return;

      this.fitted=false;
      const scale=fromList?Math.max(this.scale,Math.min(1.2,Math.max(.9,this.fitScale()*1.18))):this.scale;
      const targetX=w/2-cx*scale,targetY=h/2-cy*scale;
      if(!fromList||window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
        this.x=targetX;this.y=targetY;this.scale=scale;this.apply();return;
      }

      const {x,y,scale:initialScale}=this;
      let start;
      const step=now=>{
        start??=now;
        const t=Math.min(1,(now-start)/300);
        const progress=t*t*(3-2*t);
        this.x=x+(targetX-x)*progress;
        this.y=y+(targetY-y)*progress;
        this.scale=initialScale+(scale-initialScale)*progress;
        this.apply();
        this.focusFrame=t<1?requestAnimationFrame(step):null;
      };
      this.focusFrame=requestAnimationFrame(step);
    }
  }
  root.TreeUI={TreeView,esc,avatar,layout,families,geometry,connectors};
})(globalThis);
