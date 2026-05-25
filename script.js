/* ===============================================
   TasteTrail — App Logic
   API: TheMealDB (free, no key required)
   =============================================== */

const API = 'https://www.themealdb.com/api/json/v1/1';

// State
const state = {
  recipes: [],
  filtered: [],
  cuisine: 'all',
  diet: 'all',
  query: '',
  favorites: load('tt_favs', []),
  plan: load('tt_plan', {}),
  grocery: load('tt_grocery', []),
  theme: load('tt_theme', 'light'),
  timers: [],
};

// Helpers ----------------------------------------------------
function load(k, fb){ try{ return JSON.parse(localStorage.getItem(k)) ?? fb }catch{ return fb } }
function save(k, v){ localStorage.setItem(k, JSON.stringify(v)) }
const $  = (s, p=document) => p.querySelector(s);
const $$ = (s, p=document) => [...p.querySelectorAll(s)];
const debounce = (fn, ms=300) => { let t; return (...a)=>{clearTimeout(t);t=setTimeout(()=>fn(...a),ms)} };
function toast(msg){
  const t = $('#toast'); t.textContent = msg;
  t.classList.add('show'); clearTimeout(toast._t);
  toast._t = setTimeout(()=>t.classList.remove('show'), 2200);
}

function estimateNutrition(meal){
  const seed = (meal.strMeal || '').length;
  const base = 250 + (seed * 13) % 450;
  const isDessert = meal.strCategory === 'Dessert';
  return {
    calories: base + (isDessert ? 180 : 0),
    protein:  isDessert ? 4 + seed%6 : 18 + seed%22,
    carbs:    25 + seed%40 + (isDessert?20:0),
    fats:     8 + seed%18,
    time:     15 + (seed*7)%45,
    difficulty: ['Easy','Medium','Hard'][seed%3],
  };
}

// Data fetching ----------------------------------------------
async function fetchByLetter(letters){
  const reqs = letters.map(l => fetch(`${API}/search.php?f=${l}`).then(r=>r.json()).catch(()=>({meals:[]})));
  const all = await Promise.all(reqs);
  const meals = all.flatMap(r => r.meals || []);
  const seen = new Set();
  return meals.filter(m => !seen.has(m.idMeal) && seen.add(m.idMeal));
}

async function bootstrapRecipes(){
  const letters = 'abcdefghijklmnoprst'.split('');
  const meals = await fetchByLetter(letters);
  state.recipes = meals;
  $('#statRecipes').textContent = meals.length + '+';
  render();
  renderRow('trending', shuffle(meals).slice(0,12));
  renderRow('indian',   meals.filter(m => m.strArea === 'Indian').slice(0,12));
  renderRow('world',    meals.filter(m => ['Italian','Chinese','Japanese','Mexican','Thai','French','Greek'].includes(m.strArea)).slice(0,14));
  renderRow('dessert',  meals.filter(m => m.strCategory === 'Dessert').slice(0,12));
  renderRow('street',   meals.filter(m => /burger|sandwich|taco|pizza|noodle|wrap|fries/i.test(m.strMeal)).slice(0,12));
  updateDashboard();
}
function shuffle(a){ a=[...a]; for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]} return a }

// Cards ------------------------------------------------------
function cardHTML(m){
  const n = estimateNutrition(m);
  const fav = state.favorites.some(f=>f.id===m.idMeal);
  return `
    <article class="card" data-id="${m.idMeal}" draggable="true">
      <div class="img-wrap">
        <span class="tag">${m.strArea || m.strCategory || 'World'}</span>
        <button class="fav ${fav?'on':''}" data-fav="${m.idMeal}" title="Save">${fav?'❤️':'🤍'}</button>
        <img src="${m.strMealThumb}/preview" loading="lazy" alt="${m.strMeal}" onerror="this.src='${m.strMealThumb}'"/>
        <div class="meta-bottom">
          <h4>${m.strMeal}</h4>
          <div class="meta-row">
            <span>⏱ ${n.time}m</span><span>🔥 ${n.calories} kcal</span><span>📊 ${n.difficulty}</span>
          </div>
        </div>
      </div>
    </article>`;
}

function applyFilters(){
  let r = state.recipes;
  if (state.cuisine !== 'all') r = r.filter(m => m.strArea === state.cuisine);
  if (state.diet !== 'all')    r = r.filter(m => m.strCategory === state.diet);
  if (state.query)             r = r.filter(m => m.strMeal.toLowerCase().includes(state.query.toLowerCase()));
  state.filtered = r;
}

