const $ = (q, el = document) => el.querySelector(q);
const $$ = (q, el = document) => Array.from(el.querySelectorAll(q));

const STORAGE_KEY = 'finance-app/v1';
const state = loadState() || { debts: [], extras: [], paymentsByMonth: {} };

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function loadState() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch { return null; }
}

function money(n) {
  const v = isNaN(n) ? 0 : Number(n);
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function uid() { return Math.random().toString(36).slice(2, 9); }

function nowMonthKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
}

/* Tabs */
const views = {
  expenses: $('#tab-expenses'),
  extras: $('#tab-extras'),
};
const tabBtns = {
  expenses: $('#tab-expenses-btn'),
  extras: $('#tab-extras-btn'),
};
function setTab(tab) {
  Object.values(views).forEach(v => v.classList.remove('active'));
  Object.values(tabBtns).forEach(b => b.setAttribute('aria-selected','false'));
  views[tab].classList.add('active');
  tabBtns[tab].setAttribute('aria-selected','true');
  $('#app-title').textContent = tab === 'expenses' ? 'Controle de Gastos' : 'Extras do Trabalho';
  $('#fab-add-debt').style.display = tab === 'expenses' ? 'flex' : 'none';
}
tabBtns.expenses.addEventListener('click', () => setTab('expenses'));
tabBtns.extras.addEventListener('click', () => setTab('extras'));

/* Toasts */
const toastContainer = $('#toast-container');
function toast(msg, type='') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  toastContainer.appendChild(el);
  setTimeout(()=>{ el.style.opacity='0'; el.style.transform='translateY(8px)'; }, 1800);
  setTimeout(()=> el.remove(), 2300);
}

/* Render - Expenses */
function totals() {
  const total = state.debts.reduce((a,d)=>a+Number(d.total||0),0);
  const paid = state.debts.reduce((a,d)=>a+Number(d.paid||0),0);
  const monthKey = nowMonthKey();
  const monthPaid = state.paymentsByMonth[monthKey] || 0;
  return { total, paid, monthPaid };
}

function renderSummary() {
  const t = totals();
  $('#sum-total').textContent = money(t.total);
  $('#sum-paid').textContent = money(t.paid);
  $('#sum-month').textContent = money(t.monthPaid);
}

function renderDebts() {
  const list = $('#debts-list');
  list.innerHTML = '';
  if (!state.debts.length) {
    const empty = document.createElement('div');
    empty.className = 'item';
    empty.innerHTML = '<div class="item-info"><p class="item-title">Nenhuma dívida</p><div class="item-meta"><span class="badge">Toque em + para adicionar</span></div></div>';
    list.appendChild(empty);
    return;
  }
  state.debts.forEach(d => {
    const remaining = Math.max(0, Number(d.total) - Number(d.paid||0));
    const pct = Number(d.total) > 0 ? Math.min(100, (Number(d.paid||0) / Number(d.total)) * 100) : 0;
    const item = document.createElement('div');
    item.className = 'item';
    item.innerHTML = `
      <div class="item-info">
        <p class="item-title">${d.name}</p>
        <div class="item-meta">
          <span class="badge">Total: ${money(d.total)}</span>
          <span class="badge">Pago: ${money(d.paid||0)}</span>
          <span class="badge">Restante: ${money(remaining)}</span>
        </div>
        <div class="item-progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct.toFixed(0)}" aria-label="Progresso de pagamento">
          <div class="bar" style="width:${pct}%;"></div>
        </div>
      </div>
      <div class="item-actions">
        <button class="icon-btn" aria-label="Adicionar pagamento" data-pay="${d.id}">
          <span class="material-icons-round">add_card</span>
        </button>
        <button class="icon-btn" aria-label="Editar" data-edit="${d.id}">
          <span class="material-icons-round">edit</span>
        </button>
        <button class="icon-btn" aria-label="Excluir" data-del="${d.id}">
          <span class="material-icons-round">delete</span>
        </button>
      </div>
    `;
    list.appendChild(item);
  });
}

/* Modals helpers */
function openDialog(dlg) {
  dlg.showModal();
}
function closeDialog(dlg) {
  dlg.close();
}

/* Add Debt */
const modalAddDebt = $('#modal-add-debt');
$('#fab-add-debt').addEventListener('click', ()=> openDialog(modalAddDebt));
modalAddDebt.addEventListener('click', e => { if (e.target.hasAttribute('data-close')) closeDialog(modalAddDebt); });
modalAddDebt.addEventListener('submit', e => {
  e.preventDefault();
  const name = $('#add-debt-name').value.trim();
  const total = Number($('#add-debt-total').value);
  if (!name || !(total>=0)) return;
  state.debts.push({ id: uid(), name, total, paid: 0 });
  saveState();
  renderSummary(); renderDebts();
  closeDialog(modalAddDebt);
  $('#add-debt-name').value=''; $('#add-debt-total').value='';
  toast('Dívida adicionada','success');
});

