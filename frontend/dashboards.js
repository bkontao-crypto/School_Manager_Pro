"use strict";(function(){const $=id=>document.getElementById(id),esc=v=>String(v!=null?v:"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]),num=n=>new Intl.NumberFormat("fr-FR").format(Number(n||0)),money=n=>`${num(Math.round(Number(n||0)))} F`,DAYS={1:"lundi",2:"mardi",3:"mercredi",4:"jeudi",5:"vendredi",6:"samedi",7:"dimanche"},dateFr=v=>v?new Date(v).toLocaleDateString("fr-FR",{day:"numeric",month:"short"}):"—",dateLong=v=>v?new Date(v).toLocaleDateString("fr-FR",{day:"numeric",month:"short",year:"numeric"}):"—";let state={data:null,childId:null,loading:!1,failed:!1};const api=(m,p,b)=>window.api?window.api(m,p,b):Promise.reject(new Error("api indisponible")),role=()=>window.session&&window.session.user?window.session.user.role:null,user=()=>window.session&&window.session.user||null,has=m=>{const u=user();return u?u.role==="admin"||u.role==="superadmin"||u.role==="gerant"?!0:((u.permissions||{})[m]||"none")!=="none":!1};function go(module){if(module==="dashboard"){window.showDashboard&&window.showDashboard();return}const link=document.querySelector(`nav [data-module="${CSS.escape(module)}"]`);link&&link.click()}function lessonsCard(d){const items=(d.sections||[]).find(s=>s.key==="lessons"),rows=items&&items.items||[];return`<section class="mk-card mk-card-lessons">
      <div class="mk-card-head">
        <h2 class="mk-card-title"><i class="fa-regular fa-calendar-days"></i> Prochains Cours</h2>
        <button type="button" class="mk-link" data-ds-go="timetable">Voir tout <i class="fa-solid fa-arrow-right"></i></button>
      </div>
      <ul class="mk-lesson-list">${rows.length?rows.slice(0,3).map(l=>`
        <li class="mk-lesson">
          <span class="mk-lesson-time">${esc(l.meta&&l.meta.includes("·")?l.meta.split("·")[1].trim():l.start_time||"—")}</span>
          <span class="mk-lesson-body">
            <span class="mk-lesson-subject">${esc(l.title||l.subject||"—")}</span>
            <span class="mk-lesson-meta">${esc(l.class_name||"")}${l.room?` | Salle ${esc(l.room)}`:""}</span>
          </span>
          <i class="fa-solid fa-chevron-right mk-lesson-chev" aria-hidden="true"></i>
        </li>`).join(""):'<li class="mk-empty-row"><i class="fa-regular fa-calendar"></i> Aucun cours programmé.</li>'}</ul>
    </section>`}function actionsBlock(d){const c=d.counters||{},v=n=>n==null?"—":num(n),tiles=[{key:"attendance-roll",tone:"green",icon:"fa-solid fa-user-group",label:"Absences",sub:`${v(c.absences)} aujourd’hui`,show:has("attendances")||role()==="teacher"},{key:"grades",tone:"orange",icon:"fa-regular fa-file-lines",label:"Notes",sub:`${v(c.grades)} à vérifier`,show:has("grades")||role()==="teacher"},{key:"lms",tone:"violet",icon:"fa-regular fa-circle-check",label:"Devoirs",sub:`${v(c.homework)} à consulter`,show:has("lms")||has("reports")||role()==="teacher"},{key:"messages",tone:"emerald",icon:"fa-regular fa-envelope",label:"Messagerie",sub:`${v(c.messages)} non lus`,show:has("messages")}].filter(t=>t.show),buttons=[{key:"timetable",icon:"fa-regular fa-calendar-days",label:"Emploi du Temps",show:has("timetable")},{key:"events",icon:"fa-regular fa-calendar-check",label:"Événements",show:has("events")}].filter(b=>b.show);return!tiles.length&&!buttons.length?"":`<section class="mk-actions">
      <div class="mk-tiles">
        ${tiles.map(t=>`<button type="button" class="mk-tile mk-tile-${t.tone}" data-ds-go="${t.key}">
          <i class="${t.icon}" aria-hidden="true"></i>
          <span class="mk-tile-label">${t.label}</span>
          <span class="mk-tile-sub">${esc(t.sub)}</span>
        </button>`).join("")}
      </div>
      ${buttons.length?`<div class="mk-quick">
        ${buttons.map(b=>`<button type="button" class="mk-quick-btn" data-ds-go="${b.key}">
          <i class="${b.icon}" aria-hidden="true"></i><span>${b.label}</span></button>`).join("")}
      </div>`:""}
    </section>`}function classesCard(d){const list=d.my_classes||[];if(!list.length)return"";const tones=["blue","green","violet","orange"];return`<section class="mk-card mk-card-classes">
      <div class="mk-card-head">
        <h2 class="mk-card-title"><i class="fa-solid fa-chart-column"></i> Mes Classes</h2>
        <button type="button" class="mk-link" data-ds-go="classes">Voir tout <i class="fa-solid fa-arrow-right"></i></button>
      </div>
      <div class="mk-class-grid">
        ${list.slice(0,4).map((c,i)=>`<button type="button" class="mk-class mk-class-${tones[i%tones.length]}" data-ds-go="classes">
          <span class="mk-class-name">${esc(c.name)}</span>
          <span class="mk-class-count"><i class="fa-solid fa-user-group"></i> ${c.students===null||c.students===void 0?"—":num(c.students)} Élèves</span>
        </button>`).join("")}
      </div>
    </section>`}function infoCard(d){const list=d.info||[];if(!list.length)return"";const dots=["blue","green","orange"];return`<section class="mk-card mk-card-info">
      <div class="mk-card-head">
        <h2 class="mk-card-title"><i class="fa-solid fa-bullhorn"></i> Informations</h2>
      </div>
      <ul class="mk-info-list">
        ${list.slice(0,3).map((e,i)=>`<li class="mk-info-row">
          <span class="mk-dot mk-dot-${dots[i%dots.length]}"></span>
          <span class="mk-info-title">${esc(e.title)}</span>
          <span class="mk-info-date">${esc(dateLong(e.starts_at))}</span>
        </li>`).join("")}
      </ul>
      <p class="mk-info-foot"><i class="fa-solid fa-circle-check"></i> Une école connectée pour un meilleur avenir !</p>
    </section>`}function childSwitcher(d){if(!d.children||!d.children.length)return"";const initials=k=>`${(k.first_name||"?")[0]||""}${(k.last_name||"")[0]||""}`.toUpperCase();return`<section class="mk-card mk-childbar">
      <div class="mk-card-head">
        <h2 class="mk-card-title"><i class="fa-solid fa-children"></i> ${d.children.length>1?"Mes enfants":"Mon enfant"}</h2>
        <button type="button" class="mk-link" data-ds-go="portal">Dossier complet <i class="fa-solid fa-arrow-right"></i></button>
      </div>
      <div class="mk-childlist" role="group" aria-label="Choisir un enfant">
        ${d.children.map(k=>{const active=k.id===d.child_id;return`<button type="button" class="mk-child ${active?"is-active":""}" data-ds-child="${esc(k.id)}"
              aria-pressed="${active?"true":"false"}">
            <span class="mk-child-avatar">${esc(initials(k))}</span>
            <span class="mk-child-body">
              <span class="mk-child-name">${esc(k.first_name)} ${esc(k.last_name)}</span>
              <span class="mk-child-meta">${esc(k.class_name||"Sans classe")}${k.matricule?` · ${esc(k.matricule)}`:""}</span>
            </span>
            ${active?'<i class="fa-solid fa-circle-check mk-child-check" aria-hidden="true"></i>':""}
          </button>`}).join("")}
      </div>
    </section>`}function greeting(){const u=user(),first=String(u&&u.full_name||"").trim().split(/\s+/)[0]||"",hour=new Date().getHours();return{part:hour<12?"Bonjour":hour<18?"Bon après-midi":"Bonsoir",first}}function render(d){const host=$("ds-home");if(!host)return;if(d.needs_child){host.innerHTML=`<div class="mk-card"><div class="ds-empty"><i class="fa-solid fa-children"></i>
        <p style="font-weight:600;color:var(--ds-ink)">Aucun enfant rattaché à votre compte</p>
        <p>Contactez le secrétariat de l'établissement pour lier votre dossier.</p></div></div>`;return}const g=greeting(),sub=d.profile==="superadmin"?"Pilotage de la plateforme":(d.profile==="parent"||d.profile==="teacher","Bienvenue sur votre tableau de bord");host.innerHTML=`
      <div class="mk-page">
        <section class="mk-banner">
          <div class="mk-banner-text">
            <h1 class="mk-banner-title">${esc(g.part)}, ${esc(g.first)} <span aria-hidden="true">👋</span></h1>
            <p class="mk-banner-sub">${esc(sub)}</p>
          </div>
          <div class="mk-banner-art" aria-hidden="true"><i class="fa-solid fa-graduation-cap"></i></div>
        </section>

        ${childSwitcher(d)}

        <div class="mk-grid">
          ${lessonsCard(d)}
          ${actionsBlock(d)}
          ${classesCard(d)}
          ${infoCard(d)}
        </div>
      </div>`,host.querySelectorAll("[data-ds-go]").forEach(b=>b.addEventListener("click",()=>go(b.dataset.dsGo))),host.querySelectorAll("[data-ds-child]").forEach(b=>b.addEventListener("click",()=>{state.childId=b.dataset.dsChild,load(!0)}))}function skeleton(){const host=$("ds-home");host&&(host.innerHTML=`<div class="mk-page">
      <section class="mk-banner"><div class="mk-banner-text">
        <h1 class="mk-banner-title">Bonjour…</h1><p class="mk-banner-sub">Chargement de votre espace.</p></div></section>
      <div class="mk-grid">
        <div class="ds-skeleton" style="height:11rem;border-radius:1rem"></div>
        <div class="ds-skeleton" style="height:11rem;border-radius:1rem"></div>
      </div></div>`)}async function load(silent){if(!(!window.session||!window.session.user)&&!state.loading){state.loading=!0,silent||skeleton();try{const path=role()==="superadmin"?"/api/platform/stats/home":"/api/stats/home"+(state.childId?`?child_id=${encodeURIComponent(state.childId)}`:""),res=await api("GET",path);state.data=res.data,state.failed=!1,render(res.data),document.body.classList.add("ds-home-ready")}catch(e){state.failed=!0;const host=$("ds-home");host&&(host.innerHTML=`<div class="ds-alert ds-alert-warn"><i class="fa-solid fa-circle-info"></i>
        <span>Vue personnalisée indisponible (${esc(e.message||"erreur")}).</span></div>`),document.body.classList.remove("ds-home-ready")}finally{state.loading=!1}}}function decorateHeader(){const header=$("app-header");if(!header)return;const g=greeting();let box=$("ds-greet");box||(box=document.createElement("div"),box.id="ds-greet",box.className="ds-greet",header.insertBefore(box,header.firstChild)),box.innerHTML=`<p class="ds-greet-title">${esc(g.part)}, ${esc(g.first)} <span aria-hidden="true">👋</span></p>
      <p class="ds-greet-sub">Bienvenue sur votre tableau de bord</p>`}function mount(){const main=$("main-content");if(!main||$("ds-home"))return;const host=document.createElement("div");host.id="ds-home",host.setAttribute("aria-live","polite"),main.insertBefore(host,main.firstChild)}function hideLegacy(){const main=$("main-content");if(main)for(const n of Array.from(main.children))n.id==="ds-home"||n.id==="module-view"||(n.classList.contains("ds-legacy-node")||n.classList.add("ds-legacy-node"),n.classList.contains("hidden")||n.classList.add("hidden"))}let lastHidden=null;function observeView(){const main=$("main-content");if(!main)return;const sync=()=>{try{const view=$("module-view"),moduleOpen=!!(view&&!view.classList.contains("hidden")),host=$("ds-home");host&&host.classList.toggle("hidden",moduleOpen),hideLegacy(),moduleOpen?lastHidden=!0:(mount(),lastHidden===!0&&(decorateHeader(),load()),lastHidden=!1)}catch(e){console.warn("[dashboards] vue non synchronisée :",e.message)}};new MutationObserver(sync).observe(main,{attributes:!0,subtree:!0,attributeFilter:["class"],childList:!0})}function init(){mount(),hideLegacy(),observeView(),window.DASH={load,state},window.session&&window.session.user&&(decorateHeader(),load());let tries=0;const t=setInterval(()=>{tries++,window.session&&window.session.user?(clearInterval(t),mount(),hideLegacy(),decorateHeader(),load()):tries>60&&clearInterval(t)},500)}document.readyState==="loading"?document.addEventListener("DOMContentLoaded",init):init()})();