function render(){
  applyFilters();
  const grid = $('#grid');
  const items = state.filtered.slice(0, 60);
  if (!items.length){
    grid.innerHTML = '';
    $('#noResults').classList.remove('hidden');
    return;
  }
  $('#noResults').classList.add('hidden');
  grid.innerHTML = items.map(cardHTML).join('');
  observeCards(grid);
  bindCardEvents(grid);
}
function renderRow(name, items){
  const row = $('#row-'+name);
  if(!row) return;
  row.innerHTML = items.length ? items.map(cardHTML).join('') : '<p style="color:var(--muted);padding:20px">Nothing here yet.</p>';
  observeCards(row); bindCardEvents(row);
}

function observeCards(root){
  const io = new IntersectionObserver((entries)=>{
    entries.forEach((e,i)=>{ if(e.isIntersecting){ setTimeout(()=>e.target.classList.add('in'), i*40); io.unobserve(e.target);} });
  }, {threshold:.1});
  $$('.card', root).forEach(c => io.observe(c));
}

function bindCardEvents(root){
  $$('.card', root).forEach(card => {
    card.addEventListener('click', e => {
      if (e.target.closest('[data-fav]')) return;
      openRecipe(card.dataset.id);
    });
    card.addEventListener('dragstart', e => {
      e.dataTransfer.setData('text/plain', card.dataset.id);
    });
  });
  $$('[data-fav]', root).forEach(btn => btn.addEventListener('click', e=>{
    e.stopPropagation(); toggleFav(btn.dataset.fav);
  }));
}

// Favorites --------------------------------------------------
function toggleFav(id){
  const meal = state.recipes.find(m=>m.idMeal===id);
  if (!meal) return;
  const idx = state.favorites.findIndex(f=>f.id===id);
  if (idx>-1){ state.favorites.splice(idx,1); toast('Removed from favorites'); }
  else { state.favorites.push({id, name:meal.strMeal, thumb:meal.strMealThumb, area:meal.strArea, category:meal.strCategory}); toast('Saved to favorites ❤️'); }
  save('tt_favs', state.favorites);
  updateFavUI();
  render();
}
function updateFavUI(){
  $('#favCount').textContent = state.favorites.length;
  const list = $('#favList');
  list.innerHTML = state.favorites.map(f=>`
    <div class="fav-item" data-id="${f.id}">
      <img src="${f.thumb}/small" alt="${f.name}"/>
      <div><strong>${f.name}</strong><small>${f.area||''} · ${f.category||''}</small></div>
      <button class="icon-btn" data-rm="${f.id}" title="Remove">✕</button>
    </div>`).join('');
  $$('.fav-item',list).forEach(el => el.addEventListener('click', e=>{
    if(e.target.closest('[data-rm]')){ toggleFav(el.dataset.id); return; }
    openRecipe(el.dataset.id);
  }));
  updateDashboard();
}

