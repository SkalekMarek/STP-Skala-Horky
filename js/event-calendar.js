/* Výběr historického data pro formulář události. */
(function(root){
  'use strict';
  const M=root.Model;
  const months=new Intl.DateTimeFormat('cs',{month:'long',timeZone:'UTC'});
  const dayLabel=new Intl.DateTimeFormat('cs',{dateStyle:'full',timeZone:'UTC'});
  const week=['Po','Út','St','Čt','Pá','So','Ne'];
  const daySteps={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7};

  function utcDate(year,month,day){
    const date=new Date(0);
    date.setUTCFullYear(year,month-1,day);
    return date;
  }
  const daysInMonth=(year,month)=>utcDate(year,month+1,0).getUTCDate();
  const weekday=date=>(date.getUTCDay()+6)%7;
  const validYear=year=>Number.isInteger(year)&&year>=1&&year<=9999;

  function calendar(form){
    const popup=document.createElement('div');
    popup.className='event-calendar';
    popup.id='eventCalendar';
    popup.hidden=true;
    popup.setAttribute('role','dialog');
    popup.setAttribute('aria-label','Kalendář');
    popup.innerHTML=`
      <div class="calendar-controls">
        <button type="button" class="calendar-arrow" data-step="-1" aria-label="Předchozí měsíc">‹</button>
        <select aria-label="Měsíc">${Array.from({length:12},(_,i)=>
          `<option value="${i+1}">${months.format(utcDate(2000,i+1,1))}</option>`).join('')}</select>
        <input aria-label="Rok" type="text" inputmode="numeric" maxlength="4" autocomplete="off">
        <button type="button" class="calendar-arrow" data-step="1" aria-label="Následující měsíc">›</button>
      </div>
      <div class="calendar-week" aria-hidden="true">${week.map(label=>`<span>${label}</span>`).join('')}</div>
      <div class="calendar-days" role="group" aria-label="Dny v měsíci"></div>`;
    const monthInput=popup.querySelector('select');
    const yearInput=popup.querySelector('input');
    const days=popup.querySelector('.calendar-days');
    const previous=popup.querySelector('[data-step="-1"]');
    const next=popup.querySelector('[data-step="1"]');
    let active=null, year, month, day;

    function render(updateYear=true){
      monthInput.value=String(month);
      if(updateYear)yearInput.value=String(year);
      previous.disabled=year===1&&month===1;
      next.disabled=year===9999&&month===12;
      day=Math.min(day,daysInMonth(year,month));
      const selected=M.calendarParts(M.splitDate(active.input.value).date);
      const cells=Array.from({length:weekday(utcDate(year,month,1))},()=>'<span aria-hidden="true"></span>');
      for(let d=1;d<=daysInMonth(year,month);d++){
        const pressed=selected?.year===year&&selected.month===month&&selected.day===d;
        cells.push(`<button type="button" data-day="${d}" tabindex="${d===day?0:-1}" aria-pressed="${pressed}"
          aria-label="${dayLabel.format(utcDate(year,month,d))}">${d}</button>`);
      }
      days.innerHTML=cells.join('');
    }

    function close(refocus=false){
      if(!active)return;
      const {trigger}=active;
      trigger.setAttribute('aria-expanded','false');
      active=null;popup.hidden=true;popup.remove();
      if(refocus)trigger.focus({preventScroll:true});
    }

    function focusDay(){
      days.querySelector(`[data-day="${day}"]`).focus({preventScroll:true});
    }

    function open(trigger){
      if(active?.trigger===trigger){close();return;}
      close();
      const field=trigger.closest('.calendar-field');
      const input=field.querySelector('input');
      active={trigger,field,input};
      const today=new Date(), text=M.splitDate(input.value).date;
      const picked=M.calendarParts(text);
      const writtenYear=picked?.year??Number(M.year(text));
      year=validYear(writtenYear)?writtenYear:today.getFullYear();
      month=picked?.month>=1&&picked.month<=12?picked.month:validYear(writtenYear)?1:today.getMonth()+1;
      day=picked?.day>=1?picked.day:validYear(writtenYear)?1:today.getDate();
      trigger.setAttribute('aria-expanded','true');
      popup.classList.remove('calendar-above','calendar-align-start');
      field.append(popup);
      popup.hidden=false;
      render();
      if(popup.getBoundingClientRect().left<8)popup.classList.add('calendar-align-start');
      if(popup.getBoundingClientRect().bottom>window.innerHeight-8){
        const top=trigger.getBoundingClientRect().top;
        if(top>popup.offsetHeight+form.querySelector('.editor-header').offsetHeight+8)popup.classList.add('calendar-above');
        else popup.scrollIntoView({block:'nearest'});
      }
      focusDay();
    }

    function shiftMonth(amount){
      const target=utcDate(year,month+amount,1);
      if(!validYear(target.getUTCFullYear()))return;
      year=target.getUTCFullYear();month=target.getUTCMonth()+1;render();
    }

    function selectDay(value){
      const input=active.input;
      input.value=M.formatDate(M.isoDate({year,month,day:value}));
      input.dispatchEvent(new Event('input',{bubbles:true}));
      close(true);
    }

    popup.addEventListener('click',event=>{
      const button=event.target.closest('button');
      if(!button)return;
      if(button.dataset.day)selectDay(Number(button.dataset.day));
      else if(button.dataset.step)shiftMonth(Number(button.dataset.step));
    });
    monthInput.addEventListener('change',()=>{month=Number(monthInput.value);render();});
    yearInput.addEventListener('input',()=>{
      const value=Number(yearInput.value);
      if(!validYear(value)||value===year)return;
      year=value;
      render(false);
    });
    const normalizeYear=()=>{yearInput.value=String(year);};
    yearInput.addEventListener('change',normalizeYear);
    popup.addEventListener('keydown',event=>{
      if(event.key==='Escape'){event.preventDefault();close(true);return;}
      if(event.target===yearInput&&event.key==='Enter'){event.preventDefault();normalizeYear();focusDay();return;}
      if(!event.target.matches('[data-day]'))return;
      if(event.key==='PageUp'||event.key==='PageDown'){
        event.preventDefault();shiftMonth(event.key==='PageUp'?-1:1);focusDay();return;
      }
      const step=daySteps[event.key];
      if(step===undefined)return;
      event.preventDefault();
      const target=utcDate(year,month,Number(event.target.dataset.day)+step);
      if(!validYear(target.getUTCFullYear()))return;
      year=target.getUTCFullYear();month=target.getUTCMonth()+1;day=target.getUTCDate();
      render();focusDay();
    });
    for(const action of ['pointerdown','focusin']){
      document.addEventListener(action,event=>{if(active&&!active.field.contains(event.target))close();});
    }
    return {open,close};
  }

  root.EventCalendar={calendar};
})(globalThis);