/* Edit Debt */
let editingDebtId = null;
const modalEditDebt = $('#modal-edit-debt');
$('#debts-list').addEventListener('click', e=>{
  const editId = e.target.closest('[data-edit]')?.getAttribute('data-edit');
  const payId = e.target.closest('[data-pay]')?.getAttribute('data-pay');
  const delId = e.target.closest('[data-del]')?.getAttribute('data-del');
  if (editId) {
    const d = state.debts.find(x=>x.id===editId);
    if (!d) return;
    editingDebtId = d.id;
    $('#edit-debt-name').value = d.name;
    $('#edit-debt-total').value = d.total;
    openDialog(modalEditDebt);
  } else if (payId) {
    startPayment(payId);
  } else if (delId) {
    const i = state.debts.findIndex(x=>x.id===delId); if (i<0) return;
    state.debts.splice(i,1); saveState(); renderSummary(); renderDebts(); toast('Dívida removida');
  }
});
modalEditDebt.addEventListener('click', e => { if (e.target.hasAttribute('data-close')) closeDialog(modalEditDebt); });
modalEditDebt.addEventListener('submit', e=>{
  e.preventDefault();
  const d = state.debts.find(x=>x.id===editingDebtId);
  if (!d) return;
  d.name = $('#edit-debt-name').value.trim();
  d.total = Number($('#edit-debt-total').value);
  saveState();
  renderSummary(); renderDebts();
  closeDialog(modalEditDebt);
  toast('Dívida atualizada','success');
});

/* Add Payment */
const modalAddPayment = $('#modal-add-payment');
let payingDebtId = null;
function startPayment(id){
  payingDebtId = id;
  $('#payment-amount').value = '';
  openDialog(modalAddPayment);
}
modalAddPayment.addEventListener('click', e => { if (e.target.hasAttribute('data-close')) closeDialog(modalAddPayment); });
modalAddPayment.addEventListener('submit', e=>{
  e.preventDefault();
  const amt = Number($('#payment-amount').value);
  if (!(amt>0)) return;
  const d = state.debts.find(x=>x.id===payingDebtId);
  if (!d) return;
  d.paid = Number(d.paid||0) + amt;
  const mk = nowMonthKey();
  state.paymentsByMonth[mk] = Number(state.paymentsByMonth[mk]||0) + amt;
  saveState();
  renderSummary(); renderDebts();
  closeDialog(modalAddPayment);
  toast('Pagamento adicionado','success');
});

/* Extras */
const modalAddExtra = $('#modal-add-extra');
$('#btn-open-add-extra').addEventListener('click', ()=> openDialog(modalAddExtra));
modalAddExtra.addEventListener('click', e => { if (e.target.hasAttribute('data-close')) closeDialog(modalAddExtra); });
modalAddExtra.addEventListener('submit', e=>{
  e.preventDefault();
  const name = $('#add-extra-name').value.trim();
  const unit = Number($('#add-extra-unit').value);
  if (!name || !(unit>=0)) return;
  state.extras.push({ id: uid(), name, unit, qty: 1 });
  saveState();
  renderExtras();
  closeDialog(modalAddExtra);
  $('#add-extra-name').value=''; $('#add-extra-unit').value='';
  toast('Extra adicionado','success');
});

function renderExtras(){
  const list = $('#extras-list');
  list.innerHTML = '';
  if (!state.extras.length){
    const empty = document.createElement('div');
    empty.className='item';
    empty.innerHTML='<div class="item-info"><p class="item-title">Nenhum extra</p><div class="item-meta"><span class="badge">Adicione um extra</span></div></div>';
    list.appendChild(empty);
  } else {
    state.extras.forEach(x=>{
      const total = Number(x.unit) * Number(x.qty);
      const el = document.createElement('div');
      el.className='item';
      el.innerHTML = `
        <div class="item-info">
          <p class="item-title">${x.name}</p>
          <div class="item-meta">
            <span class="badge">Unit.: ${money(x.unit)}</span>
            <span class="badge">Qtd.: x${x.qty}</span>
            <span class="badge">Total: ${money(total)}</span>
          </div>
        </div>
        <div class="item-actions">
          <button class="icon-btn" aria-label="Diminuir" data-dec="${x.id}">
            <span class="material-icons-round">remove</span>
          </button>
          <button class="icon-btn" aria-label="Aumentar" data-inc="${x.id}">
            <span class="material-icons-round">add</span>
          </button>
          <button class="icon-btn" aria-label="Remover" data-del="${x.id}">
            <span class="material-icons-round">delete</span>
          </button>
        </div>
      `;
      list.appendChild(el);
    });
  }
  const grand = state.extras.reduce((a,e)=>a + Number(e.unit)*Number(e.qty), 0);
  $('#extras-grand-total').textContent = money(grand);
}

$('#extras-list').addEventListener('click', e=>{
  const dec = e.target.closest('[data-dec]')?.getAttribute('data-dec');
  const inc = e.target.closest('[data-inc]')?.getAttribute('data-inc');
  const del = e.target.closest('[data-del]')?.getAttribute('data-del');
  if (inc){
    const item = state.extras.find(x=>x.id===inc); if (!item) return;
    item.qty += 1;
    saveState(); renderExtras();
  } else if (dec){
    const item = state.extras.find(x=>x.id===dec); if (!item) return;
    item.qty = Math.max(0, item.qty - 1);
    saveState(); renderExtras();
  } else if (del){
    const i = state.extras.findIndex(x=>x.id===del); if (i<0) return;
    state.extras.splice(i,1);
    saveState(); renderExtras();
    toast('Extra removido');
  }
});

/* Init */
function init(){
  renderSummary();
  renderDebts();
  renderExtras();
  setTab('expenses');
}
init();