// Modal ------------------------------------------------------
async function openRecipe(id){
  let meal = state.recipes.find(m=>m.idMeal===id);
  if (!meal || !meal.strInstructions){
    const r = await fetch(`${API}/lookup.php?i=${id}`).then(r=>r.json());
    meal = r.meals?.[0] || meal;
  }
  if (!meal) return;
  const idx = state.recipes.findIndex(m=>m.idMeal===id);
  if (idx>-1) state.recipes[idx] = meal;

  const ingredients = [];
  for(let i=1;i<=20;i++){
    const ing = meal[`strIngredient${i}`], measure = meal[`strMeasure${i}`];
    if (ing && ing.trim()) ingredients.push(`${measure?.trim()||''} ${ing.trim()}`.trim());
  }
  const n = estimateNutrition(meal);
  const fav = state.favorites.some(f=>f.id===meal.idMeal);
  const yt = meal.strYoutube;

  $('#modalBody').innerHTML = `
    <div class="modal-hero">
      <img src="${meal.strMealThumb}" alt="${meal.strMeal}"/>
      <h2>${meal.strMeal}</h2>
    </div>
    <div class="modal-meta">
      <span>🌍 ${meal.strArea||'World'}</span>
      <span>🏷 ${meal.strCategory||'Recipe'}</span>
      <span>⏱ ${n.time} min</span>
      <span>🔥 ${n.calories} kcal</span>
      <span>💪 ${n.protein}g protein</span>
      <span>📊 ${n.difficulty}</span>
    </div>
    <div class="modal-section">
      <h3>Ingredients</h3>
      <ul>${ingredients.map(i=>`<li>• ${i}</li>`).join('')}</ul>
    </div>
    <div class="modal-section">
      <h3>Instructions</h3>
      <p class="instructions">${(meal.strInstructions||'').replace(/\r?\n/g,'\n')}</p>
    </div>
    <div class="modal-actions">
      <button class="btn btn-primary" id="mFav">${fav?'❤️ Saved':'🤍 Save to favorites'}</button>
      ${yt?`<button class="btn btn-ghost" id="mVid">▶ Watch tutorial</button>`:''}
      <button class="btn btn-ghost" id="mGroc">🛒 Add ingredients to grocery</button>
    </div>`;
  $('#recipeModal').hidden = false;
  document.body.style.overflow='hidden';

  $('#mFav').onclick = ()=>{ toggleFav(meal.idMeal); openRecipe(meal.idMeal); };
  $('#mGroc').onclick = ()=>{ addIngredientsToGrocery(ingredients); toast('Added to grocery 🛒'); };
  if (yt) $('#mVid').onclick = ()=> openVideo(yt);
}
function closeModal(){ $('#recipeModal').hidden = true; document.body.style.overflow=''; }
function openVideo(url){
  const id = (url.match(/v=([\w-]+)/)||[])[1];
  if(!id){ window.open(url,'_blank'); return; }
  $('#videoFrame').innerHTML = `<iframe src="https://www.youtube.com/embed/${id}?autoplay=1" allow="autoplay; fullscreen" allowfullscreen></iframe>`;
  $('#videoModal').hidden = false;
}
function closeVideo(){ $('#videoFrame').innerHTML=''; $('#videoModal').hidden = true; }

// Search & filter UI ----------------------------------------
const onSearch = debounce(async (q)=>{
  state.query = q;
  const sug = $('#suggestions');
  if (!q){ sug.classList.remove('open'); render(); return; }
  let live = [];
  try{
    const r = await fetch(`${API}/search.php?s=${encodeURIComponent(q)}`).then(r=>r.json());
    live = r.meals || [];
    live.forEach(m=>{ if(!state.recipes.find(x=>x.idMeal===m.idMeal)) state.recipes.push(m); });
  }catch{}
  const top = (live.length?live:state.recipes.filter(m=>m.strMeal.toLowerCase().includes(q.toLowerCase()))).slice(0,6);
  sug.innerHTML = top.map(m=>`<div data-id="${m.idMeal}"><img src="${m.strMealThumb}/small" alt=""/><span>${m.strMeal}</span></div>`).join('');
  sug.classList.toggle('open', !!top.length);
  $$('#suggestions div').forEach(el=>el.onclick=()=>{ sug.classList.remove('open'); $('#searchInput').value=''; state.query=''; render(); openRecipe(el.dataset.id); });
  render();
}, 280);

// Planner ----------------------------------------------------
const DAYS = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const MEALS = ['Breakfast','Lunch','Dinner','Snacks'];
function renderPlanner(){
  const p = $('#plannerGrid');
  let html = '<div class="head"></div>' + MEALS.map(m=>`<div class="head">${m}</div>`).join('');
  DAYS.forEach(day=>{
    html += `<div class="day">${day}</div>`;
    MEALS.forEach(meal=>{
      const key = `${day}-${meal}`;
      const r = state.plan[key];
      html += `<div class="slot" data-key="${key}">${
        r ? `<div class="meal" data-id="${r.id}"><img src="${r.thumb}/small" alt=""/><span>${r.name}</span><button data-clear="${key}" title="Remove">✕</button></div>`
          : `<div class="placeholder">+ Drop or click<br>to add</div>`
      }</div>`;
    });
  });
  p.innerHTML = html;
  $$('.slot', p).forEach(slot=>{
    slot.addEventListener('dragover', e=>{ e.preventDefault(); slot.classList.add('drag'); });
    slot.addEventListener('dragleave', ()=> slot.classList.remove('drag'));
    slot.addEventListener('drop', e=>{
      e.preventDefault(); slot.classList.remove('drag');
      const id = e.dataTransfer.getData('text/plain');
      assignToPlan(slot.dataset.key, id);
    });
    slot.addEventListener('click', e=>{
      if(e.target.closest('[data-clear]')){
        delete state.plan[e.target.dataset.clear]; save('tt_plan',state.plan); renderPlanner(); updateDashboard(); return;
      }
      if(e.target.closest('.meal')) { openRecipe(e.target.closest('.meal').dataset.id); return; }
      if (!state.favorites.length){ toast('Save a few favorites first ❤️'); return; }
      const pick = state.favorites[Math.floor(Math.random()*state.favorites.length)];
      assignToPlan(slot.dataset.key, pick.id);
    });
  });
}
function assignToPlan(key, id){
  const meal = state.recipes.find(m=>m.idMeal===id) || state.favorites.find(f=>f.id===id);
  if(!meal) return;
  state.plan[key] = { id, name: meal.strMeal||meal.name, thumb: meal.strMealThumb||meal.thumb };
  save('tt_plan', state.plan);
  renderPlanner(); updateDashboard();
  toast('Added to plan 📅');
}

