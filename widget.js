(async () => {
  "use strict";
  const host=document.getElementById("mgeo-public-widget"), script=document.currentScript, base=new URL(".",script.src);
  const fetchText=async name=>{const r=await fetch(new URL(name,base),{credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error(name+" · HTTP "+r.status);return r.text()};
  const fetchJson=async name=>{const r=await fetch(new URL(name,base),{credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",headers:{Accept:"application/json"},signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error(name+" · HTTP "+r.status);return r.json()};
  async function start(){
    host.setAttribute("aria-busy","true");
    try{
      const [html,vocab,data,strategy]=await Promise.all([fetchText("widget.html"),fetchJson("widget-config.json"),fetchJson("public.json"),fetchJson("geo-recommendations.json").catch(()=>null)]);
      const parsed=new DOMParser().parseFromString(html,"text/html"), section=parsed.querySelector("section.mgeo-public");
      if(!section)throw Error("?????? ??? ?????? GEO ?? ?????? ????????");
      host.replaceChildren(document.importNode(section,true));
      const root=host.querySelector(".mgeo-public");
      await mount(root,vocab,data);
      try{mountStrategy(root,strategy,data)}catch(error){const panel=root.querySelector(".mg-strategy");if(panel)panel.hidden=true;console.warn("GEO strategy unavailable:",error?.message||"render failed")}
      host.removeAttribute("aria-busy");
    }catch(error){
      host.removeAttribute("aria-busy");
      const message=document.createElement("p");message.textContent="Не удалось загрузить GEO-данные. Проверьте подключение и попробуйте ещё раз."+(error?.message?" Причина: "+error.message:" ");
      const retry=document.createElement("button");retry.type="button";retry.textContent="Повторить загрузку";retry.addEventListener("click",start);
      host.replaceChildren(message,retry);
    }
  }

  function mountStrategy(root,strategy,data){
    const section=root.querySelector(".mg-strategy");
    if(!section)return;
    const valid=strategy&&strategy.schema===1&&typeof strategy.analysisDate==="string"&&Array.isArray(strategy.topics)&&Array.isArray(strategy.platforms)&&Array.isArray(strategy.priorities)&&strategy.baseline;
    if(!valid){section.hidden=true;return}
    const view=k=>section.querySelector('[data-strategy="'+k+'"]');
    const text=(tag,value,cls)=>{const n=document.createElement(tag);n.textContent=value==null?"":String(value);if(cls)n.className=cls;return n};
    const topicMap=new Map(data.topics.map(t=>[t.id,t]));
    const platformMap=new Map(strategy.platforms.map(p=>[p.id,p]));
    const entries=strategy.topics.filter(t=>topicMap.has(t.topicId)&&platformMap.has(t.primary));
    const basis=new Date(strategy.analysisDate+"T12:00:00Z").toLocaleDateString("ru-RU",{timeZone:"UTC"});
    view("conclusion").textContent=String(strategy.conclusion||"");
    view("basis").textContent="Анализ по первому замеру "+basis+" · рекомендации обновлены "+new Date(strategy.updated+"T12:00:00Z").toLocaleDateString("ru-RU",{timeZone:"UTC"})+
      (strategy.basisVersion!==data.version?" · новые замеры могут отличаться от исходного анализа":"");
    const baseline=strategy.baseline;
    const statEntries=[
      ["Узнаваемость по имени",baseline.brandedMentions+"/"+baseline.brandedAnswers,"Упоминаний в брендовых ответах"],
      ["Небрендовая видимость",baseline.unbrandedMentions+"/"+baseline.unbrandedAnswers,"Упоминаний в запросах без фамилии"],
      ["Поиск специалиста",baseline.specialistMentions+"/"+baseline.specialistAnswers,"Ответов, в которых найдена Мария"]
    ];
    const numbers=view("numbers");numbers.replaceChildren();
    for(const [label,value,description] of statEntries){
      const card=text("div","","mg-strategy-number");
      card.append(text("span",label),text("strong",value),text("small",description));
      numbers.append(card);
    }
    const priorities=view("priorities");priorities.replaceChildren();
    for(const item of strategy.priorities){
      const card=text("div","","mg-strategy-priority");
      card.append(text("h4",item.title),text("p",item.description),text("small",item.evidence));
      priorities.append(card);
    }
    const labelOf=id=>platformMap.get(id)?.name||id;
    const questionsOf=id=>data.formulations.filter(f=>f.topicId===id).map(f=>f.question);
    const makeTag=(priority)=>{
      const tag=text("span",priority==="P1"?"P1 · высокий":"P2 · следующий этап","mg-strategy-tag");
      if(priority==="P2")tag.classList.add("mg-p2");
      return tag;
    };
    const featured=view("featured");featured.replaceChildren();
    for(const item of entries.filter(t=>t.featured)){
      const card=text("div","","mg-strategy-feature"),name=topicMap.get(item.topicId).title;
      card.append(makeTag(item.priority),text("h4",item.article),text("p","Тема GEO: "+name),
        text("p","Площадки: "+labelOf(item.primary)+" · "+labelOf(item.secondary)),
        text("p","Цель: "+item.commercial));
      featured.append(card);
    }
    if(!featured.children.length)featured.append(text("p","Первый набор материалов уточняется."));
    const platforms=view("platforms");platforms.replaceChildren();
    for(const p of [...strategy.platforms].sort((a,b)=>a.rank-b.rank)){
      const card=text("div","","mg-strategy-platform");
      const heading=text("h4",""),link=text("a",p.name);
      try{const u=new URL(p.url);if(u.protocol==="https:"){link.href=u.href;link.target="_blank";link.rel="noopener noreferrer";}else{link.removeAttribute("href")}}catch{link.removeAttribute("href")}
      heading.append(link);
      card.append(heading,text("strong",p.role),text("p",p.reason),text("p","Рекомендация: "+p.action));
      platforms.append(card);
    }
    view("note").textContent=String(strategy.note||"");
    const filters={priority:section.querySelector('[data-plan-filter="priority"]'),platform:section.querySelector('[data-plan-filter="platform"]'),status:section.querySelector('[data-plan-filter="status"]')};
    for(const p of [...strategy.platforms].sort((a,b)=>a.rank-b.rank))filters.platform.add(new Option(p.name,p.id));
    for(const status of [...new Set(entries.map(t=>t.status))].sort((a,b)=>a.localeCompare(b,"ru")))filters.status.add(new Option(status,status));
    const matrix=view("matrix");
    const renderMatrix=()=>{
      const subset=entries.filter(item=>
        (!filters.priority.value||item.priority===filters.priority.value)&&
        (!filters.platform.value||item.primary===filters.platform.value||item.secondary===filters.platform.value)&&
        (!filters.status.value||item.status===filters.status.value));
      subset.sort((a,b)=>a.priority.localeCompare(b.priority)||topicMap.get(a.topicId).title.localeCompare(topicMap.get(b.topicId).title,"ru"));
      matrix.replaceChildren();
      view("count").textContent="Показано "+subset.length+" из "+entries.length+" тем.";
      for(const item of subset){
        const topic=topicMap.get(item.topicId),entry=text("details","","mg-strategy-entry");
        const heading=text("summary",item.article);
        heading.append(text("span",item.priority+" · "+labelOf(item.primary)+" · "+item.status,"mg-strategy-entry-meta"));
        entry.append(heading);
        entry.append(text("p","Тема мониторинга: "+topic.title+"."));
        const questions=questionsOf(item.topicId);
        if(questions.length)entry.append(text("p","Контрольные запросы: "+questions.join(" / ")));
        entry.append(text("p","Сущности: "+item.entities.join(", ")+"."));
        entry.append(text("p","Площадки: "+labelOf(item.primary)+"; альтернативная — "+labelOf(item.secondary)+"."));
        entry.append(text("p","Коммерческий переход: "+item.commercial+"."));
        matrix.append(entry);
      }
      if(!subset.length)matrix.append(text("p","Тем по выбранным фильтрам нет."));
    };
    for(const selector of Object.values(filters))selector.addEventListener("change",renderMatrix);
    renderMatrix();
  }

  async function mount(root,vocab,data){
    "use strict";
const view=k=>root.querySelector('[data-view="'+k+'"]');
    const controls=[...root.querySelectorAll("[data-filter]")], selected={service:"",date:"",category:""};
    const statusFilter=root.querySelector("[data-topic-status]");
    const fmt=d=>d.slice(0,10).split("-").reverse().join(".");
    const unique=a=>[...new Set(a)].sort();
    const dates=rs=>unique(rs.map(r=>r.date)).map(fmt).join(", ");
    const sum=(rs,k)=>rs.reduce((s,r)=>s+r[k],0);
    const el=(tag,t)=>{const e=document.createElement(tag);e.textContent=t;return e};
    const metrics=[["blind","recommendations","Рекомендации без имени"],["named","mentions","Узнаваемость по имени"],["blind","organic","Органическая видимость"]];
    const number=(k,n)=>n?Math.round(100*k/n)+"%":"Нет данных";
    const volume=rs=>sum(rs,"blind")+sum(rs,"named");
    const subset=(rs,key)=>{const m=new Map();for(const r of rs){const k=key(r);if(!m.has(k))m.set(k,[]);m.get(k).push(r)}return [...m].sort(([a],[b])=>a.localeCompare(b,"ru"))};
    function shared(parts,trend=false){
      if(parts.length<2)return [];
      const key=r=>trend?r.cohort+"/"+r.protocol:r.cohort;
      const sets=parts.map(([,rs])=>new Set(rs.filter(r=>r.protocol).map(key)));
      return parts.map(([k,rs])=>[k,rs.filter(r=>r.protocol && sets.every(s=>s.has(key(r))))]).filter(([,rs])=>rs.length);
    }
    function chart(key,parts,empty){
      const box=view(key);box.replaceChildren();
      if(!parts.length)box.textContent=empty;
      for(const [label,rs] of parts){
        const row=el("div","");row.className="mg-row";row.append(el("strong",label+" · "+volume(rs)+" отв."));
        for(const [base,hit,title] of metrics){
          const n=sum(rs,base),k=sum(rs,hit);
          const desc=title+" · "+dates(rs)+" · "+number(k,n)+" ("+k+"/"+n+")";
          row.append(el("div",desc));
          if(n){const bar=document.createElement("progress");bar.max=n;bar.value=k;bar.setAttribute("aria-label",desc);row.append(bar)}
        }box.append(row);
      }
    }
    const exact=(obj,keys)=>obj && typeof obj==="object"&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k));
    const integer=n=>Number.isSafeInteger(n)&&n>=0;
    const validDate=d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
    function validate(d){
      if(!exact(d,["schema","version","updated","topics","formulations","records","groups"])||d.schema!==6||typeof d.version!=="string"||!/^[a-f0-9]{20}$/u.test(d.version)||typeof d.updated!=="string"||!Number.isFinite(Date.parse(d.updated))||new Date(d.updated).toISOString()!==d.updated||!Array.isArray(d.topics)||!Array.isArray(d.formulations)||!Array.isArray(d.records)||!Array.isArray(d.groups))throw Error("?????? ??? ?????? GEO ?? ?????? ????????");
      const topicIds=new Set(),formIds=new Set();
      for(const t of d.topics){if(!exact(t,["id","title","category"])||typeof t.id!=="string"||!/^topic-[a-f0-9]{20}$/u.test(t.id)||!t.title||typeof t.category!=="string"||topicIds.has(t.id))throw Error("?????? ??? ?????? GEO ?? ?????? ????????");topicIds.add(t.id)}
      const formulationKeys=new Set();
      for(const f of d.formulations){
        if(!exact(f,["id","topicId","question","category","branded"])||typeof f.id!=="string"||!/^form-[a-f0-9]{20}$/u.test(f.id)||!topicIds.has(f.topicId)||!f.question||typeof f.category!=="string"||typeof f.branded!=="boolean")throw Error("Некорректная формулировка в public.json");
        const key=JSON.stringify([f.id,f.topicId,f.category]);
        if(formulationKeys.has(key))throw Error("Повтор формулировки в одной теме и категории в public.json");
        formulationKeys.add(key);
        formIds.add(f.id);
      }
      for(const a of d.records){if(!exact(a,["topicId","topic","formulationId","question","service","method","model","checkedAt","date","fullAnswer","branded","mentioned","recommended","competitors","organizations","sources","measurementId","category","originalCategory","version"])||!topicIds.has(a.topicId)||!formIds.has(a.formulationId)||!a.topic||!a.question||!vocab.services.includes(a.service)||(typeof a.method!=="string"||!a.method)||(a.model!==null&&typeof a.model!=="string")||!validDate(a.date)||(a.checkedAt!==null&&(typeof a.checkedAt!=="string"||!Number.isFinite(Date.parse(a.checkedAt))))||typeof a.fullAnswer!=="string"||!a.fullAnswer||typeof a.branded!=="boolean"||typeof a.mentioned!=="boolean"||typeof a.recommended!=="boolean"||a.recommended&&!a.mentioned||!Array.isArray(a.competitors)||a.competitors.some(n=>typeof n!=="string"||!Object.hasOwn(vocab.types,n))||!Array.isArray(a.organizations)||a.organizations.some(o=>!exact(o,["name","type"])||typeof o.name!=="string"||typeof o.type!=="string")||!Array.isArray(a.sources)||a.sources.some(s=>{try{const u=new URL(s);return !/^https?:$/.test(u.protocol)||u.username||u.password||!vocab.domains.includes(u.hostname.replace(/^www\./,""))}catch{return true}})||typeof a.measurementId!=="string"||!/^measurement-[a-f0-9]{20}$/u.test(a.measurementId)||typeof a.category!=="string"||typeof a.originalCategory!=="string"||typeof a.version!=="string")throw Error()}
      if(d.records.some(a=>!d.formulations.some(f=>f.id===a.formulationId&&f.topicId===a.topicId&&f.question===a.question)))throw Error("?????? ??? ?????? GEO ?? ?????? ????????");
      const seen=new Set(),bindings=new Map();
      for(const r of d.groups){
        if(!exact(r,["service","date","category","original","version","cohort","topic","form","protocol","organic","named","mentions","blind","recommendations","sources","competitors","examples","answers"])||!integer(r.topic)||!r.topic||!integer(r.protocol)||!integer(r.form)||vocab.catalog[r.form]?.category!==r.category||!integer(r.organic)||r.organic>r.blind||r.organic<r.recommendations||
          !vocab.services.includes(r.service)||!vocab.versions.includes(r.version)||!Object.hasOwn(vocab.themes,r.original)||
          !validDate(r.date)||!integer(r.cohort)||!r.cohort||!["named","blind","mentions","recommendations"].every(k=>integer(r[k]))||r.mentions>r.named||r.recommendations>r.blind)throw Error("?????? ??? ?????? GEO ?? ?????? ????????");
        const key=JSON.stringify([r.service,r.date,r.form,r.version,r.cohort,r.protocol]);
        if(seen.has(key))throw Error("?????? ??? ?????? GEO ?? ?????? ????????");seen.add(key);
        if(!Array.isArray(r.answers)||r.answers.length!==r.blind+r.named||r.answers.some(a=>!exact(a,["text","mentioned","recommended","links","others"])||typeof a.text!=="string"||typeof a.mentioned!=="boolean"||typeof a.recommended!=="boolean"||a.recommended&&!a.mentioned||!Array.isArray(a.others)||a.others.some(n=>!Object.hasOwn(vocab.types,n))||!Array.isArray(a.links)||a.links.some(s=>{try{const u=new URL(s);return !/^https?:$/.test(u.protocol)||u.username||u.password||!vocab.domains.includes(u.hostname.replace(/^www\./,""));}catch{return true}})))throw Error("?????? ??? ?????? GEO ?? ?????? ????????");
        const sourceCounts=new Map();
        for(const answer of r.answers)for(const link of answer.links){
          const domain=new URL(link).hostname.replace(/^www\./,"");
          sourceCounts.set(domain,(sourceCounts.get(domain)||0)+1);
        }
        if(Object.keys(r.sources||{}).length!==sourceCounts.size)throw Error("???????????? ??????? ?????? ? public.json");
        for(const k of ["sources","competitors"]){
          const m=r[k];if(!m||typeof m!=="object"||Array.isArray(m)||Object.entries(m).some(([s,n])=>!integer(n)||(k==="sources"?n!==sourceCounts.get(s):n>r.named+r.blind)||
            !(k==="sources"?vocab.domains.includes(s):Object.hasOwn(vocab.types,s))))throw Error("?????? ??? ?????? GEO ?? ?????? ????????");
        }
        if(!Array.isArray(r.examples)||r.examples.some(i=>{const e=vocab.examples[i];return !integer(i)||!e||!r.recommendations||e.service!==r.service||e.date!==r.date||e.version!==r.version||e.question!==vocab.catalog[r.form].question}))throw Error("?????? ??? ?????? GEO ?? ?????? ????????");
      }return d;
    }
    data=validate(data);
    let notice="Загружен актуальный JSON · версия "+data.version;
    const matches=(r,skip)=>Object.entries(selected).every(([k,v])=>k===skip||!v||r[k]===v);
    const labels={rec:"Мария рекомендована",mention:"Мария упомянута",absent:"Не упомянута",found:"Мария найдена по имени",notfound:"Мария не найдена",none:"Нет данных"};
    const branded=f=>/(?:мария\s+щитова|щитова|shchitova|schitova|shitova)/iu.test(f.question);
    function result(answers,isBrand=false){
      if(isBrand)return answers.some(a=>a.mentioned)?"found":answers.length?"notfound":"none";
      if(answers.some(a=>a.recommended))return "rec";
      if(answers.some(a=>a.mentioned))return "mention";
      return answers.length?"absent":"none";
    }
    function renderCatalog(titles,rs){
      const box=view("catalog");box.replaceChildren();
      const pending=el("details",""),pendingTitle=el("summary","Пока не проверены");
      pending.append(pendingTitle);
      for(const title of titles){
        const rows=rs.filter(r=>vocab.catalog[r.form].title===title);
        const answers=rows.flatMap(r=>r.answers),isBrand=branded(vocab.catalog.find(f=>f.title===title)),status=result(answers,isBrand);
        const hasUnbrandedRec=rows.some(r=>!branded(vocab.catalog[r.form])&&r.answers.some(a=>a.recommended));
        if(statusFilter.value==="named"&&!isBrand)continue;
        if(statusFilter.value==="rec"&&(!hasUnbrandedRec||isBrand))continue;
        if(statusFilter.value&&statusFilter.value!=="named"&&statusFilter.value!=="rec"&&statusFilter.value!==status)continue;
        const card=el("details",""),heading=el("summary",title);
        card.className="mg-topic";
        const meta=el("span","Ответов: "+answers.length);meta.className="mg-meta";heading.append(meta);
        for(const s of unique(rows.map(r=>r.service))){
          const line=el("span",s+" · "+labels[result(rows.filter(r=>r.service===s).flatMap(r=>r.answers),isBrand)]);
          line.className="mg-meta";heading.append(line);
        }
        if(!answers.length)meta.append(" · Нет данных");
        card.append(heading);
        for(const [form,f] of vocab.catalog.entries()){
          if(f.title!==title)continue;
          card.append(el("h4",f.question));
          const found=rows.filter(r=>r.form===form);
          if(!found.length)card.append(el("p","Нет данных"));
          for(const r of found)for(const a of r.answers){
            const brand=branded(f),status=result([a],brand);
            card.append(el("strong",title+" · "+r.service+" · "+f.question+" · "+fmt(r.date)+" · "+labels[status]));
            card.append(el("p",a.text.split(/\n\s*\n/u).find(x=>x.trim())?.trim().slice(0,240)||"Ответ сохранён."));
            const toggle=el("button","Читать полный ответ");toggle.type="button";toggle.setAttribute("aria-expanded","false");
            const body=el("div","");body.className="mg-answer";body.hidden=true;
            const lines=a.text.split(/\r?\n/u);let list=null,listTag="";
            for(const line of lines){
              const heading=/^#{1,6}\s+(.+)/u.exec(line.trim());
              const bullet=/^\s*[-*•]\s+(.+)/u.exec(line);
              const numbered=/^\s*\d+[.)]\s+(.+)/u.exec(line);
              if(heading){list=null;listTag="";body.append(el("h5",heading[1]));continue}
              if(bullet||numbered){const tag=bullet?"ul":"ol";if(!list||listTag!==tag){list=el(tag,"");listTag=tag;body.append(list)}list.append(el("li",(bullet||numbered)[1]));continue}
              list=null;listTag="";
              if(line.trim())body.append(el("p",line));else body.append(el("br",""));
            }
            toggle.onclick=()=>{body.hidden=!body.hidden;toggle.textContent=body.hidden?"Читать полный ответ":"Скрыть полный ответ";toggle.setAttribute("aria-expanded",String(!body.hidden))};
            card.append(toggle,body);
            if(/(?:руб\.?|₽|тысяч|\bцен[аы]|стоимост|длительност|недел|месяц|\b\d{1,2}\s*(?:дн|час))/iu.test(a.text))card.append(el("small","Информация приведена из ответа ИИ на дату проверки и может быть неактуальной"));
            card.append(el("p","Другие участники: "+(a.others.join(", ")||"не указаны")));
            const links=el("p",a.links.length?"Источники: ":"Источники не указаны");
            for(const url of a.links){const link=el("a",url);link.href=url;link.target="_blank";link.rel="noopener noreferrer";links.append(el("br",""),link)}
            card.append(links);
          }
        }
        (answers.length?box:pending).append(card);
      }
      if(pending.children.length>1){
        pendingTitle.textContent="Пока не проверены · "+(pending.children.length-1);
        pending.open=statusFilter.value==="none";box.append(pending);
      }
      if(!box.children.length)box.append(el("p","Тем с таким статусом в выбранной выборке нет."));
    }
    function render(){
      const rs=data.groups.filter(r=>matches(r));
      for(const c of controls){
        const key=c.dataset.filter,values=unique(data.groups.filter(r=>matches(r,key)).map(r=>r[key]));
        if(selected[key]&&!values.includes(selected[key]))values.push(selected[key]);
        c.replaceChildren(new Option("Все",""),...values.map(v=>new Option(key==="date"?fmt(v):v,v)));c.value=selected[key];
      }
    const when=dates(rs)||"—";
      view("stamp").textContent="Последний замер: "+(rs.length?fmt(unique(rs.map(r=>r.date)).at(-1)):"—")+" · "+unique(rs.map(r=>r.service)).join(", ")+" · Снимок от "+new Date(data.updated).toLocaleDateString("ru-RU")+" · версия "+data.version;
      for(const [b,h] of metrics){const k=sum(rs,h),n=sum(rs,b),id=h==="organic"?h:b;view(id).textContent=number(k,n);view(id+"-base").textContent=k+"/"+n+" · "+when}
      view("status").textContent=rs.length?"Ответов: "+volume(rs)+". "+metrics.map(([b,h,t])=>t+": "+sum(rs,h)+" из "+sum(rs,b)).join(". "):"Нет данных по выбранным фильтрам. Сбросьте фильтры, чтобы увидеть все замеры.";
      view("notice").textContent=notice;
      chart("services",subset(rs,r=>r.service+" · "+fmt(r.date)),"Нет данных");
      for(const s of ["ChatGPT","Алиса AI","Gemini"])if((!selected.service||selected.service===s)&&!rs.some(r=>r.service===s))view("services").append(el("p",s+" · Нет данных"));
      const titles=unique(vocab.catalog.filter(f=>!selected.category||f.category===selected.category).map(f=>f.title));
      view("coverage").textContent=unique(rs.map(r=>r.topic)).length+" / "+titles.length;
      renderCatalog(titles,rs);
      const comparisons=[],trends=[];
      for(const [d,day] of subset(rs,r=>r.date)){
        for(const [s,rows] of shared(subset(day,r=>r.service)))comparisons.push([s+" · одинаковые формулировки · "+fmt(d),rows]);
      }
      for(const [s,series] of subset(rs,r=>r.service)){
        for(const [month,rows] of shared(subset(series,r=>r.date.slice(0,7)),true)){
          trends.push([s+" · "+month,rows]);
          for(const [category,segment] of subset(rows,r=>r.category))trends.push([s+" · "+month+" · "+category,segment]);
        }
      }
      chart("compare",comparisons,unique(rs.map(r=>r.service)).length>1?"Нет подтверждённых сопоставимых условий для общих формулировок. Сравнение по темам ориентировочное.":"Для сравнения нужны два сервиса на одну дату.");
      chart("dates",trends,rs.length?(unique(rs.map(r=>r.date)).length===1?"Первый замер":"Нет сопоставимых запросов по датам"):"Нет данных");
      chart("categories",subset(rs,r=>r.category),"Нет данных");

      view("originals").textContent=unique(rs.map(r=>r.original+" → "+r.category)).join(" · ");
      const hits=sum(rs,"recommendations");
      view("insight").textContent=!rs.length?"Нет данных":!sum(rs,"blind")?"В выборке нет запросов без фамилии.":hits?"Рекомендация без фамилии встретилась в "+hits+" из "+sum(rs,"blind")+" ответов.":"В ответах на запросы без фамилии рекомендаций не обнаружено.";
      view("examples").replaceChildren();
      for(const i of unique(rs.flatMap(r=>r.examples))){const e=vocab.examples[i];view("examples").append(el("strong",e.question),el("p",e.service+" · "+fmt(e.date)+" · "+e.note))}
      if(!view("examples").childElementCount)view("examples").textContent="Нет опубликованных примеров в этом срезе.";
      for(const k of ["sources","competitors"]){
        const counts=new Map();for(const r of rs)for(const [label,n] of Object.entries(r[k]))counts.set(label,(counts.get(label)||0)+n);
        const box=view(k);box.replaceChildren();
        for(const [label,n] of [...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],"ru")).slice(0,10))box.append(el("p",label+" · "+(k==="sources"?"Домен источника":vocab.types[label])+" · ответов: "+n));
        if(!counts.size)box.textContent="Нет данных";
      }
    }
    statusFilter.onchange=render;
    for(const c of controls)c.onchange=()=>{selected[c.dataset.filter]=c.value;render()};
    root.querySelector("[data-reset]").onclick=()=>{for(const k in selected)selected[k]="";statusFilter.value="";render()};
    for(const b of root.querySelectorAll("[data-toggle]"))b.onclick=()=>{const box=view(b.dataset.toggle);box.hidden=!box.hidden;b.setAttribute("aria-expanded",String(!box.hidden));b.textContent=(box.hidden?"Показать":"Скрыть")+(b.dataset.toggle==="sources"?" топ-10 доменов":" топ-10 участников")};
    render();
  }
  start();
})();
