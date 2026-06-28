
  const KEYS = {
    txns:    'ft_transactions',
    settings:'ft_settings',
    session: 'ft_session'
  };

  const SYMBOLS = { USD:'$', EUR:'€', GBP:'£', INR:'₹', JPY:'¥' };
  function getTxns() {
    try { return JSON.parse(localStorage.getItem(KEYS.txns)) || []; }
    catch { return []; }
  }
  function saveTxns(list) {
    localStorage.setItem(KEYS.txns, JSON.stringify(list));
  }

  function getSettings() {
    try {
      return Object.assign(
        { name:'', currency:'INR', dark:false },
        JSON.parse(localStorage.getItem(KEYS.settings))
      );
    } catch { return { name:'', currency:'INR', dark:false }; }
  }
  function saveSettings(s) {
    localStorage.setItem(KEYS.settings, JSON.stringify(s));
  }

  function getSession() {
    try { return JSON.parse(localStorage.getItem(KEYS.session)) || null; }
    catch { return null; }
  }
  function saveSession(s) { localStorage.setItem(KEYS.session, JSON.stringify(s)); }
  function clearSession()  { localStorage.removeItem(KEYS.session); }
  function fmt(amount) {
    const s   = getSettings();
    const sym = SYMBOLS[s.currency] || '₹';
    const n   = parseFloat(amount) || 0;
    return sym + n.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }
  function doLogin() {
    const nameEl = document.getElementById('ln-name');
    const passEl = document.getElementById('ln-pass');
    const name   = nameEl.value.trim();
    const pass   = passEl.value.trim();

    nameEl.classList.remove('err');
    passEl.classList.remove('err');

    let ok = true;
    if (!name) { nameEl.classList.add('err'); nameEl.focus(); ok = false; }
    if (!pass) { passEl.classList.add('err'); if (ok) passEl.focus(); ok = false; }
    if (!ok) return;

    saveSession({ loggedIn:true, name });

    const sett = getSettings();
    if (!sett.name) { sett.name = name; saveSettings(sett); }

    launchApp();
  }

  function doLogout() {
    if (!confirm('Log out?')) return;
    clearSession();
    document.getElementById('app').classList.add('hidden');
    document.getElementById('login-page').classList.remove('hidden');
    document.getElementById('ln-name').value = '';
    document.getElementById('ln-pass').value = '';
  }

  function launchApp() {
    document.getElementById('login-page').classList.add('hidden');
    document.getElementById('app').classList.remove('hidden');

    const session = getSession();
    const sett    = getSettings();

    if (sett.dark) {
      document.body.classList.add('dark');
      document.getElementById('s-dark').checked = true;
    } else {
      document.body.classList.remove('dark');
      document.getElementById('s-dark').checked = false;
    }

    document.getElementById('s-name').value     = sett.name;
    document.getElementById('s-currency').value = sett.currency;
    const uname = (session && session.name) ? session.name : sett.name;
    document.getElementById('nav-user').textContent    = uname ? '👤 ' + uname : '';
    document.getElementById('welcome-sub').textContent = uname ? 'Welcome back, ' + uname + '!' : 'Welcome back!';

    showPage('dashboard');
    masterRefresh();
  }
  function showPage(page) {
    document.getElementById('page-dashboard').classList.toggle('hidden', page !== 'dashboard');
    document.getElementById('page-settings').classList.toggle('hidden',  page !== 'settings');
    document.getElementById('tab-dash').classList.toggle('active',     page === 'dashboard');
    document.getElementById('tab-settings').classList.toggle('active', page === 'settings');
    if (page === 'dashboard') masterRefresh();
  }
  function calcTotals() {
    const txns = getTxns();
    let inc = 0, exp = 0;
    txns.forEach(t => {
      const a = parseFloat(t.amount) || 0;
      if (t.type === 'income')  inc += a;
      else                       exp += a;
    });
    return { balance: inc - exp, income: inc, expense: exp, count: txns.length };
  }

  function updateCards() {
    const t = calcTotals();
    document.getElementById('c-balance').textContent = fmt(t.balance);
    document.getElementById('c-income').textContent  = fmt(t.income);
    document.getElementById('c-expense').textContent = fmt(t.expense);
    document.getElementById('c-count').textContent   = t.count;
  }

  let activeFilter = 'all';

  function setFilter(f) {
    activeFilter = f;
    ['all','income','expense'].forEach(x => {
      document.getElementById('fp-' + x).classList.toggle('active', x === f);
    });
    renderTable();
  }

  function fmtDate(str) {
    if (!str) return '';
    const d = new Date(str + 'T00:00:00');
    return d.toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' });
  }

  function esc(s) {
    const d = document.createElement('div');
    d.textContent = s; return d.innerHTML;
  }

  function renderTable() {
    const all      = getTxns();
    const filtered = activeFilter === 'all' ? all
                   : all.filter(t => t.type === activeFilter);

    const tbody    = document.getElementById('txn-body');
    const wrap     = document.getElementById('table-wrap');
    const emptyMsg = document.getElementById('empty-msg');

    tbody.innerHTML = '';

    if (filtered.length === 0) {
      wrap.style.display    = 'none';
      emptyMsg.classList.remove('hidden');
      return;
    }

    wrap.style.display = '';
    emptyMsg.classList.add('hidden');

    const sorted = [...filtered].sort((a,b) => new Date(b.date) - new Date(a.date));

    sorted.forEach(t => {
      const isInc  = t.type === 'income';
      const sign   = isInc ? '+' : '−';
      const cls    = isInc ? 'inc' : 'exp';
      const tr     = document.createElement('tr');
      tr.innerHTML = `
        <td class="td-date">${fmtDate(t.date)}</td>
        <td class="td-desc">${esc(t.description)}</td>
        <td class="td-cat"><span>${esc(t.category)}</span></td>
        <td class="td-amount ${cls}">${sign}${fmt(t.amount)}</td>
        <td><button class="td-del-btn" onclick="deleteTxn('${t.id}')" title="Delete">🗑</button></td>
      `;
      tbody.appendChild(tr);
    });
  }

  let chartInst = null;

  function renderChart() {
    const ctx   = document.getElementById('chart-canvas').getContext('2d');
    const txns  = getTxns();
    const isDark = document.body.classList.contains('dark');
    const gridC  = isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)';
    const textC  = isDark ? '#475569' : '#94a3b8';

    if (chartInst) { chartInst.destroy(); chartInst = null; }

    if (txns.length === 0) {
      chartInst = new Chart(ctx, {
        type: 'bar',
        data: {
          labels: ['No data'],
          datasets: [
            { label:'Income',  data:[0], backgroundColor:'rgba(22,163,74,0.7)', borderRadius:6, borderSkipped:false },
            { label:'Expense', data:[0], backgroundColor:'rgba(220,38,38,0.7)', borderRadius:6, borderSkipped:false }
          ]
        },
        options: chartOpts(gridC, textC)
      });
      return;
    }

    const map = {};
    txns.forEach(t => {
      if (!map[t.date]) map[t.date] = { income:0, expense:0 };
      const a = parseFloat(t.amount) || 0;
      if (t.type === 'income') map[t.date].income  += a;
      else                      map[t.date].expense += a;
    });

    const dates  = Object.keys(map).sort();
    const labels = dates.map(fmtDate);
    const incD   = dates.map(d => map[d].income);
    const expD   = dates.map(d => map[d].expense);

    chartInst = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [
          { label:'Income',  data:incD, backgroundColor:'rgba(22,163,74,0.75)',  borderRadius:6, borderSkipped:false },
          { label:'Expense', data:expD, backgroundColor:'rgba(220,38,38,0.75)',  borderRadius:6, borderSkipped:false }
        ]
      },
      options: chartOpts(gridC, textC)
    });
  }

  function chartOpts(gridC, textC) {
    return {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: { label: ctx => ' ' + ctx.dataset.label + ': ' + fmt(ctx.raw) }
        }
      },
      scales: {
        x: {
          grid:  { color: gridC },
          ticks: { color: textC, font: { family:'Inter', size:11 } }
        },
        y: {
          grid:  { color: gridC },
          ticks: {
            color: textC,
            font:  { family:'Inter', size:11 },
            callback: v => fmt(v)
          }
        }
      }
    };
  }
  function masterRefresh() {
    updateCards();
    renderTable();
    renderChart();
  }
  let selType = 'income';

  function openModal() {
    document.getElementById('m-desc').value  = '';
    document.getElementById('m-amt').value   = '';
    document.getElementById('m-date').value  = todayStr();
    document.getElementById('m-cat').value   = '';
    pickType('income');
    clearModalErrors();
    document.getElementById('modal-bg').classList.remove('hidden');
    setTimeout(() => document.getElementById('m-desc').focus(), 60);
  }

  function closeModal() {
    document.getElementById('modal-bg').classList.add('hidden');
  }

  function bgClick(e) {
    if (e.target === document.getElementById('modal-bg')) closeModal();
  }

  function todayStr() {
    return new Date().toISOString().split('T')[0];
  }

  function pickType(t) {
    selType = t;
    document.getElementById('t-income').className  = 'type-opt' + (t === 'income'  ? ' sel-income'  : '');
    document.getElementById('t-expense').className = 'type-opt' + (t === 'expense' ? ' sel-expense' : '');
  }

  function clearModalErrors() {
    ['desc','amt','date','cat'].forEach(k => {
      document.getElementById('e-' + k).classList.add('hidden');
      const el = document.getElementById('m-' + k);
      if (el) el.classList.remove('err');
    });
  }

  function showFieldErr(k) {
    document.getElementById('e-' + k).classList.remove('hidden');
    const el = document.getElementById('m-' + k);
    if (el) el.classList.add('err');
  }

  function addTxn() {
    clearModalErrors();
    const desc = document.getElementById('m-desc').value.trim();
    const amtR = document.getElementById('m-amt').value.trim();
    const date = document.getElementById('m-date').value;
    const cat  = document.getElementById('m-cat').value;
    const amt  = parseFloat(amtR);
    let ok = true;

    if (!desc)              { showFieldErr('desc'); ok = false; }
    if (!amtR || isNaN(amt) || amt <= 0) { showFieldErr('amt');  ok = false; }
    if (!date)              { showFieldErr('date'); ok = false; }
    if (!cat)               { showFieldErr('cat');  ok = false; }
    if (!ok) return;

    const txn = { id: Date.now().toString(), type:selType, description:desc, amount:amt, date, category:cat };
    const list = getTxns();
    list.push(txn);
    saveTxns(list);

    closeModal();
    masterRefresh();
  }
  function deleteTxn(id) {
    if (!confirm('Delete this transaction?')) return;
    saveTxns(getTxns().filter(t => t.id !== id));
    masterRefresh();
  }

  function saveProfile() {
    const name = document.getElementById('s-name').value.trim();
    const sett = getSettings();
    sett.name  = name;
    saveSettings(sett);

    document.getElementById('nav-user').textContent    = name ? '👤 ' + name : '';
    document.getElementById('welcome-sub').textContent = name ? 'Welcome back, ' + name + '!' : 'Welcome back!';

    const ok = document.getElementById('profile-ok');
    ok.classList.remove('hidden');
    setTimeout(() => ok.classList.add('hidden'), 2200);
  }

  function changeCurrency() {
    const sett     = getSettings();
    sett.currency  = document.getElementById('s-currency').value;
    saveSettings(sett);
    masterRefresh();
  }

  function toggleDark() {
    const on   = document.getElementById('s-dark').checked;
    document.body.classList.toggle('dark', on);
    const sett = getSettings();
    sett.dark  = on;
    saveSettings(sett);
    masterRefresh(); // Redraw chart with updated colors
  }

  function resetAll() {
    if (!confirm('⚠️ Delete ALL transactions and reset settings? This cannot be undone.')) return;
    if (!confirm('Last chance — are you sure?')) return;
    localStorage.removeItem(KEYS.txns);
    const sett = getSettings();
    sett.name = ''; sett.currency = 'INR';
    saveSettings(sett);
    document.getElementById('s-name').value     = '';
    document.getElementById('s-currency').value = 'INR';
    masterRefresh();
    alert('✅ All data has been reset.');
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeModal();
  });
  window.addEventListener('load', () => {
    document.getElementById('ln-name').addEventListener('keydown', e => {
      if (e.key === 'Enter') document.getElementById('ln-pass').focus();
    });
    document.getElementById('ln-pass').addEventListener('keydown', e => {
      if (e.key === 'Enter') doLogin();
    });
    const session = getSession();
    if (session && session.loggedIn) {
      launchApp();
    }
  });