// Grocery ----------------------------------------------------
function addIngredientsToGrocery(items){
  items.forEach(i=>{ if(!state.grocery.find(g=>g.name.toLowerCase()===i.toLowerCase())) state.grocery.push({name:i, done:false}); });
  save('tt_grocery', state.grocery); renderGrocery();
}
async function generateGroceryFromPlan(){
  const ids = [...new Set(Object.values(state.plan).map(v=>v.id))];
  if (!ids.length){ toast('Plan some meals first 🍱'); return; }
  toast('Building grocery list…');
  for (const id of ids){
    let meal = state.recipes.find(m=>m.idMeal===id);
    if (!meal || !meal.strInstructions){
      const r = await fetch(`${API}/lookup.php?i=${id}`).then(r=>r.json());
      meal = r.meals?.[0]; if(!meal) continue;
    }
    const ings = [];
    for(let i=1;i<=20;i++){
      const ing = meal[`strIngredient${i}`], measure = meal[`strMeasure${i}`];
      if (ing && ing.trim()) ings.push(`${measure?.trim()||''} ${ing.trim()}`.trim());
    }
    addIngredientsToGrocery(ings);
  }
  toast('Grocery list ready 🛒');
  $('#grocery').scrollIntoView({behavior:'smooth'});
}
function renderGrocery(){
  const ul = $('#groceryList');
  ul.innerHTML = state.grocery.map((g,i)=>`
    <li class="${g.done?'done':''}">
      <input type="checkbox" ${g.done?'checked':''} data-toggle="${i}"/>
      <span>${g.name}</span>
      <button data-del="${i}">✕</button>
    </li>`).join('');
  $$('[data-toggle]', ul).forEach(c=>c.onchange=()=>{ state.grocery[c.dataset.toggle].done = c.checked; save('tt_grocery',state.grocery); renderGrocery(); });
  $$('[data-del]', ul).forEach(b=>b.onclick=()=>{ state.grocery.splice(b.dataset.del,1); save('tt_grocery',state.grocery); renderGrocery(); });
}

// Dashboard --------------------------------------------------
function updateDashboard(){
  const pool = [...state.favorites, ...Object.values(state.plan)];
  let cal=0,pro=0,carb=0,fat=0,healthy=0;
  pool.forEach(item=>{
    const meal = state.recipes.find(m=>m.idMeal===item.id) || { strMeal: item.name||'', strCategory: item.category||'' };
    const n = estimateNutrition(meal);
    cal+=n.calories; pro+=n.protein; carb+=n.carbs; fat+=n.fats;
    if (!/dessert|cake|sweet/i.test(meal.strCategory||meal.strMeal||'')) healthy++;
  });
  const ratio = pool.length ? Math.round((healthy/pool.length)*100) : 0;
  $('#dCal').textContent = cal; $('#dPro').textContent = pro; $('#dCarb').textContent = carb; $('#dFat').textContent = fat;
  $('#dSaved').textContent = state.favorites.length; $('#dHealth').textContent = ratio+'%';
  const clamp = (v,max)=> Math.min(100, Math.round(v/max*100));
  $('#bCal').style.width  = clamp(cal,14000)+'%';
  $('#bPro').style.width  = clamp(pro,700)+'%';
  $('#bCarb').style.width = clamp(carb,1400)+'%';
  $('#bFat').style.width  = clamp(fat,500)+'%';
  $('#bSaved').style.width= clamp(state.favorites.length,30)+'%';
  $('#bHealth').style.width = ratio+'%';
}

// Timers -----------------------------------------------------
function startTimer(label, minutes){
  const t = { id:Date.now(), label, end: Date.now()+minutes*60000, done:false };
  state.timers.push(t); renderTimers();
}
function renderTimers(){
  const ul = $('#timers');
  ul.innerHTML = state.timers.map(t=>{
    const ms = Math.max(0, t.end - Date.now());
    const m = Math.floor(ms/60000), s = Math.floor((ms%60000)/1000);
    return `<li class="${t.done?'done':''}"><span>${t.label}</span><strong>${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}</strong><button data-tdel="${t.id}">✕</button></li>`;
  }).join('') || '<p style="color:var(--muted);text-align:center;padding:20px">No timers running.</p>';
  $$('[data-tdel]', ul).forEach(b=>b.onclick=()=>{ state.timers = state.timers.filter(t=>t.id!=b.dataset.tdel); renderTimers(); });
}
setInterval(()=>{
  let changed=false;
  state.timers.forEach(t=>{ if(!t.done && Date.now()>=t.end){ t.done=true; changed=true; toast(`⏲ ${t.label} is ready!`); } });
  if (changed || state.timers.length) renderTimers();
}, 1000);

// Theme ------------------------------------------------------
function applyTheme(){
  document.documentElement.dataset.theme = state.theme;
  $('#themeBtn').textContent = state.theme === 'dark' ? '☀️' : '🌙';
}

// Wire up ----------------------------------------------------
function init(){
  applyTheme();
  $('#yr').textContent = new Date().getFullYear();

  $('#themeBtn').onclick = ()=>{ state.theme = state.theme==='dark'?'light':'dark'; save('tt_theme', state.theme); applyTheme(); };

  $('#searchInput').addEventListener('input', e=> onSearch(e.target.value));
  $('#searchForm').addEventListener('submit', e=>{ e.preventDefault(); $('#suggestions').classList.remove('open'); document.querySelector('#discover').scrollIntoView({behavior:'smooth'}); });
  document.addEventListener('click', e=>{ if(!e.target.closest('.search')) $('#suggestions').classList.remove('open'); });

  $$('#cuisineChips .chip').forEach(c=>c.onclick=()=>{ $$('#cuisineChips .chip').forEach(x=>x.classList.remove('active')); c.classList.add('active'); state.cuisine = c.dataset.cuisine; render(); });
  $$('#dietChips .chip').forEach(c=>c.onclick=()=>{ $$('#dietChips .chip').forEach(x=>x.classList.remove('active')); c.classList.add('active'); state.diet = c.dataset.diet; render(); });

  $$('.row-nav button').forEach(b=>b.onclick=()=>{
    const row = $('#row-'+b.dataset.row); if(!row) return;
    row.scrollBy({left: b.dataset.dir*420, behavior:'smooth'});
  });

  $$('[data-close]').forEach(b=>b.onclick=closeModal);
  $$('[data-close-video]').forEach(b=>b.onclick=closeVideo);
  document.addEventListener('keydown', e=>{ if(e.key==='Escape'){ closeModal(); closeVideo(); }});

  $('#favBtn').onclick = ()=> $('#favDrawer').classList.toggle('open');
  $('#closeFav').onclick = ()=> $('#favDrawer').classList.remove('open');
  $('#timerBtn').onclick = ()=> $('#timerDrawer').classList.toggle('open');
  $('#closeTimer').onclick = ()=> $('#timerDrawer').classList.remove('open');
  $('#timerForm').onsubmit = e=>{ e.preventDefault(); startTimer($('#timerLabel').value, +$('#timerMin').value); $('#timerLabel').value=''; };

  $('#hamburger').onclick = ()=> $('#navLinks').classList.toggle('open');
  $$('#navLinks a').forEach(a=>a.onclick=()=> $('#navLinks').classList.remove('open'));

  renderPlanner();
  $('#clearPlan').onclick = ()=>{ state.plan={}; save('tt_plan',state.plan); renderPlanner(); updateDashboard(); toast('Week cleared'); };
  $('#genGrocery').onclick = generateGroceryFromPlan;

  renderGrocery();
  $('#clearGrocery').onclick = ()=>{ state.grocery=[]; save('tt_grocery',state.grocery); renderGrocery(); };
  $('#addFavToGrocery').onclick = ()=>{
    if(!state.favorites.length){ toast('No favorites yet'); return; }
    addIngredientsToGrocery(state.favorites.map(f=>f.name));
    toast('Favorites added to grocery');
  };

  updateFavUI();
  bootstrapRecipes().finally(()=>{
    setTimeout(()=> $('#loader').classList.add('gone'), 400);
  });
}

document.addEventListener('DOMContentLoaded', init);
