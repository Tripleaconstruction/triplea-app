// =====================================================================
// Triple A Construction — Quotes & Invoices App
// =====================================================================

const SUPABASE_URL = "https://wbodlaqoalepzkyyhemt.supabase.co";
const SUPABASE_KEY = "sb_publishable_Y1_ac-YMzf1JM1elef7WpA_vlJa0Hhj";
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const BUSINESS = {
  name: "Triple A Construction",
  email: "info@tripleaconstruction.co.uk",
  phone: "07711205447",
  website: "tripleaconstruction.co.uk",
  payeeName: "A. Smith Builders",
  sortCode: "20-29-63",
  accountNumber: "33144194",
  cashDiscountRate: 0.05, // 5% discount for cash payments
};

let currentUser = null;
let cache = { customers: [], quotes: [], invoices: [], jobs: [] };

// ---------------------------------------------------------------------
// AUTH
// ---------------------------------------------------------------------
async function handleLogin() {
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  const errEl = document.getElementById('loginError');
  errEl.textContent = "";

  if (!email || !password) {
    errEl.textContent = "Enter your email and password.";
    return;
  }

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    errEl.textContent = "Sign in failed: " + error.message;
    return;
  }
  currentUser = data.user;
  await bootApp();
}

function showSignIn() {
  document.getElementById('signInForm').style.display = 'block';
  document.getElementById('forgotForm').style.display = 'none';
  document.getElementById('recoveryForm').style.display = 'none';
  document.getElementById('loginSubtitle').textContent = 'Quotes & Invoices — sign in';
}

function showForgotPassword() {
  document.getElementById('signInForm').style.display = 'none';
  document.getElementById('forgotForm').style.display = 'block';
  document.getElementById('recoveryForm').style.display = 'none';
  document.getElementById('loginSubtitle').textContent = 'Reset your password';
}

function showRecoveryForm() {
  document.getElementById('signInForm').style.display = 'none';
  document.getElementById('forgotForm').style.display = 'none';
  document.getElementById('recoveryForm').style.display = 'block';
  document.getElementById('loginSubtitle').textContent = 'Choose a new password';
}

async function handleSendReset() {
  const email = document.getElementById('forgotEmail').value.trim();
  const errEl = document.getElementById('forgotError');
  errEl.style.color = '';
  errEl.textContent = "";
  if (!email) { errEl.textContent = "Enter your email."; return; }

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin + window.location.pathname,
  });
  if (error) {
    errEl.textContent = "Error: " + error.message;
    return;
  }
  errEl.style.color = 'var(--green)';
  errEl.textContent = "Reset link sent — check your email and click the link.";
}

async function handleSetNewPassword() {
  const pw1 = document.getElementById('newPassword').value;
  const pw2 = document.getElementById('newPasswordConfirm').value;
  const errEl = document.getElementById('recoveryError');
  errEl.textContent = "";

  if (!pw1 || pw1.length < 6) { errEl.textContent = "Password must be at least 6 characters."; return; }
  if (pw1 !== pw2) { errEl.textContent = "Passwords don't match."; return; }

  const { error } = await supabase.auth.updateUser({ password: pw1 });
  if (error) {
    errEl.textContent = "Error: " + error.message;
    return;
  }
  showToast('Password updated — signing you in...');
  // clear the recovery params from the URL so a refresh doesn't re-trigger this
  window.history.replaceState({}, document.title, window.location.pathname);
  const { data } = await supabase.auth.getSession();
  if (data.session) {
    currentUser = data.session.user;
    await bootApp();
  } else {
    showSignIn();
  }
}

async function handleLogout() {
  await supabase.auth.signOut();
  currentUser = null;
  document.getElementById('app').classList.remove('ready');
  document.getElementById('loginScreen').style.display = 'flex';
}

async function checkExistingSession() {
  const { data } = await supabase.auth.getSession();
  if (data.session) {
    currentUser = data.session.user;
    await bootApp();
  }
}

// Detect password-recovery redirects (user clicked a reset link from email).
// Supabase fires this event once it parses the recovery token from the URL.
supabase.auth.onAuthStateChange((event, session) => {
  if (event === 'PASSWORD_RECOVERY') {
    showRecoveryForm();
  }
});

async function bootApp() {
  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('app').classList.add('ready');
  await loadAllData();
  renderDashboard();
  renderCustomers();
  renderQuotes();
  renderInvoices();
  renderJobs();
}

// ---------------------------------------------------------------------
// NAVIGATION
// ---------------------------------------------------------------------
document.getElementById('mainNav').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-page]');
  if (!btn) return;
  document.querySelectorAll('#mainNav button').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById('page-' + btn.dataset.page).classList.add('active');
});

// ---------------------------------------------------------------------
// UTILITIES
// ---------------------------------------------------------------------
function money(n) {
  return '£' + Number(n || 0).toFixed(2);
}

function formatDate(d) {
  if (!d) return '—';
  const date = new Date(d);
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function todayISO() {
  return new Date().toISOString().split('T')[0];
}

function uid() {
  return 'id-' + Math.random().toString(36).slice(2, 10);
}

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2600);
}

function closeModal() {
  document.getElementById('modalOverlay').classList.remove('show');
  document.getElementById('modalContent').innerHTML = '';
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str).replace(/[&<>"']/g, (m) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

function statusLabel(s) {
  return (s || '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function nextNumber(prefix, list, field) {
  const year = new Date().getFullYear();
  const existing = list
    .map(x => x[field])
    .filter(n => n && n.startsWith(prefix + '-' + year))
    .map(n => parseInt(n.split('-').pop(), 10))
    .filter(n => !isNaN(n));
  const next = existing.length ? Math.max(...existing) + 1 : 1;
  return `${prefix}-${year}-${String(next).padStart(3, '0')}`;
}

function customerName(id) {
  const c = cache.customers.find(c => c.id === id);
  return c ? c.name : 'Unknown customer';
}

// =====================================================================
// DATA LAYER
// =====================================================================
async function loadAllData() {
  const [customers, quotes, invoices, jobs] = await Promise.all([
    supabase.from('customers').select('*').order('name'),
    supabase.from('quotes').select('*').order('created_at', { ascending: false }),
    supabase.from('invoices').select('*').order('created_at', { ascending: false }),
    supabase.from('jobs').select('*').order('created_at', { ascending: false }),
  ]);

  if (customers.error) showToast('Error loading customers: ' + customers.error.message);
  if (quotes.error) showToast('Error loading quotes: ' + quotes.error.message);
  if (invoices.error) showToast('Error loading invoices: ' + invoices.error.message);
  if (jobs.error) showToast('Error loading jobs: ' + jobs.error.message);

  cache.customers = customers.data || [];
  cache.quotes = quotes.data || [];
  cache.invoices = invoices.data || [];
  cache.jobs = jobs.data || [];
}

async function saveCustomer(customer) {
  if (customer.id) {
    const { error } = await supabase.from('customers').update(customer).eq('id', customer.id);
    if (error) throw error;
  } else {
    delete customer.id;
    const { error } = await supabase.from('customers').insert(customer);
    if (error) throw error;
  }
}

async function deleteCustomer(id) {
  const hasQuotes = cache.quotes.some(q => q.customer_id === id);
  const hasInvoices = cache.invoices.some(i => i.customer_id === id);
  const hasJobs = cache.jobs.some(j => j.customer_id === id);
  if (hasQuotes || hasInvoices || hasJobs) {
    showToast('Cannot delete — this customer has linked quotes, invoices, or jobs.');
    return false;
  }
  const { error } = await supabase.from('customers').delete().eq('id', id);
  if (error) { showToast('Delete failed: ' + error.message); return false; }
  return true;
}

async function saveQuote(quote) {
  if (quote.id) {
    const { error } = await supabase.from('quotes').update(quote).eq('id', quote.id);
    if (error) throw error;
    return quote.id;
  } else {
    delete quote.id;
    const { data, error } = await supabase.from('quotes').insert(quote).select().single();
    if (error) throw error;
    return data.id;
  }
}

async function saveInvoice(invoice) {
  if (invoice.id) {
    const { error } = await supabase.from('invoices').update(invoice).eq('id', invoice.id);
    if (error) throw error;
    return invoice.id;
  } else {
    delete invoice.id;
    const { data, error } = await supabase.from('invoices').insert(invoice).select().single();
    if (error) throw error;
    return data.id;
  }
}

async function saveJob(job) {
  if (job.id) {
    const { error } = await supabase.from('jobs').update(job).eq('id', job.id);
    if (error) throw error;
    return job.id;
  } else {
    delete job.id;
    const { data, error } = await supabase.from('jobs').insert(job).select().single();
    if (error) throw error;
    return data.id;
  }
}

// When a quote is marked "accepted", auto-create a linked job
async function handleQuoteAccepted(quote) {
  const existingJob = cache.jobs.find(j => j.quote_id === quote.id);
  if (existingJob) return;
  await saveJob({
    customer_id: quote.customer_id,
    quote_id: quote.id,
    job_description: quote.job_description,
    job_address: quote.job_address,
    status: 'open',
  });
  showToast('Job created from accepted quote');
}

// When a job is marked "done" and has a linked invoice marked paid, nothing extra needed —
// invoice payment is tracked independently. But if job is marked done and there's no invoice yet,
// prompt happens in UI layer.

// =====================================================================
// DASHBOARD
// =====================================================================
function renderDashboard() {
  const now = new Date();
  const thisMonth = now.getMonth();
  const thisYear = now.getFullYear();
  const lastMonthDate = new Date(thisYear, thisMonth - 1, 1);
  const lastMonth = lastMonthDate.getMonth();
  const lastMonthYear = lastMonthDate.getFullYear();

  const paidInvoices = cache.invoices.filter(i => i.status === 'paid' || (i.amount_paid > 0));

  const sumForMonth = (m, y) => paidInvoices
    .filter(i => {
      const d = new Date(i.paid_date || i.updated_at || i.created_at);
      return d.getMonth() === m && d.getFullYear() === y;
    })
    .reduce((sum, i) => sum + Number(i.amount_paid || i.total || 0), 0);

  const earnedThisMonth = sumForMonth(thisMonth, thisYear);
  const earnedLastMonth = sumForMonth(lastMonth, lastMonthYear);
  const delta = earnedLastMonth > 0 ? ((earnedThisMonth - earnedLastMonth) / earnedLastMonth * 100) : (earnedThisMonth > 0 ? 100 : 0);

  const outstanding = cache.invoices
    .filter(i => i.status !== 'paid')
    .reduce((sum, i) => sum + (Number(i.total || 0) - Number(i.amount_paid || 0)), 0);

  const openJobsCount = cache.jobs.filter(j => j.status !== 'done').length;
  const overdueInvoices = cache.invoices.filter(i => {
    if (i.status === 'paid' || !i.due_date) return false;
    return new Date(i.due_date) < now;
  });

  document.getElementById('statRow').innerHTML = `
    <div class="stat-card">
      <div class="label">Earned this month</div>
      <div class="value gold">${money(earnedThisMonth)}</div>
      <div class="delta ${delta >= 0 ? 'up' : 'down'}">${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta).toFixed(0)}% vs last month</div>
    </div>
    <div class="stat-card">
      <div class="label">Outstanding</div>
      <div class="value">${money(outstanding)}</div>
      <div class="delta">${overdueInvoices.length} overdue</div>
    </div>
    <div class="stat-card">
      <div class="label">Open jobs</div>
      <div class="value">${openJobsCount}</div>
    </div>
    <div class="stat-card">
      <div class="label">Total customers</div>
      <div class="value">${cache.customers.length}</div>
    </div>
  `;

  const openJobs = cache.jobs.filter(j => j.status !== 'done').slice(0, 6);
  document.getElementById('dashboardJobs').innerHTML = openJobs.length ? `
    <table><thead><tr><th>Customer</th><th>Job</th><th>Status</th><th>Target date</th></tr></thead>
    <tbody>${openJobs.map(j => `
      <tr class="clickable" onclick="openJobModal('${j.id}')">
        <td>${escapeHtml(customerName(j.customer_id))}</td>
        <td>${escapeHtml(j.job_description || '—')}</td>
        <td><span class="badge badge-${j.status}">${statusLabel(j.status)}</span></td>
        <td>${j.target_date ? formatDate(j.target_date) + (new Date(j.target_date) < new Date() ? ' ⚠️' : '') : '—'}</td>
      </tr>`).join('')}</tbody></table>
  ` : `<div class="empty-state"><div class="big">No open jobs right now.</div></div>`;

  const outstandingList = cache.invoices.filter(i => i.status !== 'paid').slice(0, 6);
  document.getElementById('dashboardOutstanding').innerHTML = outstandingList.length ? `
    <table><thead><tr><th>Invoice #</th><th>Customer</th><th>Total</th><th>Status</th><th>Due</th></tr></thead>
    <tbody>${outstandingList.map(i => `
      <tr class="clickable" onclick="openInvoiceModal('${i.id}')">
        <td>${escapeHtml(i.invoice_number)}</td>
        <td>${escapeHtml(customerName(i.customer_id))}</td>
        <td>${money(i.total)}</td>
        <td><span class="badge badge-${i.status}">${statusLabel(i.status)}</span></td>
        <td>${formatDate(i.due_date)}</td>
      </tr>`).join('')}</tbody></table>
  ` : `<div class="empty-state"><div class="big">Nothing outstanding. Nice.</div></div>`;
}

// =====================================================================
// CUSTOMERS
// =====================================================================
function renderCustomers() {
  const search = (document.getElementById('customerSearch').value || '').toLowerCase();
  const list = cache.customers.filter(c =>
    !search ||
    (c.name || '').toLowerCase().includes(search) ||
    (c.phone || '').toLowerCase().includes(search) ||
    (c.address || '').toLowerCase().includes(search)
  );

  const el = document.getElementById('customerList');
  if (!list.length) {
    el.innerHTML = `<div class="empty-state"><div class="big">No customers yet.</div>Add your first customer to get started.</div>`;
    return;
  }

  el.innerHTML = list.map(c => {
    const quoteCount = cache.quotes.filter(q => q.customer_id === c.id).length;
    const invoiceCount = cache.invoices.filter(i => i.customer_id === c.id).length;
    return `
      <div class="card" onclick="openCustomerModal('${c.id}')">
        <div class="card-title">${escapeHtml(c.name)}</div>
        <div class="card-sub">${escapeHtml(c.address || 'No address on file')}</div>
        <div class="card-row"><span>${escapeHtml(c.phone || '—')}</span><span>${quoteCount} quotes · ${invoiceCount} invoices</span></div>
      </div>`;
  }).join('');
}

document.getElementById('customerSearch').addEventListener('input', renderCustomers);

function openCustomerModal(id) {
  const customer = id ? cache.customers.find(c => c.id === id) : null;
  document.getElementById('modalContent').innerHTML = `
    <div class="modal-header">
      <h2>${customer ? 'Edit customer' : 'New customer'}</h2>
      <button class="modal-close" onclick="closeModal()">✕</button>
    </div>
    <div class="form-row"><label>Full name *</label><input id="custName" value="${escapeHtml(customer?.name || '')}"></div>
    <div class="form-cols">
      <div class="form-row"><label>Phone *</label><input id="custPhone" value="${escapeHtml(customer?.phone || '')}"></div>
      <div class="form-row"><label>Email</label><input id="custEmail" value="${escapeHtml(customer?.email || '')}"></div>
    </div>
    <div class="form-row"><label>Address *</label><input id="custAddress" value="${escapeHtml(customer?.address || '')}"></div>
    <div class="form-row"><label>Notes</label><textarea id="custNotes">${escapeHtml(customer?.notes || '')}</textarea></div>
    <div class="modal-actions">
      ${customer ? `<button class="btn btn-danger" onclick="handleDeleteCustomer('${customer.id}')">Delete</button>` : ''}
      <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
      <button class="btn btn-gold" onclick="handleSaveCustomer(${customer ? `'${customer.id}'` : 'null'})">Save</button>
    </div>
  `;
  document.getElementById('modalOverlay').classList.add('show');
}

async function handleSaveCustomer(id) {
  const name = document.getElementById('custName').value.trim();
  const phone = document.getElementById('custPhone').value.trim();
  const address = document.getElementById('custAddress').value.trim();
  const email = document.getElementById('custEmail').value.trim();
  const notes = document.getElementById('custNotes').value.trim();

  if (!name || !phone || !address) {
    showToast('Name, phone, and address are required.');
    return;
  }

  // duplicate guard: same name + phone
  const dup = cache.customers.find(c =>
    c.id !== id &&
    c.name.toLowerCase() === name.toLowerCase() &&
    c.phone === phone
  );
  if (dup) {
    showToast('A customer with this name and phone already exists.');
    return;
  }

  try {
    await saveCustomer({ id, name, phone, address, email, notes });
    await loadAllData();
    renderCustomers();
    renderDashboard();
    closeModal();
    showToast('Customer saved.');
  } catch (e) {
    showToast('Error: ' + e.message);
  }
}

async function handleDeleteCustomer(id) {
  if (!confirm('Delete this customer? This cannot be undone.')) return;
  const ok = await deleteCustomer(id);
  if (ok) {
    await loadAllData();
    renderCustomers();
    renderDashboard();
    closeModal();
    showToast('Customer deleted.');
  }
}

// =====================================================================
// QUOTES
// =====================================================================
function renderQuotes() {
  const search = (document.getElementById('quoteSearch').value || '').toLowerCase();
  const statusFilter = document.getElementById('quoteStatusFilter').value;

  let list = cache.quotes.filter(q => {
    const matchesSearch = !search ||
      (q.quote_number || '').toLowerCase().includes(search) ||
      customerName(q.customer_id).toLowerCase().includes(search) ||
      (q.job_address || '').toLowerCase().includes(search);
    const matchesStatus = !statusFilter || q.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const el = document.getElementById('quoteList');
  if (!list.length) {
    el.innerHTML = `<div class="empty-state"><div class="big">No quotes found.</div></div>`;
    return;
  }

  el.innerHTML = `
    <table><thead><tr>
      <th>Quote #</th><th>Customer</th><th>Job address</th><th>Total</th><th>Status</th><th>Date</th>
    </tr></thead><tbody>
      ${list.map(q => `
        <tr class="clickable" onclick="openQuoteModal('${q.id}')">
          <td>${escapeHtml(q.quote_number)}</td>
          <td>${escapeHtml(customerName(q.customer_id))}</td>
          <td>${escapeHtml(q.job_address || '—')}</td>
          <td>${money(q.total)}</td>
          <td><span class="badge badge-${q.status}">${statusLabel(q.status)}</span></td>
          <td>${formatDate(q.created_at)}</td>
        </tr>`).join('')}
    </tbody></table>
  `;
}

document.getElementById('quoteSearch').addEventListener('input', renderQuotes);
document.getElementById('quoteStatusFilter').addEventListener('change', renderQuotes);

let currentLineItems = [];

function lineItemsTotal(items) {
  return items.reduce((sum, it) => sum + (Number(it.qty || 0) * Number(it.unit_price || 0)), 0);
}

function renderLineItemsEditor() {
  const el = document.getElementById('lineItemsContainer');
  el.innerHTML = currentLineItems.map((it, idx) => `
    <div class="line-item-row">
      <input placeholder="Description" value="${escapeHtml(it.description)}" oninput="updateLineItem(${idx},'description',this.value)">
      <input type="number" placeholder="Qty" value="${it.qty}" oninput="updateLineItem(${idx},'qty',this.value)">
      <input type="number" placeholder="Unit £" value="${it.unit_price}" oninput="updateLineItem(${idx},'unit_price',this.value)">
      <div class="lineTotal">${money(it.qty * it.unit_price)}</div>
      <button class="removeLine" onclick="removeLineItem(${idx})">✕</button>
    </div>
  `).join('') || `<div style="padding:14px;color:var(--grey);font-size:13px;">No line items yet — add one below.</div>`;
  updateTotalsDisplay();
}

function addLineItem() {
  currentLineItems.push({ description: '', qty: 1, unit_price: 0 });
  renderLineItemsEditor();
}

function updateLineItem(idx, field, value) {
  if (field === 'qty' || field === 'unit_price') value = parseFloat(value) || 0;
  currentLineItems[idx][field] = value;
  renderLineItemsEditor();
}

function removeLineItem(idx) {
  currentLineItems.splice(idx, 1);
  renderLineItemsEditor();
}

function updateTotalsDisplay() {
  const subtotal = lineItemsTotal(currentLineItems);
  const vatRate = parseFloat(document.getElementById('docVatRate')?.value || 0);
  const vatAmount = subtotal * (vatRate / 100);
  const total = subtotal + vatAmount;
  const totalsEl = document.getElementById('totalsDisplay');
  if (totalsEl) {
    totalsEl.innerHTML = `
      <div class="total-line"><span>Subtotal</span><span>${money(subtotal)}</span></div>
      <div class="total-line"><span>VAT (${vatRate}%)</span><span>${money(vatAmount)}</span></div>
      <div class="total-line grand"><span>Total</span><span>${money(total)}</span></div>
    `;
  }
  return { subtotal, vatRate, vatAmount, total };
}

function customerOptions(selectedId) {
  if (!cache.customers.length) return `<option value="">No customers yet — add one first</option>`;
  return cache.customers.map(c =>
    `<option value="${c.id}" ${c.id === selectedId ? 'selected' : ''}>${escapeHtml(c.name)}</option>`
  ).join('');
}

function openQuoteModal(id) {
  const quote = id ? cache.quotes.find(q => q.id === id) : null;
  currentLineItems = quote ? JSON.parse(JSON.stringify(quote.line_items || [])) : [{ description: '', qty: 1, unit_price: 0 }];

  document.getElementById('modalContent').innerHTML = `
    <div class="modal-header">
      <h2>${quote ? 'Edit quote ' + escapeHtml(quote.quote_number) : 'New quote'}</h2>
      <button class="modal-close" onclick="closeModal()">✕</button>
    </div>
    <div class="form-row"><label>Customer *</label><select id="quoteCustomer">${customerOptions(quote?.customer_id)}</select></div>
    <div class="form-row"><label>Job address</label><input id="quoteJobAddress" value="${escapeHtml(quote?.job_address || '')}"></div>
    <div class="form-row"><label>Job description</label><textarea id="quoteJobDesc">${escapeHtml(quote?.job_description || '')}</textarea></div>

    <label style="font-size:13px;font-weight:600;margin-bottom:6px;display:block;">Line items</label>
    <div class="line-items" id="lineItemsContainer"></div>
    <button class="btn btn-outline btn-sm" onclick="addLineItem()">+ Add line item</button>

    <div class="form-cols" style="margin-top:16px;">
      <div class="form-row"><label>VAT rate (%)</label><input type="number" id="docVatRate" value="${quote?.vat_rate || 0}" oninput="updateTotalsDisplay()"></div>
      <div class="form-row"><label>Status</label>
        <select id="quoteStatus">
          <option value="draft" ${quote?.status === 'draft' ? 'selected' : ''}>Draft</option>
          <option value="sent" ${quote?.status === 'sent' ? 'selected' : ''}>Sent</option>
          <option value="accepted" ${quote?.status === 'accepted' ? 'selected' : ''}>Accepted</option>
          <option value="declined" ${quote?.status === 'declined' ? 'selected' : ''}>Declined</option>
        </select>
      </div>
    </div>
    <div class="totals-box" id="totalsDisplay"></div>
    <div class="form-row" style="margin-top:10px;"><label>Notes</label><textarea id="quoteNotes">${escapeHtml(quote?.notes || '')}</textarea></div>

    <div class="modal-actions">
      ${quote ? `<button class="btn btn-outline" onclick="downloadQuotePdf('${quote.id}')">Download PDF</button>` : ''}
      <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
      <button class="btn btn-gold" onclick="handleSaveQuote(${quote ? `'${quote.id}'` : 'null'})">Save quote</button>
    </div>
  `;
  renderLineItemsEditor();
  document.getElementById('modalOverlay').classList.add('show');
}

async function handleSaveQuote(id) {
  const customer_id = document.getElementById('quoteCustomer').value;
  const job_address = document.getElementById('quoteJobAddress').value.trim();
  const job_description = document.getElementById('quoteJobDesc').value.trim();
  const status = document.getElementById('quoteStatus').value;
  const notes = document.getElementById('quoteNotes').value.trim();

  if (!customer_id) { showToast('Select a customer.'); return; }
  const validItems = currentLineItems.filter(it => it.description.trim());
  if (!validItems.length) { showToast('Add at least one line item.'); return; }

  const { subtotal, vatRate, vatAmount, total } = updateTotalsDisplay();
  const existing = id ? cache.quotes.find(q => q.id === id) : null;
  const wasAccepted = existing?.status === 'accepted';

  const quote_number = existing ? existing.quote_number : nextNumber('Q', cache.quotes, 'quote_number');

  const payload = {
    id, quote_number, customer_id, job_address, job_description,
    line_items: validItems, subtotal, vat_rate: vatRate, vat_amount: vatAmount, total,
    status, notes,
  };

  try {
    const savedId = await saveQuote(payload);
    await loadAllData();
    const savedQuote = cache.quotes.find(q => q.id === savedId);
    if (status === 'accepted' && !wasAccepted) {
      await handleQuoteAccepted(savedQuote);
      await loadAllData();
    }
    renderQuotes();
    renderJobs();
    renderDashboard();
    closeModal();
    showToast('Quote saved.');
  } catch (e) {
    showToast('Error: ' + e.message);
  }
}

// =====================================================================
// INVOICES
// =====================================================================
function renderInvoices() {
  const search = (document.getElementById('invoiceSearch').value || '').toLowerCase();
  const statusFilter = document.getElementById('invoiceStatusFilter').value;

  let list = cache.invoices.filter(i => {
    const matchesSearch = !search ||
      (i.invoice_number || '').toLowerCase().includes(search) ||
      customerName(i.customer_id).toLowerCase().includes(search) ||
      (i.job_address || '').toLowerCase().includes(search);
    const matchesStatus = !statusFilter || i.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const el = document.getElementById('invoiceList');
  if (!list.length) {
    el.innerHTML = `<div class="empty-state"><div class="big">No invoices found.</div></div>`;
    return;
  }

  el.innerHTML = `
    <table><thead><tr>
      <th>Invoice #</th><th>Customer</th><th>Total</th><th>Paid</th><th>Status</th><th>Due</th>
    </tr></thead><tbody>
      ${list.map(i => `
        <tr class="clickable" onclick="openInvoiceModal('${i.id}')">
          <td>${escapeHtml(i.invoice_number)}</td>
          <td>${escapeHtml(customerName(i.customer_id))}</td>
          <td>${money(i.total)}</td>
          <td>${money(i.amount_paid)}</td>
          <td><span class="badge badge-${i.status}">${statusLabel(i.status)}</span></td>
          <td>${formatDate(i.due_date)}</td>
        </tr>`).join('')}
    </tbody></table>
  `;
}

document.getElementById('invoiceSearch').addEventListener('input', renderInvoices);
document.getElementById('invoiceStatusFilter').addEventListener('change', renderInvoices);

function quoteOptionsForCustomer() {
  const accepted = cache.quotes.filter(q => q.status === 'accepted');
  if (!accepted.length) return `<option value="">No accepted quotes — fill in manually</option>`;
  return `<option value="">— Start blank —</option>` + accepted.map(q =>
    `<option value="${q.id}">${escapeHtml(q.quote_number)} — ${escapeHtml(customerName(q.customer_id))} (${money(q.total)})</option>`
  ).join('');
}

function openInvoiceModal(id, fromQuoteId) {
  const invoice = id ? cache.invoices.find(i => i.id === id) : null;
  const sourceQuote = fromQuoteId ? cache.quotes.find(q => q.id === fromQuoteId) : null;

  currentLineItems = invoice
    ? JSON.parse(JSON.stringify(invoice.line_items || []))
    : sourceQuote
      ? JSON.parse(JSON.stringify(sourceQuote.line_items || []))
      : [{ description: '', qty: 1, unit_price: 0 }];

  document.getElementById('modalContent').innerHTML = `
    <div class="modal-header">
      <h2>${invoice ? 'Edit invoice ' + escapeHtml(invoice.invoice_number) : 'New invoice'}</h2>
      <button class="modal-close" onclick="closeModal()">✕</button>
    </div>
    ${!invoice ? `
      <div class="form-row"><label>Create from accepted quote (optional)</label>
        <select id="invoiceFromQuote" onchange="handleQuoteSelectedForInvoice(this.value)">
          ${quoteOptionsForCustomer()}
        </select>
      </div>` : ''}
    <div class="form-row"><label>Customer *</label><select id="invoiceCustomer">${customerOptions(invoice?.customer_id || sourceQuote?.customer_id)}</select></div>
    <div class="form-row"><label>Job address</label><input id="invoiceJobAddress" value="${escapeHtml(invoice?.job_address || sourceQuote?.job_address || '')}"></div>
    <div class="form-row"><label>Job description</label><textarea id="invoiceJobDesc">${escapeHtml(invoice?.job_description || sourceQuote?.job_description || '')}</textarea></div>

    <label style="font-size:13px;font-weight:600;margin-bottom:6px;display:block;">Line items</label>
    <div class="line-items" id="lineItemsContainer"></div>
    <button class="btn btn-outline btn-sm" onclick="addLineItem()">+ Add line item</button>

    <div class="form-cols" style="margin-top:16px;">
      <div class="form-row"><label>VAT rate (%)</label><input type="number" id="docVatRate" value="${invoice?.vat_rate ?? sourceQuote?.vat_rate ?? 0}" oninput="updateTotalsDisplay()"></div>
      <div class="form-row"><label>Due date</label><input type="date" id="invoiceDueDate" value="${invoice?.due_date || ''}"></div>
    </div>

    <div class="form-cols">
      <div class="form-row"><label>Payment method</label>
        <select id="invoicePaymentMethod" onchange="updateTotalsDisplay()">
          <option value="">Not yet specified</option>
          <option value="cash" ${invoice?.payment_method === 'cash' ? 'selected' : ''}>Cash (5% discount)</option>
          <option value="transfer" ${invoice?.payment_method === 'transfer' ? 'selected' : ''}>Bank transfer</option>
          <option value="card" ${invoice?.payment_method === 'card' ? 'selected' : ''}>Card (no discount)</option>
        </select>
      </div>
      <div class="form-row"><label>Status</label>
        <select id="invoiceStatus">
          <option value="unpaid" ${invoice?.status === 'unpaid' ? 'selected' : ''}>Unpaid</option>
          <option value="partially_paid" ${invoice?.status === 'partially_paid' ? 'selected' : ''}>Partially paid</option>
          <option value="paid" ${invoice?.status === 'paid' ? 'selected' : ''}>Paid</option>
        </select>
      </div>
    </div>
    <div class="form-row"><label>Amount paid so far</label><input type="number" id="invoiceAmountPaid" value="${invoice?.amount_paid || 0}"></div>

    <div class="totals-box" id="totalsDisplay"></div>
    <div class="form-row" style="margin-top:10px;"><label>Notes</label><textarea id="invoiceNotes">${escapeHtml(invoice?.notes || '')}</textarea></div>

    <div class="modal-actions">
      ${invoice ? `<button class="btn btn-outline" onclick="downloadInvoicePdf('${invoice.id}')">Download PDF</button>` : ''}
      <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
      <button class="btn btn-gold" onclick="handleSaveInvoice(${invoice ? `'${invoice.id}'` : 'null'}, ${sourceQuote ? `'${sourceQuote.id}'` : 'null'})">Save invoice</button>
    </div>
  `;
  renderLineItemsEditor();
  document.getElementById('modalOverlay').classList.add('show');
}

function handleQuoteSelectedForInvoice(quoteId) {
  if (!quoteId) return;
  closeModal();
  openInvoiceModal(null, quoteId);
}

function applyCashDiscount(subtotal, paymentMethod) {
  if (paymentMethod === 'cash') {
    return subtotal * (1 - BUSINESS.cashDiscountRate);
  }
  return subtotal;
}

async function handleSaveInvoice(id, sourceQuoteId) {
  const customer_id = document.getElementById('invoiceCustomer').value;
  const job_address = document.getElementById('invoiceJobAddress').value.trim();
  const job_description = document.getElementById('invoiceJobDesc').value.trim();
  const due_date = document.getElementById('invoiceDueDate').value || null;
  const payment_method = document.getElementById('invoicePaymentMethod').value;
  const status = document.getElementById('invoiceStatus').value;
  const amount_paid = parseFloat(document.getElementById('invoiceAmountPaid').value) || 0;
  const notes = document.getElementById('invoiceNotes').value.trim();

  if (!customer_id) { showToast('Select a customer.'); return; }
  const validItems = currentLineItems.filter(it => it.description.trim());
  if (!validItems.length) { showToast('Add at least one line item.'); return; }

  let { subtotal, vatRate, vatAmount, total } = updateTotalsDisplay();
  const cash_discount_applied = payment_method === 'cash';
  if (cash_discount_applied) {
    const discountedSubtotal = applyCashDiscount(subtotal, payment_method);
    vatAmount = discountedSubtotal * (vatRate / 100);
    total = discountedSubtotal + vatAmount;
    subtotal = discountedSubtotal;
  }

  const existing = id ? cache.invoices.find(i => i.id === id) : null;
  const invoice_number = existing ? existing.invoice_number : nextNumber('INV', cache.invoices, 'invoice_number');

  let finalStatus = status;
  if (amount_paid >= total && total > 0) finalStatus = 'paid';
  else if (amount_paid > 0 && amount_paid < total) finalStatus = 'partially_paid';

  const payload = {
    id, invoice_number, customer_id, job_address, job_description,
    quote_id: sourceQuoteId || existing?.quote_id || null,
    line_items: validItems, subtotal, vat_rate: vatRate, vat_amount: vatAmount, total,
    payment_method, cash_discount_applied, amount_paid, status: finalStatus,
    due_date, paid_date: finalStatus === 'paid' ? todayISO() : (existing?.paid_date || null),
    notes,
  };

  try {
    const savedId = await saveInvoice(payload);
    await loadAllData();

    // auto-complete linked job if invoice marked paid
    if (finalStatus === 'paid') {
      const linkedJob = cache.jobs.find(j => j.invoice_id === savedId || j.quote_id === payload.quote_id);
      if (linkedJob && linkedJob.status !== 'done') {
        await saveJob({ id: linkedJob.id, status: 'done' });
        await loadAllData();
      }
    }
    // link invoice to job if created from a quote that has a job
    if (payload.quote_id) {
      const linkedJob = cache.jobs.find(j => j.quote_id === payload.quote_id && !j.invoice_id);
      if (linkedJob) {
        await saveJob({ id: linkedJob.id, invoice_id: savedId });
        await loadAllData();
      }
    }

    renderInvoices();
    renderJobs();
    renderDashboard();
    closeModal();
    showToast('Invoice saved.');
  } catch (e) {
    showToast('Error: ' + e.message);
  }
}

// =====================================================================
// JOBS
// =====================================================================
function renderJobs() {
  const search = (document.getElementById('jobSearch').value || '').toLowerCase();
  const statusFilter = document.getElementById('jobStatusFilter').value;

  let list = cache.jobs.filter(j => {
    const matchesSearch = !search ||
      customerName(j.customer_id).toLowerCase().includes(search) ||
      (j.job_address || '').toLowerCase().includes(search);
    const matchesStatus = !statusFilter || j.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const el = document.getElementById('jobList');
  if (!list.length) {
    el.innerHTML = `<div class="empty-state"><div class="big">No jobs found.</div>Jobs are created automatically when a quote is marked "Accepted".</div>`;
    return;
  }

  el.innerHTML = `
    <table><thead><tr>
      <th>Customer</th><th>Job</th><th>Address</th><th>Status</th><th>Target date</th><th>Invoice</th>
    </tr></thead><tbody>
      ${list.map(j => {
        const overdue = j.target_date && j.status !== 'done' && new Date(j.target_date) < new Date();
        const linkedInvoice = cache.invoices.find(i => i.id === j.invoice_id);
        return `
        <tr class="clickable" onclick="openJobModal('${j.id}')">
          <td>${escapeHtml(customerName(j.customer_id))}</td>
          <td>${escapeHtml(j.job_description || '—')}</td>
          <td>${escapeHtml(j.job_address || '—')}</td>
          <td><span class="badge badge-${j.status}">${statusLabel(j.status)}</span>${overdue ? ' ⚠️' : ''}</td>
          <td>${formatDate(j.target_date)}</td>
          <td>${linkedInvoice ? escapeHtml(linkedInvoice.invoice_number) + ' (' + statusLabel(linkedInvoice.status) + ')' : '—'}</td>
        </tr>`;
      }).join('')}
    </tbody></table>
  `;
}

document.getElementById('jobSearch').addEventListener('input', renderJobs);
document.getElementById('jobStatusFilter').addEventListener('change', renderJobs);

function openJobModal(id) {
  const job = cache.jobs.find(j => j.id === id);
  if (!job) return;
  const linkedInvoice = cache.invoices.find(i => i.id === job.invoice_id);
  const linkedQuote = cache.quotes.find(q => q.id === job.quote_id);

  document.getElementById('modalContent').innerHTML = `
    <div class="modal-header">
      <h2>Job — ${escapeHtml(customerName(job.customer_id))}</h2>
      <button class="modal-close" onclick="closeModal()">✕</button>
    </div>
    <div class="form-row"><label>Job description</label><textarea id="jobDesc">${escapeHtml(job.job_description || '')}</textarea></div>
    <div class="form-row"><label>Job address</label><input id="jobAddress" value="${escapeHtml(job.job_address || '')}"></div>
    <div class="form-cols">
      <div class="form-row"><label>Status</label>
        <select id="jobStatus">
          <option value="open" ${job.status === 'open' ? 'selected' : ''}>Open</option>
          <option value="in_progress" ${job.status === 'in_progress' ? 'selected' : ''}>In progress</option>
          <option value="done" ${job.status === 'done' ? 'selected' : ''}>Done</option>
        </select>
      </div>
      <div class="form-row"><label>Target date</label><input type="date" id="jobTargetDate" value="${job.target_date || ''}"></div>
    </div>
    <div class="form-row"><label>Notes</label><textarea id="jobNotes">${escapeHtml(job.notes || '')}</textarea></div>

    ${linkedQuote ? `<div style="background:#FAFAFA;border-radius:8px;padding:12px;margin-bottom:10px;font-size:13px;">Linked quote: <strong>${escapeHtml(linkedQuote.quote_number)}</strong> (${money(linkedQuote.total)})</div>` : ''}
    ${linkedInvoice ? `
      <div style="background:${linkedInvoice.status === 'paid' ? '#E3F3E1' : '#FFF3D6'};border-radius:8px;padding:12px;margin-bottom:10px;font-size:13px;">
        Linked invoice: <strong>${escapeHtml(linkedInvoice.invoice_number)}</strong> — ${money(linkedInvoice.total)} — ${statusLabel(linkedInvoice.status)}
        ${linkedInvoice.status === 'paid' ? `<br>💰 Money earned: ${money(linkedInvoice.amount_paid)}` : ''}
      </div>
    ` : `<button class="btn btn-outline btn-sm" onclick="closeModal();openInvoiceModal(null,'${job.quote_id || ''}')">Create invoice for this job</button>`}

    <div class="modal-actions" style="margin-top:16px;">
      <button class="btn btn-outline" onclick="closeModal()">Cancel</button>
      <button class="btn btn-gold" onclick="handleSaveJob('${job.id}')">Save</button>
    </div>
  `;
  document.getElementById('modalOverlay').classList.add('show');
}

async function handleSaveJob(id) {
  const job_description = document.getElementById('jobDesc').value.trim();
  const job_address = document.getElementById('jobAddress').value.trim();
  const status = document.getElementById('jobStatus').value;
  const target_date = document.getElementById('jobTargetDate').value || null;
  const notes = document.getElementById('jobNotes').value.trim();

  try {
    await saveJob({ id, job_description, job_address, status, target_date, notes });
    await loadAllData();
    renderJobs();
    renderDashboard();
    closeModal();
    showToast('Job updated.');
  } catch (e) {
    showToast('Error: ' + e.message);
  }
}
const LOGO_BASE64 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAABXgAAAFACAYAAAAGbRTkAAAABmJLR0QA/wD/AP+gvaeTAAAgAElEQVR4nOzdeXxcVf3/8fe5d2aStE1pwzRpyqJALSCLsiibsgjfogIWgVbBHUF/KoKyF0QilFJE+KJoWURRUUCobKVSQKCAXxCkKkuh0AqFlsnePcms9/z+SCbNnkkyN7Pk9fw++iVz77nnfJq21/YzZ95XAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAALKn+fEPz2l+7MOzc10HAAAAAAAAUKhMrgvA2LT5qRnheDKwwkqOZ5y9q455rT7XNQEAAAAAAACFxsl1ARib4qnAQslWGtmwk0rdkut6AAAAAAAAgEJEgxejrvnxD8+RtbNlJWslGc1qIKoBAAAAAAAAGDIiGjCq2qMZnBXWmsoep5o8xyWqAQAAAAAAABgCdvBiVMVT7sI+mruSRFQDAAAAAAAAMEQ0eDFqmh//8BzraaAoBqIaAAAAAAAAgCEgogGjIvLUjHAw4ayQ+ty9K1nJSpK1TTYQIKoBAAAAAAAAyAA7eDEqQgl3YZ/NXattzV1ZyRDVAAAAAAAAAGSKBi981/D4h+dY9RHNYNP93Y4ub+dhO6vhsd2JagAAAAAAAAAGQUQDfNVvNEPXXbs9tR8iqgEAAAAAAAAYBDt44ate0Qw9Ixl62nYorCRRDQAAAAAAAMBAaPDCN72iGfqJZOh6Pv2fjgbwrIZHiGoAAAAAAAAA+kNEA3zRK5ohs127Pc5aSWpSIEhUAwAAAAAAANAHdvDCF53RDJlHMvTV3JWswkokiGoAAAAAAAAA+kCDF1nXGc0w5EiGPk60m1VLVAMAAAAAAADQCxENyKrOaAZrKkewa7evo00mSFQDAAAAAAAA0BU7eJFVobi7MFvN3R47e8OWqAYAAAAAAACgGxq8yJqGpR+e40mzsxDJ0Pvq9ouIagAAAAAAAAC6IKIBWRF5akY4EHdWSKrsdXJ4kQw9DnQebTKJxN5Vs94hqgEAAAAAAABjHjt4kRWBuLtQI2zu9rnvt3tzV1YKp0JBohoAAAAAAAAA0eBFFjQs3X2OZHtHJ4w8kkE9mruSJGM1q/ZhohoAAAAAAAAAIhowIn1GM2Q3kqGf82pykkQ1AAAAAAAAYGxjBy9GpFc0Q/YjGfq7IJwKENUAAAAAAACAsY0GL4atVzSDT5EMfV8gSXZW7cPTiWoAAAAAAADAmEVEA4alWzTD6EQy9DjUebDJTSaJagAAAAAAAMCYxA5eDEtnNMPoRTJ0HrTqtlU4nHKJagAAAAAAAMDYRIMXQ9YZzTDKkQy2677d7oOJagAAAAAAAMCYREQDhiTy1IxwINYRzaCcRDL0k8erJjdFVAMAAAAAAADGFnbwYkg6oxmUs0iGPlkpnHRdohoAAAAAAAAwptDgRcYalu4+R9bOzn0kQ1/TWslq1jqiGgAAAAAAADCGENGAjEQWzwgHgs4K27F7t11OIxm6TNttQFPASxHVAAAAAAAAgDGBHbzISCDkLhysuTvKkQztu3Z7DyCqAQAAAAAAAGMGDV4MqmHp7nOstV2iD/IkkqEf1tOsdQ8S1QAAAAAAAIDiR0QDBhRZPCPsBp0VkirzNJKh+5htp5qClqgGAAAAAAAAFDd28GJAbshdqH6au3kSybDt0u6nwnHjENUAAAAAAACAokaDF/1qWLr7HFk7O+8jGXr1fdsPGBHVAAAAAAAAgOJGRAP61B7NYNqjGQojkqHPyaxVU0Le3rsS1QAAAAAAAIAixA5e9MkNmfZohsKJZOg1tuN8OCiiGgAAAAAAAFCcaPCil/ZoBs0utEiGri97XE5UAwAAAAAAAIoSEQ3oJrJ4RtgNdEQzdPArkuEvzySecYz0+U8GD+8+7YgiGfpDVAMAAAAAAACKTiDXBSC/uIGOaAb102Yd4q5d9bNrd0OLrZv3h/gkyTNHfjTw/qRys8OAu3b7nD/j5q5kbThodYukEwcYBQAAAAAAABQUIhrQqWHp7nMkzZZ8j2Sw37g6ujxp7aSkNdt95eq2V2T7b88OI5Kh1wRWkjVm1rsP7kJUAwAAAAAAAIoGDV5Iao9msFY3SgNFMlh1/6rr+Z6X9B/ge/cTiYf/W5vaJ/363Xpvr7ufSizpq65MIhkG3Pdru1UiY83Ctx/cparfSwAAAAAAAIACQoMXktqjGaxUOaS83V6d3vaDnS3VPs6v32JXLbgztnPPqxb8KbZz82at7Db1yCIZ2vu7vc+EA55uGeBKAAAAAAAAoGDQ4IUalu4+x3ZEM3TKbiRDWvK0eW2vpqTJPU94MpNOm9e60kiJrEUy9DvAzHr3PqIaAAAAAAAAUPho8I5xkcUzwl5HNEOnLEcypN2+NH7P+03egf3VUrve7n/7o4l7e87c7dUQIxl6TZU+aURUAwAAAAAAAAoeDd4xzg2YhZIqOw9kOZIhrWmLXr7h3viHB6vnhnvjezVvtsv7WH24kQy9puqoN+wS1QAAAAAAAIACR4N3DKvtGs3gTyRDetrWU37c8ronVQxWkydNPvnytv9KdmvXSUYUydCt/9xtFFENAAAAAAAAKGg0eMeoyOIZYZOOZvApkiE97cIHY39o3mwPy7S2DVvtwbcsTvxRyl4kQ58t4PaXRDUAAAAAAACgYNHgHaM6oxl8imRon9aqcYu37JYHEwcNtb6bHkwcXL/ePtHvgKFHMvR3PuymiGoAAAAAAABAYaLBOwbVLt19jrWa7WMkQzpTYePJl0bXWqPth1qjNao4uSZaL2PW9z457EiGbue71EtUAwAAAAAAAAoSDd4xJrJ4Rth4utHPSIZ0YO7P7o3+emOrd8Rwa93SZj/xs7tjN3dbYaSRDP38NKw8ohoAAAAAAABQcGjwjjGuaxZKtjL9OtuRDOkB9Zu9v9yxNHXMSOv909+Sn63fYO/PYiRDj59Gxytrwm7CEtUAAAAAAACAgkKDdwypXbL7HCvbGUXgQyRDWmTWxdFNw4lm6DW/UcWsy9q2WGlttiIZur3quuvXENUAAAAAAACAwkKDd4yILJ4RNsbeKPkXyZA+fOUd0Vtb43bEu3fTonEdecUdsVt6VTKCSIa+tgO3/1SIagAAAAAAAEDhoME7RriuFkqq9CuSIa12vW5btCw1a8QF9/DAs94ptU32N90LSH85nEiGvodbmbAhqgEAAAAAAAAFggbvGNAezaDZPkYypK08YW6LshHN0Gtdo4pZP25zJa3IViRDn2PaX8x6+96diWoAAAAAAABA3qPBW+Qii2eEZeyNPkYypCXPvzl2WzylY4dZ6qASKXP0+TfHb5WUyFokQ88DHV84jiGqAQAAAAAAAHmPBm+RMx3RDJJ8iWRIW9ek6x7/Z/JLI613ME/+K/WN9xrsDb1ODDOSofsF2660VmElUkQ1AAAAAAAAIK/R4C1itUt2nyOpPWrAn0gGdZxafsLFLZP8iGbotZZRxcmXt21vpRe6Fdn7Sw0hkkF9tIQlGaIaAAAAAAAAkNdo8BapdDSDJL8iGdrHWLV+5/q2X6ekzwy72CFKWnPMt69P3CarrdmKZOhzDitJZuHbdxLVAAAAAAAAgPxEg7dIGVcLZVXpVyRDuu+7ptHWPP+69+1s1DwUy99Mfe/tWntVZy3dKxtyJEO3Md0PhxUkqgEAAAAAAAD5iQZvEapdsvscWfWKFshiJEP6+sdnzW3bZTSiGXrVYFQx+4rYblbmkS5HRxjJ0PvaDkQ1AAAAAAAAIC/R4C0ykcUzwlJHNEMXWYxkSNv45fltd8rY44ZZ6ohZaeaXr2m7S9L67EUy9F6l41tCVAMAAAAAAADyTiDXBSC7OqMZOg2+a7fz1ECN3R7Xv7kudcFrb3tnywy71KxY+Y7OXfFu8ry9dnZv73p8sMbuAIe7jejy8w4rkLpF0okjKLd4VM88YLL32j/cvL+HJJMfNA2HvVSnFwccNjo/H2ukuJXajOx6SXXG2P86Sq0wJvH87iUbX1y2RlFfVs7455dM7uw0HPyvWi33Z/4hs5JNSYoaaaukesm+58i+boy3vMxrfeadhpb6LK/p//fLb3n85zNkW555v2HTUUbycl1LNriVB548yUTuMRm/YZ7yqmzzZ1c0JB/1tzIAAAAAYwk7eItIz2gGHyIZ0vPeNacmtn8uohl6skYVX1uQPEzS3Z3Hug3ofXTwSAa77XvXfeMzUQ0YCWOlEkmTrMyuVuZQzzpfSdrggoQ37ukVbVMbp1ZNuWfHqRM/U8O9Oc1IJiCZCVZmqpX5iJVzQkruRUkbvGeLmRipqqp8ftrUyd87coom5LpYjDWeKXE2npp5c1eSXGezyk71ryYAAAAAYxFNhCLRM5rBh0iG9JHI5360dXEuoxl6stLMWZdH77fS2mxFMvT3ADqiGuAXK2dCUsHZUTthyU1V4Vd2rSo/Ptc15T/jpBQ4OG7Lfvm6U7Vmp8rtzp+9l0K5rgpjROUPK4O2beZQL4uZ4PE/mKRJfpQEAAAAYGyiwVskjKuFkiq77dvtp0mZPtVra26P8300d+3L73g/XFvnXJCFkrPq/QYzd/lb9ofqDM2Ven4DuvV7B2vu9sNKYa89qgHwi0kptNdmTXhoWtXkPx5JIygjntzt28z4a59pCr+4d3Voz1zXg+IX1LITA7JD3jnuKVSxtCT0WT9qAgAAADA20eAtAuloBr8iGdJXGemXX70qdmQ+RDP0ZI0q/t8N8U8ba3/VcWTbOWmQ70vfkQy9RqUnsnbWqruJaoDfjImr7EtvlFQ8ddAO2jHX1RSKlEIfqfe2+789ppYemetaUMwud0rM5lONhpNE75gtKj3NG9a1AAAAANAbDd4Cl45m8DGSoeO/ZuWR57U+nU/RDD1ZaebRF8WflOyKLse6DejrqoEiGTpH9RhkjCWqAaMipdKPrklWLDl6h/x7YyVfWQUnN9vyBz86NfixXNeCIjXltd0Cih8y3MvjCh113A7aIZslAQAAABi7aPAWOONqoZWtlORHJEP6i+SLb6TO3rBJl46wXN9t2qIfP/+azpaUyFIkQ5fmbjdhL5AkqgGjIqXSfVcmJ95kuWdnzCo4sdaW//nzNMbhg5Cz8gsB2WHnPVsFy95KlpyUzZoAAAAAjF00CwpY7ZLpc6y17VEBPkQypBlr5515Xezz+RjN0JM1qjj7pvipnjXz2w/0OWpokQz9DfJEVANGTUxlJ+9VFToh13UUkpRKP/hSasKVua4DxeaIQEhbvzjQCCO1WZn4ACNMm0pPtZKb7eoAAAAAjD2BXBeA4YksnhG2sjdKGjySYYAu5gC7dtOWH3xW9GUZ+/Ph1JkLVpr5yXPbvv/360tfkHRQz7ODNXalfnft9jgvSXbh23fu8syup71TP9x6C1Ltdv9J7mCmllk7rAzJ9akdPlKm95e6g96Dkslqs/mYZqdixcDj+mZM0E54X5uGc21/9VSYrZ9rcie/OqTLrDVuwilJOYGwtd50yRxilPqcY7whZOu6znqVXWIVf9hIqSEWnieG9v3zUsGA8cxEmdTO1pr9jPE+6yh10BByT03Uln3tyClbr1/WqNUjKLxIJZOV2vzpjW7Fy6O1YjTqxo3kjdZ6vqgyBwaV2H2gIUETfWarneSGFD2mvzFxhQ74xFTtoToN6/4GAAAAAGk0eAuVq4XyVNnf6UF37Xb+v15Ht72yan3y395322L25kJ7FEw85vxkyXPemccd6jwlqeMp55lFMgyxKR5OOYlbJJ04knoLz72pLe+rectwL6/ee2OZ934GA63KvOjGSF2kabhLZbLKUEwwrQ1vvd+6bpiXr5b0D0l/lGrOGVd111dL1PJTV15Gu+OTKtn/oOrgfqpNvDTM9XNumN+/VyQ9LOnKcdX7HRj01v8yqMTHlUGj1yo4bo1T9k2pbe5w6i12pU50YyQy/D9fY1GZ6k4d+M0pa0tt29Jm7egFFT26/zckgsGIxn1Bav2xP5UCAAAAGCuIaChAtUumz5Fn+4wGyEYkg2z7GGvNhecujH29EKIZerJGFT+5M/ltWc3NWiSD7XfH86xVd+9AVAOGqCbZWv/mb1vM7ocn5NZldk0g0GCDx/tbV35rrf33S5vKvnFkVKUPatC9+O2itvTzljc0kQ07PlcWUMvJAw9KJnd02h6NeR96JCWTGGhkm0JfeEkKZrNEAAAAAGMPDd4CE1k8I2w9c2Nf5zp7k4M1d3tf1e28lWRkHv/Yd7e8J2OPG0m9uWSlmYf8MLrGyj4y0APopK6RDP08hM72+k51H2vNwrfv3KVqhCVjDIrXPfF6m536PS/Dj63HbeBQL/OIguK0pia6teTY0+MKvJvJ8KRxd/mfKu3sd1kofm7iB0cHlaoeaExAiZVP12qVGs3bCQVeGWhs0pbsdnp14ODsVgkAAABgrKHBW2iMFsr0jmbYtmu3nwalMmvudth417Op81NJ5ycjqnUQxqrZWDX7uUYq4Vzxp2XmAknr+zq/7fsyzKZ4x7fcSuGESdwysmoxVsUbxj0UVyijHM6UnN0Mu1Gl927aELMTf9nrvZc+BYIRufv4XxSKXak2nOYM8nenMsUfMlJSWpRK2QmLB57RdTfa0tOyWSMAAACAsYcGbwGpXTJ9jtQ9miGbkQxdXn5nwR9i/8/vaAbj2Es9mYv8XMMabf+LRYkfyJgze50bfiTDtvNdjhiiGjBsTydTKnsyk5GenKlrPijX74oKQSyw68MpmeTgI42JKrCL/xWhqO0wd/uA2j4z8KBkssJtvS/9KmqrF6ekAX+PRm3oxGurND47RQIAAAAYi2jwFoi+ohmyGcnQxV37f2vrVr+jGYw19zbW1T2yviHyuDFa5OdaVpp50PdjMVlzd+exEUcy9H2lJaoBw5Q0gVWZjTTuTz2V+VtNgRi3Yo0nk8Gz/oys3ILLEkd+Cab++rmAvO0GGhNQ/M2XItoWy9CYeDWp4OqBrvEUqvytdWdmqUwAAAAAYxAN3kLRI5ohy5EMaZFf3Be/TNa5YkS1Dq4ulWi7sqKq6uDtq6oOUjJRI9mIryt6Zt4N93k/stLaLEUy9HcxUQ0YHhtoy+iJYdhm9XaelbMxk6GeMTTFMQKXOyG75VQzSP51meL3m247dp9OJjT+gYHndpwtGneaHevZ2gAAAACGjQZvAegazeBHJEPnUaMzfvtI6jyfoxmsMfZC13U9R87XjZzTU6mUY61zXs+qs7uoKu5alrzYWJ3e7zdviJEMva+36f/OWvknohowNI6S22XW3bHxOY7afC6nkGQUV2HswB+TBwZU9foHAop9cuBBiWTYa/1Lz6NRZ8dFg8U0xExo5pypCo+sSAAAAABjFQ3ePNc1msGnSIb0sF/ud+ZWdxSiGX7XVFf3tHGDp0uaKKncDZacsb4h8pyx5vd+rm2lmQedEy+R1a96nRtmJMO2obbzS0kyRgvfvrOSqAZkzFV8r4zGWRs5cg3NSklS1e0ho1QGb0hZucbr80GLQCZKzBunBGVLBhoTUOL1Fxv1Wq8TtbGXEwq+OdC1VqHyf9vSWSMsEwAAAMAYRYM333VEM/gUyZBeZOW5f4pdMwrRDG+XhpxrKqqqDrbSQduWNwdsX1V10KSJ4+ZLesvXCjwz7we32gUyWpE+NMJIhs7xPcaEEyZEVAMys+NzZQG1HZPJ0ICTXGEG2Q04Zpgf7uXKlmYw0ro2/p7v9aBIneIGteVUDRKhUGrj9/X9Z/PpZNKM77WztztjWlVyquXvZQAAAACGgX9I5LHaJdPnWNnZPkUypCVlk19/8mnvUj+jGYyUdDxzbjQaDThyvt77vHN6c3NzqSfvXD+bV9ao4h8rUjXWc74qq0Q2Ihn6HeMR1YDMlMS/89WgkjsPPtLaEsWf8r+iwlBqa09ypcDgI5PJ7ZVaMfg4oA/T1n8kaBP7DDwokZhmesczpEW9nf+SHOR/2xIKHXZ0pXYZXpEAAAAAxrIM/mGMXIgsnhH2PHtj+6uRRTL0z0rSvP2+3TZFxvE1mkHWLmxsrP33lKrqc2x7NENP5W6w5Iym+rrrwpVTb5Ix3/etFGnmIT+IPfD8/4bmy9jLO4/2GDRgJEPfu3Z7TWWkha/eWfnMPqc11I+oaBStYPVhB5Z57y4Y7OFNkmSUiH7AxBb/dzQKy3fTvrhTServZ2Qy1FWy7rJyvfVZ/hT2EvVKJ02bVuF79msikYg2NjZu9XsdP5Qka7/omoH/vhS0iVf/r0Fv9PuHuGHCimRV8LWAEh/tb4hVILTGlM2W2haMpF4AAAAAYw87ePOV0ULJVvoTydB+0lgtP2W+vdnvaAZjtaKpYYdf9Ipm6DWwPaqhqaHuBsm+7GdN8sy8065vu1nSC1mKZFDPg7b9/8JBGyCqAX2wzvjKPb8ywXv3sYC8SZlcEVL8ob/ViqiB8Onl5cl//DEoL6NPHZQo8chnVyvmd1mFJxBoUMXf4ik1+v2jzERvzPXPdlimryoJmZZBPolhVWqifzFSqv8xi1JxlS8aeB5j2lTyxVMyfHAgAAAAAKTR4M1D65ZMn2Ot1+8/KEcYySBZKyu1GmO/tPqd2OW+RjNYG7cBc244/G5pX9EMvcbLOX3y5MnjHS9wrqx/DRlrVPHOe4ErJX1JUvuuspFGMvRo7nZBVAMkHRAcP+WDUydV73L45KoPXDq5audXysym37vyJmdytVGibaqiVzkDbekfA4JTDtxvO+dvy0pM/PDMrkgmw4rd7m9VKFaBzV87YvD4lGRiqhu9b7C54s4H7kvKJAYak1Bor/eqtd/QqgQAAAAw1hHRkGcii2eEref1u9NpxJEMnbtT7YUf+Vbrh3yPZjDm2uZIZOUA0Qw9lbvBkjMaG9ZdF66svs5Kl/hVWntUQ+KBf9wQmGutbsxGJEP7y95xD5IlqqEoBALvedNeClcN59ra9v94w7nW2vGm5drldfFXh3N1AXMqKqZPsEHvA57sxx3rneyYyEwzhB2OIcWeWl6feHHQ/AugDyE1neYM8mZ4SPF/PRfRqkF/j9WWvZWoCv47oPjH+x8UCNTb8V+UWl4aerUAAAAAxip28OYdb6Gkyp5HsxHJ0NnctXr8kIvjd/sdzSCrl5rqa38zaDRDT51RDbW/NjL/8LFCyTPzPv2j5J8lPdLn+aFHMvR3Phz0iGrA8ARt69Kvb996Va7rGLl0g3yazfBHygm2bnIVfSWo2G2uSXxmKM1do2R0qtM61wyzrY4xblLNpIBpPX7gQdaW2fiigeMZ0halkmbCIg2yCz9qQ6fc/kGVDqFSAAAAAGMcDd48su6h6XOs1Ouj/FmKZEhfsdE15pvR9fZKP6MZJLWmHHteOBwel0k0Q08dUQ3lnqvzJbVkv7x21qhi4xYzPyVzhqT13U8OO5Khz4ssUQ0YOhtQ67K9EptOrVmheK6LKSzWjrdbF/yrNrE815WgMLkliz8blFcx8KhE4gNquz/TOWOpPe9PDBLTkFJop5+1Bo7IdE4AAAAAoMGbJyKLZ4SNUa9ohkx27fbf27Wdzd1OxnznI9/e+hEZ62s0g5G5YmNd3RrjBk9XZtEMPZW7wZIz1kcia43MvGzX15WVZn7ih4n9ZHRm+kDX5m5fFwza3O1nuLXewlfvrBzWB/wx1lgvpNbbP+ZuPO5vG7Qp19UUGFtiWu+7vaEYdj0jNzxTqo2nGWnA5IWgSb74yQa9k/G0jR9+O2VCLw48yHU2q+zUjOcEAAAAMObR4M0b3aMZshrJkGZ0197fiz3mezSD9ExTfeTuIUcz9JSOaqiP3Clrnsxifb15Zt6R53rPyNq7sxTJ0Ptl+69J2PVcohowEOsq8cZEs+lzkfqN31wcUWuuCyos1paYlvsPDWz6ylFSMtfVoEDt8K0dgooeNfAga8ts26KfDCkC5CdewpYvGvC9WUkxEzz+B5M0KfN5AQAAAIxlNHjzQM9ohixHMnQwEROLnxWMe/N8jmbYbFKJC8Ph8IThRDP01BHVsF3ApC4y0oYs1Ncna1QRT9mrg7Hgd6y0NkuRDNu+6vILZqxmrfzDVKIa0I2RtyVgkveVacuJh9c37vN2XeuSXNdUeFKJMrVcdWbdpi/cu05tua4Ghask+eLJrmzZQGOMErE9nNgDQ5075uz9QFImNtAYT6GKpSWhzw51bgAAAABjUyDXBYx1kcUzwlZeZzTDiHbtqo9dux0njNUZ+30/caiM43c0wyVNTU21U6qqz7HDi2boqdwNlpxRX193XcWU6ouNI992v1pp5sfmRh947jrndGvMY0p/NLdX43YIu3b7+QXxjFn46p2Vz+xzWkP9CMtGUfDsJLvhwlX1sZslaW2uyyk41rpKvjBRW3+wqr7thZpcl1MwksmdnYaD/1Urcoq7OcUN6KVTB4tnsAq4//SmPREeauiO97TsoA8LdMwWlZ7mKX6XM8huXwAAAABgB2/OtUcz+BLJ0DmL/eVe34+94H80g32wqT6yeMTRDD11RDWsb6xdKtmHsjZvXzwz78gL9B8Z8ytJ2Yhk6KXjUNhNEtWANMdsMuVXHD5NO+W6ksJi466SD03wWj5bV9946Kr6thdyXRGKQFXbnkEl9h98oBO00m4a8g+7m5ENDjZ7XKGjjttBOwz3pwEAAABg7KDBm0PpaAZ/IhnaGWll0I1dPArRDA2pWHwEMOQAACAASURBVOmPw+FweTaiGXpKRzXYRPxSydRme/60dFRDKBq4QNau6Dw+gkiGPi9p/2LWCqIaCkwyGbabjjVeojqzH6HqFlWcbTPI6PQUmvLf1MTrLPflvlgj22Jk33Zk/+YY7/qgjZ5SXVI7tb6+Ydaaxs1LDbsckSWlWvPFQAYNWL9ZBcveSpaclOs6AAAAAOQ/IhpyJB3N4FMkQ/p0Usb7+r5npD7lczSDNcZeuHHjmo1ZjGboqdwNlpzR1FB33ZQp1Rd4ju7QIB+fHa6OqIajn7/W+arn6B+25z/0hxHJ0Kt/3/GFkYhqKDDj3JbmlbUtdZmNbpRkb3Kn7jqn1MY+MdjomMpO2rMyeqIa4veNsMw8lUzuZNcfvmHcjv/O9IpAIGBXr16dUB9Nct/e6cHYtZcNBZs+MCfXZbQzpk2lp1rFfmWkVK6rAQAAAJC/aPDmiCdvoawqux8dYiRDryu6T2WkeXudlVwVss5N/rRCO93ZVFf3VNajGXrqiGporK99dvuq6rsknebbWp6Zd8RF+p8nrrXzjXR55/HBIhn6YHt90e1FOqrhxBFUi7xmkjFz5A8DdtXfA7IlA4913Q1mwvWf32H90/e/r+bRqW90GTcZX7NmTTTXdQB9CTQffkhAyV1zXUdaXKEDPjFVe6hOKwYfDQAAAGCs4qPAObDuoelzZNXlo/nZi2TonE5aXt8web7f0QzGam1A3lV+RTP0Wq8jqqHENVca6R2/1klHNdRNi8yzVi9kKZKhrytlZYlqKHKJ2mUvxTThFmUQI5BS6c4vpSZcaX3aoQ6gfwFbf5o76APQRlMwGNG4L+S6CgAAAAD5jQbvKIssnhGWdOO2I7137fbfAbKdzd3+TnecbE069kuf/vG6Y2Wsn9EMnme88+vr61uMGzxd/kQz9FTuBkvOiEQirXJ0np8fW7XSzNmnTj02EHC/JGlrl+M9mrt9XtvHi15XbjtktfDVOyuH+ix2FJC2wDFXxOWuy2CoabPjzthnauAI34sCsE34N+Uhtc3KdRk9tSn0hZeknGcCAwAAAMhfNHhHmSdvoZSOZhhiJMPAebvb1rD2wo9+L9Eo61wxglIzcev6+vp/+B7N0FNHVENTbe1yK93m61qemXfEualN1mqu1Eckw0DN3f638G5r7m4TdhLuLSOuF/nr/V81R+2US7wMHrgmBYJNtvzG86s03v/CAEiS69w0M6jUlFzX0VPSlux2enXg4FzXAQAAACB/0eAdRduiGXyJZEh/3P/xD3z+nYV+RzNIdtXk8vHXj1Y0Q0/pqIbmcMXPZLXSr3XSUQ17fDnyK0/mkY6jI4xk6Hm+8yxRDUUu3rDrXTGVPJXJ2KRK97rXjLvI75oASJJnSpwNp5lB/15k7SStP7OpPmKy8WOTKs8c8IM7kiTX3WhL/cucBwAAAFDwaPCOkm3RDL5EMqijBbwxYJxvTpladZyf0QxGSnrWO3f16tWxUYxm6KncDZacoRUr4taxPzSyCb8WstLMKdVTP+u4zhmSXZ+VSIY+Z7Cynl346q+Jaihei1It2u2HKZnWwcca02onnP+xKcGP+l8XMMZNOasqaKMzBxtmlGjdz4s+nK1lE96hDyczuB9EbejEa9nRDwAAAKAfNHhHSXs0g63seixbkQzpFrCx9jt7nhVr8TuawcrcsKGh4ZVRj2boqSOqYX1d3etWzs99Xcsz8z51XiouT2f2PDXMSIZuZ606fz+ETcAQ1VDM6v/2apsm3qgMHrhmFShb54z/5S3kbwK+Cpr/OzEgO2gDNaT4039uVH3WFm78ZX1SpU8PNsxTqPK31h20AQ0AAABgbArkuoCxYscTVs8ZjXW2r5y20M9oBiPzalN95KZwOFyuHEQz9K7HOX3y5Mkrm+sjN21fVX20pP38WCcd1bDnV2vPlGT8WANjRzT+uatDobtmh5TcdbCxCZUdek1V7Luqb/P3TQxgzLrcKdEfTjOD3tutHWfaFjkZvDmTOcfGzUcWldq2zwy8vuNs0bjTrLY8YLK6PgAAAIBiQIO3iISrqo638i+aQVZtrkmdLSlp3ODpNjfRDD21RzVI16UcneN6ekTy52OsVpoZnjr1uKa6uiV+zI8xZMM1m6KVB14YMJF7nEE/SWHMFo2v+URV2+K/1+vt0SkQmYrb0vJJk6ZO8nudkpK2RH19fUu25x2t+rsyZpM9ZsOGrfdKqdFct1/T/v2hQCo+6KdRjOItB9vEklVZXj5h/2dJUne1BGUnDDQuZkIz50xVWHVqzHIJAAAAAAocDd4iMXHHHSsUT13h695Sa6+ub6h/O+fRDD11RDU019a+sP3UqT+VNT/xbS3PzJs2bdoLkUikybc1MCbEG467P1Z1x1/LFD1+sLFWoUnvaOLPrTbPMpI3GvUhE4FAna14KlAS930l10afsdJR2f31H736uwumVlUGDldD8rlRXrhPoeR/5wSMDQ06Tomnfl+vxjuyXUD9TxsTVQ88FVTrCQMNswqV/9uWzpKit2W7BAAAAACFjQzeIhGMe/P8jWbQ/zU31v0hHA6XO3kQzdBTR1TDds11db+X1TK/1klHNfg1P8aSn3gtqT3OS8pszWR0TOM+u0dl6al+VwWMLUcEQmbrFwcfZ+14m+14hjTHJmz5ogGfuSpJMqZVJada/u4GAAAAoAf+kVAEwlVVx8v4GM0gbVEqcL4ka9zg6cqPaIae0lEN1rHJiySzya+F0lENfs2PMaTpr29F7XY/G7yxI0mOs8GM/+nnKlXlf2HAGFFpPx5UYvfBhhnFtxwQSPzVrzISgU/9NZM3exIKHXZ0pXbxqw4AAAAAhYkGb4GbuOOOFbLOFX6uYa0ub2paG8m7aIaeOqIaGhsb66zn+fo96YhqCPu6BsaEqPnGz+IKvJnJWE8l0/6t8ms8HvQHZEWZafiiK7mDjStR/Mk7I2r2rZDItc0JlT0x2DCrQGiNKZvtWx0AAAAAChIN3gI3CtEMj61vqP1LvkYz9JSOaljfWLdIVr7ttiKqAVlTf0FLq6k+z8vwgVNtZtyX95lScqzfZQFFb9ricQG1nDT4QGsnKHav8SWeIc2xMTsxo5iGNpV88ZQMmtIAAAAAxg4avAXM72gGY9Uccs1cScrjaIae0lENSoTcS2Xl28PQiGpAtqTqnn8kpnH3ZTbadZuc8b/4UkVB/HkE8pabuuLooFLVg40zim8+LBhf6nc9qdDnHknK2TzYuIRCe71Xrf38rgcAAABA4aDBW6BGI5rBOPbSSCTSlPfRDD11RDVsXrduvZW52Ne1iGpAVji2xRx4YULOxkxGp1Qy/e+h8T/2uyqgeHmmVBtPczL4e1CJjT9+2zpt8L2kdT/ekDClfxt8YCBQb8dn8GA4AAAAAGMFDd4C5Xs0gzX3NtbVPVIo0Qw9dUY1NEQeN0aL/FqHqAZkTd3da9rMdldn9sA1Y1rt+LMOqAoWzhsvQD6ZdsH2AbV9ZvCBnh1nYov8jWdIc2zMTrw3k3tA1IZOuf2DKvW/JgAAAACFgAf1FKBwVdXxVs6vfFyizotHZ27YsGHTlKrqc/zavWtknpdkrOzBfswva5c3NdRdFw6Hy60beEwy03xZR5Ix9rtNdXVL/JofAAAAAAAA6As7eAvMKEQzWGPshRs2bNjkczTD5lQi+nt5id/K2Iw+lj5kHVENTU1NW6x1zpOfO7CIagAAAAAAAEAO0OAtMKMQzfC7prq6p/2OZrDG/mb9+vWbGxsbt8pxbvNrnS5RDc8Za37v1zpENQAAAAAAACAXaPAWkHBV1fEy9jgfl3i7NORcI0nGDZ4uaaIfi1hjn22uq/tn+nVTJPIva+zf/VhLUrkbLDlDkiZNHDdf0ls+rSMrzQxPnernrw8AAAAAAADQDQ3eAuF3NIORko5nzl23bl2bn9EMxtoNTip1R8/jJY7zOyPb7Mea6aiG1atXxzx55xop6cs6ElENAAAAAAAAGFU0eAuE39EMsnZhY2Pk335HM8i6v25sbNza83AkEml1ZG+VTzm56aiGDfX1r8ram/xYQyKqAQAAAAAAAKOLBm8B8DuawVitaGrY4ReSv9EMkp5qbHz/P/2drK+vf1XS0z6t3RnV0NRQd4NkX/ZpHaIaAAAAAAAAMGpo8OY536MZrI3bgDlXWp7wOZphfcg1fxpsXGnQvcPKNvlRQzqqQVLS8QLnyirmyzoSUQ0AAAAAAAAYFTR485zv0QzGXNsciaz0OZrBGnm3RiKR1sEGrlu3rs0a3SKfoxoaG9etNtJ1fqwhEdUAAAAAAACA0UGDN4/5Hc0gq5ea6mt/I/kbzWCM/VtDQ8MrmY5fX1e3wsh7wo9a1C2qofbXRuYfPq1DVAMAAAAAAAB8R4M3T/kdzSCpNeXY8ySl/IxmsFLj+NLSu4Z63Xbl5X+SVO9DSV2jGjzP1fmSWnxZRyKqAQAAAAAAAL6iwZun/I5mMDJXbKyrW+N3NIMc3bxmzZroUC9cvXp1TCnnJkmeD3V1RjWsj0TWGpl5fqwhEdUAAAAAAAAAf9HgzUO+RzNIzzTVR+6W/I1msFaPNNfWvjHc65ua3n/LWj2azZq62BbVUB+5U9Y86dM6RDUAAAAAAADANzR488woRDNsNqnEhZKsn9EMMqptnlJxz0inaW6YdreMfT8bJfWyLapBAZO6yEgbfFlHIqoBAAAAAAAAvqDBm2dGIZrhkqamplr/oxnMrVqxIj7yqZYnTCpwi3yOaqivr2/wPF3sxxoSUQ0AAAAAAADwh8l1AciNKVXV5/i2e1dmcVN9ZMgPVhtIuGraqZI9IZtzdrJ2eVND3XW+zA0AAAAAAAD4iB28Y5C/0Qz2/ab66kXZnrapPrJI1q7N9rySukU1AAAAAAAAAIWEBu8Y43M0Q8rxvJul5Qkf5k4kHd0kKeXD3J1RDX7MDQAAAAAAAPiFBu8YY9zg6ZIm+jK3sQ81NDT814+5JWljXd0aY+xDPk1f7gZLzvBpbgAAAAAAAMAXNHjHED+jGYz0bmNd3f1+zN1VY13dfVZ6x5fJiWoAAAAAAABAgaHBO0b4Hs0g71ZJSZ/m77ZWytGtMv6sRVQDAAAAAAAACgkN3jHCz2gGa81f6uvr/dlV24eNtbXvWk9+7RYmqgEAAAAAAAAFgwbvGOBzNMOa5obIYj/mHkhzQ+1DVvIn75eoBgAAAAAAABQIGrxFzs9oBmOUSLnmJkkpP+YfREpJ92ZjbMKPyYlqAAAAAAAAQCGgwVvk/I1m8O5dH4ms9WPuTDQ3r3vfWrvIp+mJagAAAAAAAEDeo8FbxPyMZpCxq5rq6//qy9xD0FRf/7CsXenL5EQ1AAAAAAAAIM/R4C1SfkYzWGtjSiZvluT5Mf8QWdfYm61s1I/JiWoAAAAAAABAPqPBW6T8jGZwXPPnpqamWj/mHo76+voGx+hen6YnqgEAAAAAAAB5iwZvEfI5muGtxtraR32ZewQa6+qWyto3fJmcqAYAAAAAAADkKRq8RcbvaAbH826SZP2Yf4RswBFRDQAAAAAAABhTaPAWGT+jGWScPzU0NNT7MncW1NXVNUrOnT5NT1QDAAAAAAAA8g4N3iLiZzSDkV5rro884cfc2dRcH3nCGvuyL5MT1QAAAAAAAIA8Q4O3SPgazSDbFnTNrcrPaIaebCIQ+LWkVj8mJ6oBAAAAAAAA+YQGb5HwM5rBGN0RiUSa/JjbD5vXrVsvY//o0/RENQAAAAAAACBv0OAtAn5GM1jp1aa6uqf9mNtPTXV1y6yx//FlcqIaAAAAAAAAkCdo8BY4P6MZJLUmgu4tKoxohl6SodCvJW31Y26iGgAAAAAAAJAPaPAWOD+jGRxrbt+8bt16P+YeDZvee2+D8cwffJqeqAYAAAAAAADknMl1ARi+iqqqgx05Z/syubXLmxrqrvNl7lEWrqr+gaSP+zG3lffz5vr6F/yYu+D9YnrJeVsaPrW38WaOszqwxNgPhqQKSaVB2VhAagrJvD3BeC/t63mPHp6IPfVsjZKjVdsFLQ1H7WHt/5TLHhCS3SUobW+k0pDU6shuLJFZPUHey7sb79Hzxsee+tXZimW9DmvNNxdMWjLbJj+TPjRNqbe/FI8e8GqNNg51rm9dPWnpSUrOlKTTTPx36+cmvpHNcsPXhMu/78WP/6D1jhpvtE/Q2p0DUoUjhRwpGbDaHDCqLZFWTpH33EUp++Ciy6LvjHTdsnl77zTPeWf1XlIoGz+Prs5VbN7rlyQvG9JFffy6ZcJIKVdqCRjVllq7YppNPflwKHbvdy9Qw5DWH8gttwQvaj5v9VGyO0vSnkosnzI9ftC4OUqNdK59lXhh8vT4YWXDmWswObpf5N3vLUmT5lee+Du13Ffa8Xe0623bWY9d6v0q2/VJ4l4IAAAAFIlArgvA8ITD4XL5F82wJRkv/Y1Pc486LxH7rRMs2UM+7HTuiGpYuWHDhk3ZnrtgXb9j2bmxLWfvu7XunCpjq43U662klExZStopJu20xTpH1BrnvJ+FnPcOu8r76cWJ2C3z/Gr0Xrvv+AsSa36499a671XKTu3rHa6kVC6Z8ri00xY5R9Va5wdf2urWz5/vLfyIE/35movl6691rdxdmkqCP5IS5/u5zpBcu+/48xLvXbxfKnr29rITjdQruMVKoYRROCGF26R9NsqZfaZrf3bD/NL71rrRcw+5SOtyUXo+sZKblCYmrSZGZXbfaAIn7ZFwfxq7yrsxUBb9iXuu2nJd46jL5/tFMeNeCAAAABQVIhoKlJ/RDJ682zduXDO0HTN5bP369Zvl6DafpieqoYsDr56y33XRTf/6H5tcMFUdzZoMbZCz8xITuPFrodJnVi/Qztmu7ZPzKw/7ReKdVz+l1JVV/TQ0+rNZpup5uT/5s1e24qSrAsdmu7aurGT+aAPfe/lqHeDnOpkKX7PTtCsSbz97jBI/Cqebux0cKRmQGiStTVk1JdV9Z6eVcV+TO9tNlb3w5FXae3QrLwxxmXFPGfeid6OlT/y4RhW5rmc05fP9ophxLwQAAACKDzt4C1Rjfe3Pc11DIWmqrX1J0mm5rqOYffzqqk+dYVvu21m28+FzRrKVsv8pN95fgp59MeWF3nvHJKJrA4EJLUmza8DRoSHZOdWyu0gyVjL/lXtIlVe6rPXK6NHjLtOIP94vScdcXXnyl23LH6ZK47rWNlXeP8fJPuga96WkY9Y22FTLO4lAWTRgd7DW7O9InwvLO6y0482wDXJ2+I4JLW6+2nz36bkJv940UEJO6fYK/SJ+S/zI0LeV8GudQdXMDn0ptfSej8nul24CTZL3/nTZhdMdb/G+0fgbz3TZPTn9F9NLTtjcuM+OxjtpirHfniJbYSStlzNtJ6dk0XdrYh9fWKPNQy2jbcaeEfvW6hnWHShWqFQPWfu/n1PyRCMpoFS8zaQODchtHmjuYCw54jezQkpF466zW0lbqHWgce+EksEtVlVWzv4hx86ptt5nyjp+b70l95ALgqHfXlQTP2l8jbyR1pTv8uV+ke+/t7KNeyEAAABQnGjwAhixna7aae8v2w33dm3WVMr775k2/v3ll6Ye2TayW3TjCkmLVXPkZaeHXvnaoYpfu4PsZCOpXu4u27mhP0+9Pn5E3Qg/tr7PgurDv+Bt7tbQ2FHey+c4ibOeuDj5934ue1PSk5J+9umrt//Yp2z8l/vK+5gkk5IJ/sgGF+63wGu84eLUgyOpraeJ0vJaab/xkrPCBg75xvrkmZK3MJtrDMVewadOOVzeIenO195KPnW+iZ1891xtkKRneoxfffbq2P9KL0l6adcF027+hrfl4QPl7WMkrbOBGX8PpX4gJa8YciFz7k2dL7078KCovnj1pK3p6Agj2RsCibVPXJDIXr5tv6ySTuumT9e0tmQwuFHSa5L+cOxV4eNONtE7d5adKEnPm8DxbwbjR0t63M9qcy2v7hd5/3sre7gXAgAAAMWLiAYAI/OLz5ScYjbd/iHZzo+Xz1Dq+ctCbQd3b9b0o2ZZ8reXrP/NNW75YW/IrE1Hu65S8MBp0cA5Iyltu6v3mXySt/X2HTsaGkayB9nE/RXBtsMGaGh0s3Ru8z8vjB9wxAMK3J3qSJ5NyQRP9YK3/PgaTRtJfT19S4kHlsl5xkqyMuYKr+Qn37tGO2ZzjaE4wCROHtfxvxMhpVp/amKnp5u7g3n74sh7N2j7OaulFqn949a3yz3jxOtV5mfNheTRS5uW3K7SC1s7fl95Mu6PnGBxf9Igj+8XxYx7IQAAAFDcaPACGJGDt/7zq59U6oD0Ls+pSr1zq41+fsn5ahrKPKsuqn3j1075lyNSXOpsCJ55a41Kh1vbIfb9cz8ub5d0bXso8Y+7EvEvT7tAmey03KZmWfTmCYd+41E5y9INpQ1yqxYmg5cOt7a+JOWVPGa3O2eN1CpJm4wTXpgKLdhoB/r4uE9qagJheTPSC+9pvFeu2U1rhzJF8yVrVr5oA3eMl31xsuxvSq2ubdusoA/VFqzn3UPvfFWm82FV/7LO/gfXFO+na/L5flHMuBcCAAAAxY0GL4Dhq6kJHKbY2eM6nnvvyKbudBI/XHCp6ocz3RsXRZ591gZ+u6O8uw83iVOOjcf2+VaNosOqbcEB2x2s+LfcjtqC8qJVTvzb363RgDmp/Tr7kdjvUlO+vUpma/rQX4z7ldeuUvWw5utDXCp989J1ryyxoZ+nd8g9qsAXFy7w92FGfaqOGNeoJP2y1JqY93r6Q+qZu+PSTd/55CWtBx10SesZe10au/HRYWTwFrW2/ds2yLyXfrlR2n5Zsf5vcz7fL4oZ90IAAACg6BXnPyIBjIqJodsO2EfeHunXeyr5r5pdUw8Pe0Jj7O8u3fSdvS9pO3Xc3Phf6obbgJA0PfXesfvITkm//rRS9ycv0mvDrk3S5sveXvWsDd6ZfgJWVO6E8xzn8yOZs6uYTKkkPRz48NXPGWe1VfvH9mdZ93/vqtGEbK2TkdppqVZrOjNG35DZe640aVRrGCOcLnn4RkrZ6qE30gtBPt8vihn3QgAAAKD40eAFMGwfNW3HhDuaU0ayX1XyznFzlMp1XZK0v5M4Nr1T0Mh6V9j4nyaYkTfO/uaW3dGo9p+jlcwjNnDs5ix9bDihjh2zF/3flgftuHObO9ZZp8DulwUDF2ZjjYzV1Hj/lfts+hdzi9yKBaHQwq/wEfisKp+weFJY3gfSr3eU1qZq8+PPULbl8/2imHEvBAAAAIofDV4Aw7aLlzrA7fjakZd6yHrLcllPp3vucautt1+60xCUF/2Wo+eyMfWG0GHLV1vT+aCxf8vsd/CtWcpM7dIceW1u3ZLHFbiv/SFDMr82wXO9BdorK+tkaFmq8tY3O/JhrWSeVXDO+aHSf46/KjTncBq9WXFgfM3p+3Q8+EqSPqnU0xNq5A10TaHK2/tFMeNeCAAAAIwJNHgBDM8997iTzLaH9oTktd0Y0qqc1pRW92ygXN4H0y93kF0zLqYtWZl7816x9cZ5M/1yo0zlkc0+RBcYY//sVVzwusx6SYrJGd/slfz8hHvkDnZptkQve/OdJbbkrGYpIbU3V2rl7v0XE/zzFaHxDf+5etxDq+aX/cBeHTzgiSJ+MJhfjptfedJXFL082LG7MqRU68RU8nc5Lssf+Xy/KGbcCwEAAIAxgX+Q+2BSdfUHAp75jaRPSgrluh4UtJikpQHjnVlXV9eY62K6ef11d1zI68x1nCw1rpzY/kT7XJuw9e8TJ8h27oqcJq+29XKlVJOFyWtqvI3zJ9VapWQkWRnnIWmKpKz/+kR/9M67i+dXXLmbYteXSuZfco8qWeV+RUr9Lttr9eeJS5v/WDI/vHGWojftLLtjukEXlcrrrDlBMif814YUCgVbXppvXyyTeXZX6y3bqzz63NtnKzZadRaCvWoU+lRZRWV1yvv4eJv66s5qOaGs441WI2u/a5ILVl5WpE3PPL5fFDPuhQAAAMDYQIPXBx3N3aNzXQeKQomkWSnreJJOynUxPTna9jH9cVLLtNr8eDhUykuUhpxtH/Etl2lRFjIn0+JGW9OzWcks8zRuerYm72FZ/OiFHw09etqxSn1MMs7FJnjVOdem/vrJC9Qw+NXZ8ddLmh7+Z81ey04Pvf+tGUp+u1r2Q466Z23GZcY3yRwl6ai1xv3x7VvHbdzhau+BOTZ1878uSbwwWrXmQlyB0kAisHXp/AwGpzp63l2+e0bWfkaJm0/YLTl/pS8V5od8vV8UM+6FAAAAwNhARIM/Pp7rAlBcbAG8YeBJzhG5LqIL2/3rrN7rnB7zlRkfM1Nr7o3fr/Jz3lf7bscmudM+nQjO25qlhxllqrFmxdZrLtl4/Tcv2br7nU5wv9XGubhJ5tEtMpv66ha1yUxabd2vX63Q82vnly2+82p9cDTrLRTby3vnTJP8SsvcxPceHEMPHMu3+0Ux414IAAAAFD8avP54ItcFoLgYKf92QFZX26TUkn65RZp4XnV+/EM75E7aGu3S19hgzcSWmuzd70o8lae/NpKdbbQ1W3P35d1L3n/+EQV/7XX8nB5Q4OsPXxP4pJ9rDuSPF298+ay5W6758iVbPz07vrXiQRva523jfLvBOH/YIL2T6vK9t5JZIef46bbsuccWaJ9c1ZxPjGT3V+rPR9vUMfvH22a8Nzf+p7Is7qrMS3l8vyhm3AsBAACAsYEGrw8CxvuWpAclRXNdCwpe3EiPJV2dketCepk82WuVU5d+uVFmyvnNmpjLktI2xY5paZHZmH691min26qz9ECee+5xJxpvh3RnypFN7uGoPitzD+AxTb38JZl1kpSSEzzAc3/xeM22j7znTI28my/d8Np352659atzt3zt1Etadr1VJXv/R+71zV0aeuvlVO/kldz1kRqNG2i6QhRSKnqP0zKpJN4S7O/HWc72e6/q+H5YycSNt9P+4egzbo2Sua5/YP3EKgAADfZJREFUVOTx/aKYcS8EAAAAxgYyeH3Q8TCsE3NdB+CrOXNSzfO3W22ljxu1/0PbNfqIpCdzXZqk5EbrrJJJVUlSo8wOOzVqqqS1I5753dtKw/I+lH5ZLfvulOi2RqZftlyysvnBq8IX727a7thOct5WYN+5odQPpOQCv9ceqgcvWf/6g9J5+1457dYvuVse3lfedCPpPbkf3j3kfuFlpW7PdY3ZZXWSq+RRAzZr31vx1/mTf36W4nNdyaywgUPCTfb/SYkb/azMk5zZw724ttY4oW1/T3Ak77LXh7nTOL/vF8WMeyEAAAAwBrCDF8CwvWkD/0h/VNaTcS+3gc/kuiZJUk2Nt9ZxXkiHQabkBO81blZyjMPJVz42XbZz5+HB8l64ZpR2YS5PnHX3k3Ifs2rfBXqDAnP3vFqdzzTKt8/4v3JZ5M1fOeXfqFf798fKmEVyj891Xbnywv9v786D5CzLBIA/79fHJGRISEDAgEZXSFxFDmEBhRKWWoEyHlsqCCpbiwegC7Eo0BwTpS2TDGxcUEQ8ynVXjcuCUQ4hwFZYLkGQ2sihnOEmIeEMEJLM9PHuHzONlmY5ppvaYfz9/uup7ud75uv+np556n3eb3D6aTdEcX/E0LlYkMq1QxfEtK4e5NFHczPSC9Mjz0fa8udPj/C7fsK9lXGRJ7UfTop4ru+UkX/MRm29GMvUQgAA+IugwQuM2F3l3uUPxB/+oV8a5SOvq3U4dl07rHrqovH9n1pY3aWTML+JnmVPx9BNq3KkdGaUjz65C3tPHpgHPj4lhkacU+TWZ1Prl53GfNlqtdbSmHLiykjrIyI2RGniTVE9/UvDv1cjRt+4/0OTT7nxzkiPth/fHzFtw3ldGhF/jXmqduOzl+Rxc9fF0I2onotiyoWp+i+zu7gnakS01uc/bIXwWKSpOz0aE0YSaKvGNdNfH9HTfjwt8oOTO9greDTXi7FMLQQAgLFPgxcYsfUbH7jr91G6od3xeTJKUz/fUz6hk5gHVq743FujmP2xVL754UU9P7v5tNhxJHHWDrznV7dEcW/78W9Tab/J1dKhneQ26Ws7vWX/qB/ZLpxbR2v1DQPNyzuJ+Uo9Oe+BOy+O6uL68CK163J55rM9pY9ESrnxRys3O3XEgilv+OapW37oRwt7a9v2V48ccaBHH831SC+MbbciivO6kuFr04r6Py397ygtb18zV6fy3zd6Sh/q2gFqtdaaVNzaXrFZj2LccZXYbyShds3rD5k6vJVTisj7pdZvOkltNNeLsUwtBACAsU+DFxi5WmpdGeNOb69IzBHpG7ky99xF5XeNJNzbF+y49xFpYOG4iJQjldZGetec1gj3dKz9bPCaqH5j0x+NhM+MyllzFsZ2I4r3vWMqHy899u0ZkXsjhhpex+fGmb+qvbp3jd+cywf3+/p1Udw+NJ6cimNzZfEO/TG5HvF8N0aTexfvuu3uxcCdM1qtC7ZL+ZSrc/pKfYQ3MdqyumzSlMgvNN2mpljz4cOi9WKvGdNqtdaFedJJ90dsiBj6XB6VK6fv0B+Tu3WIm3LPZc++cE2m4uRUPeYVrxKu7TPxgBg8pr0BbyWaG2c2O2zgjeZ6MZaphQAAMOZp8AIduWOnA3551R+tSByIYsK0qJz/gwWVvV5JnL0XvH6vY4t1F02LoXHyFLn1z7k+77K58fRIc7uhd+8fXhulFe3c1kTpzZ9N4y7cZXFs+4oCfW/PymeePPc774vmwe07xk+Lxu/PrjbOHmluHan9csOFefyJjw+PIT8WpTfWo3LK+OFx5U6tP/mWx+9JpSva5+2hKM+Y3lOePZJY+6R7j9s18vB7Gnm/aF07sYMx/7Fgbd/Dv7ssqmc1hxtua6M0bSBXat2Kv2rLPZavSMU97ZN8TZRnrq6UjnjZAWq14qieO8/YN1pvav/okGj+/Ii+eKTT3EZzvRjL1EIAABjbNHiBzhz+s+Z5xTafvS3SqnbzYF0U2+1UlK/sXdRz8hUvtfLzzJ16Pr9wq5OOL569anrk7VIMNQIPTvUf/1W9uaSj3GZdOnBuMfHolZGeav/onijt86P6+Bt3XdTz/k050ou9PCLi707d7h39T9y9/MPR+FQlhp4/IVrr1qSBf3jnF///VgveMW/t8sujck4rhlZC/kcuH/fRaMzoSuc0pXxps/fU1RH1GI7/3Vz98viF1UXNl7uS97zDSkct2nrW0XnTV9rnbYtoPbN/s9HZezpGXDM4rf+mKB6KGDq/50T5uP9aEPt2JfisSweWx/i5Tw3vu9qKVPrHVP3X6f2V4wZfYiXv1K9P3eZL1dN/enhuHF0aft8mRevxg4v6/N5uNOZHc70Yy9RCAAAY08ov/RSAF/f0nPseWrJw6gc/k55dtvNw02VTFL1Lo1jcUy2ddM+ivDRyXNso0r1P5NJz96XmhA1RelPKsf/49Ws+tm3KO7S7Cyki75XrF1wxWP/cqbXOR/kfmfPIbUsWbv/RT6f1v3hj5K0iIh6P4k2Lo7jojv7SLff1t5ZWI37dauQHHyhKGx5oVcatK7V27Im0RxGtD2zTWv+349Mfbgq2ReRnluX6R/vnxW87za0jKeXzT5sx5x3NVYfuHvl1jSh6StE6qFvhV89fff1Fi6b0Hx0DX26PwJ+fKnNvqpaPun9h/ukW0bpiWi5uX9bYuPagWjSiFsVJvVtOed2mmD6hiPf0rLz0k2+I/LY03AhKkVtfjcac5fPj4W7l+Fq2rnbzuov6t+n767zxx5MiimYU1bcW1W/VzxzcvzIrBjqNv2LO2gsu6p/8zU9E/cRqRKpHMe5buXr27dXKcQ8tykt6In79fCs/cncqBu8tF1u1mmlGOdLBEwefPXJK5K3a12MlWpuW5sGjL5kTD3WaU9torhdjmVoIAABjlwYv0BW39q1e8b3+Hff/RH5myR7R2rvd2Fsfafv1kY6PFMe3d4DcLqeIzfRiisiNmdE4/ahtBuf/8Nih1aPdcGPfmivrC7c94ONpw5K3R35HiqGVXmsj7b42l3aPiGi3LbYtNf7PmeUdovm7i4vmJ/vnNG7pVm6d2DD7rtWX9G/zlZ3zxm9PeBUmMi4cnPXVidVvxAeiPm/i8PfFukg7rktpdkQx+4IUUa9OyJcvilaOKGKwlTaXRTnywAm5/sUV8+rfHz+v21m+dq14y9n/edXKT3/qg9E6KEXEXVHZ8yPPtWZFNBZ3HDylfG6t9sXxlTPq70+Nk3sjSjkirYm025pIu0XEC5+YtzSHdjD9U1tGfuqsGDzqnL7mso7z+ROjuV6MZWohAACMTf4IBrrm93MfWTlvcM/9L0rlYx5M6Z7YXNdos3Jrempd8v1U37c+b3D2q9GsWdH32K0n927/N5el0gmPRHH/KxnfnRKtB96bG7Pe1rtpr7lz6qOiodF27cDxP7g6F9e/KuPItVrrJ/PWnfKj1oQD7oriysHNvJ85IuWhltCfjXinyM2do3XxeUV9nzv66t8a/xe+9+6fOfzw5tI88aQHIzZFDJ3LM1Kl7839sVNX4tdqrX/ve2bOkjzukLuj+J/my7weS5EHd43mT9aVNux2zrzuN3fbRnO9GMvUQgAAGHus4AW6q3ZV4zsRP4jzDvu3z61c/u49cmPmpJT3rEaeUYk0uRx5XDni+VLkJ7aIuG3ryNfNSvkXy+Zuuu9Vz23WyoFvRpwVtQO/e0L15v12ieb7JkfeoxJ5RjXS5BR5i0rkjeWIp3si3z0hxYp3Rl42OLDpV6Xa0E18Rp1arbF04bQvvD2euG5avMz9cV+hS+Y/dv0lEQd95Guv2/nAYuD9W6fWvuMiv7UcsUM5YmIRUU4R9XLEukrkVT2R75iS0/VfyhsuPn9+PPhq5DRWPN636ubLFm313WOi/oUiIm2IYtItuXpGqTb4oQld2nLggr4nr7ggYq+PLZiy74FF/QOTI7+7J/L0asSUUkSlFPH8uIjVlci3b5/yld9vbjz/vfNjVTeO/ZJGc70Yy9RCAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADojv8Fb8mjXgeZxH0AAAAASUVORK5CYII=";


// =====================================================================
// PDF GENERATION (jsPDF) — A4, 20mm margins throughout
// =====================================================================
const PDF_MARGIN = 20; // mm on all sides
const PAGE_WIDTH = 210; // A4 mm
const CONTENT_WIDTH = PAGE_WIDTH - (PDF_MARGIN * 2);

function buildDocumentPdf(doc, type, data, customer) {
  const pdf = new jspdf.jsPDF({ unit: 'mm', format: 'a4' });
  const left = PDF_MARGIN;
  const right = PAGE_WIDTH - PDF_MARGIN;
  let y = PDF_MARGIN;

  // --- Header: logo + document type/number ---
  try {
    pdf.addImage(LOGO_BASE64, 'PNG', left, y, 60, 13.7);
  } catch (e) { /* logo failed to embed, continue without it */ }

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(18);
  pdf.setTextColor(20, 23, 26);
  pdf.text(type === 'quote' ? 'QUOTE' : 'INVOICE', right, y + 6, { align: 'right' });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  pdf.setTextColor(100, 100, 100);
  pdf.text(type === 'quote' ? data.quote_number : data.invoice_number, right, y + 12, { align: 'right' });

  y += 22;
  pdf.setDrawColor(212, 160, 23); // gold
  pdf.setLineWidth(0.8);
  pdf.line(left, y, right, y);
  y += 8;

  // --- Business info (left) and customer info (right) ---
  const colTop = y;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.setTextColor(20, 23, 26);
  pdf.text(BUSINESS.name, left, y);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.setTextColor(90, 90, 90);
  y += 5;
  pdf.text(BUSINESS.email, left, y); y += 4.5;
  pdf.text(BUSINESS.phone, left, y); y += 4.5;
  pdf.text(BUSINESS.website, left, y);

  let yRight = colTop;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9);
  pdf.setTextColor(150, 130, 20);
  pdf.text(type === 'quote' ? 'QUOTE FOR' : 'INVOICE TO', right, yRight, { align: 'right' });
  yRight += 5;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.setTextColor(20, 23, 26);
  pdf.text(customer?.name || '—', right, yRight, { align: 'right' }); yRight += 4.5;
  pdf.setTextColor(90, 90, 90);
  const addressLines = pdf.splitTextToSize(customer?.address || '', 75);
  addressLines.forEach(line => { pdf.text(line, right, yRight, { align: 'right' }); yRight += 4.5; });
  if (customer?.phone) { pdf.text(customer.phone, right, yRight, { align: 'right' }); yRight += 4.5; }

  y = Math.max(y, yRight) + 8;

  // --- Job details ---
  if (data.job_address || data.job_description) {
    pdf.setFillColor(247, 247, 248);
    pdf.rect(left, y, CONTENT_WIDTH, 14, 'F');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8.5);
    pdf.setTextColor(90, 90, 90);
    pdf.text('JOB', left + 3, y + 5);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(20, 23, 26);
    const jobText = [data.job_description, data.job_address].filter(Boolean).join(' — ');
    const jobLines = pdf.splitTextToSize(jobText, CONTENT_WIDTH - 6);
    pdf.text(jobLines.slice(0, 2), left + 3, y + 10);
    y += 14 + 8;
  }

  // --- Date / due date row ---
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.setTextColor(90, 90, 90);
  const dateLabel = type === 'quote' ? 'Date issued' : 'Date issued';
  pdf.text(`${dateLabel}: ${formatDate(data.created_at || todayISO())}`, left, y);
  if (type === 'invoice' && data.due_date) {
    pdf.text(`Due date: ${formatDate(data.due_date)}`, right, y, { align: 'right' });
  }
  y += 8;

  // --- Line items table ---
  const tableTop = y;
  const colDesc = left + 2;
  const colQty = left + CONTENT_WIDTH - 55;
  const colUnit = left + CONTENT_WIDTH - 38;
  const colTotal = right - 2;

  pdf.setFillColor(20, 23, 26);
  pdf.rect(left, y, CONTENT_WIDTH, 8, 'F');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.setTextColor(255, 255, 255);
  pdf.text('DESCRIPTION', colDesc, y + 5.5);
  pdf.text('QTY', colQty, y + 5.5, { align: 'right' });
  pdf.text('UNIT £', colUnit, y + 5.5, { align: 'right' });
  pdf.text('TOTAL £', colTotal, y + 5.5, { align: 'right' });
  y += 8;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.setTextColor(30, 30, 30);
  const items = data.line_items || [];
  items.forEach((item, idx) => {
    const descLines = pdf.splitTextToSize(item.description || '', CONTENT_WIDTH - 60);
    const rowHeight = Math.max(7, descLines.length * 4.2 + 3);

    if (y + rowHeight > 270) { // page break safety
      pdf.addPage();
      y = PDF_MARGIN;
    }

    if (idx % 2 === 1) {
      pdf.setFillColor(250, 250, 250);
      pdf.rect(left, y, CONTENT_WIDTH, rowHeight, 'F');
    }
    pdf.setTextColor(30, 30, 30);
    pdf.text(descLines, colDesc, y + 5);
    pdf.text(String(item.qty), colQty, y + 5, { align: 'right' });
    pdf.text(Number(item.unit_price).toFixed(2), colUnit, y + 5, { align: 'right' });
    pdf.text((item.qty * item.unit_price).toFixed(2), colTotal, y + 5, { align: 'right' });
    y += rowHeight;
  });

  pdf.setDrawColor(220, 220, 220);
  pdf.setLineWidth(0.3);
  pdf.line(left, y, right, y);
  y += 8;

  // --- Totals ---
  const totalsX = right - 50;
  pdf.setFontSize(9.5);
  pdf.setTextColor(90, 90, 90);
  pdf.text('Subtotal', totalsX, y, { align: 'left' });
  pdf.text(money(data.subtotal), right, y, { align: 'right' });
  y += 6;

  if (data.cash_discount_applied) {
    pdf.setTextColor(46, 125, 50);
    pdf.text('Cash payment discount applied', totalsX, y, { align: 'left' });
    y += 6;
  }

  pdf.setTextColor(90, 90, 90);
  pdf.text(`VAT (${data.vat_rate || 0}%)`, totalsX, y, { align: 'left' });
  pdf.text(money(data.vat_amount), right, y, { align: 'right' });
  y += 8;

  pdf.setDrawColor(212, 160, 23);
  pdf.setLineWidth(0.6);
  pdf.line(totalsX - 5, y - 4, right, y - 4);

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(13);
  pdf.setTextColor(20, 23, 26);
  pdf.text('TOTAL', totalsX, y + 3, { align: 'left' });
  pdf.text(money(data.total), right, y + 3, { align: 'right' });
  y += 14;

  if (type === 'invoice' && data.amount_paid > 0) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9.5);
    pdf.setTextColor(90, 90, 90);
    pdf.text('Amount paid', totalsX, y, { align: 'left' });
    pdf.text(money(data.amount_paid), right, y, { align: 'right' });
    y += 6;
    const balance = data.total - data.amount_paid;
    pdf.setFont('helvetica', 'bold');
    if (balance > 0) { pdf.setTextColor(192, 57, 43); } else { pdf.setTextColor(46, 125, 50); }
    pdf.text('Balance due', totalsX, y, { align: 'left' });
    pdf.text(money(balance), right, y, { align: 'right' });
    y += 10;
  }

  y += 6;

  // --- Payment details (invoices only) ---
  if (type === 'invoice') {
    if (y > 245) { pdf.addPage(); y = PDF_MARGIN; }
    pdf.setFillColor(247, 247, 248);
    pdf.rect(left, y, CONTENT_WIDTH, 28, 'F');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(9);
    pdf.setTextColor(20, 23, 26);
    pdf.text('PAYMENT DETAILS', left + 4, y + 6);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(60, 60, 60);
    pdf.text(`Account name: ${BUSINESS.payeeName}`, left + 4, y + 12);
    pdf.text(`Sort code: ${BUSINESS.sortCode}`, left + 4, y + 18);
    pdf.text(`Account number: ${BUSINESS.accountNumber}`, left + 4, y + 24);

    pdf.setTextColor(90, 90, 90);
    pdf.text('Cash payments: 5% discount applied', right - 4, y + 12, { align: 'right' });
    pdf.text('Card payments: no discount', right - 4, y + 18, { align: 'right' });
    y += 28 + 8;
  }

  // --- Notes ---
  if (data.notes) {
    if (y > 260) { pdf.addPage(); y = PDF_MARGIN; }
    pdf.setFont('helvetica', 'italic');
    pdf.setFontSize(8.5);
    pdf.setTextColor(120, 120, 120);
    const noteLines = pdf.splitTextToSize('Notes: ' + data.notes, CONTENT_WIDTH);
    pdf.text(noteLines, left, y);
  }

  // --- Footer on every page ---
  const pageCount = pdf.internal.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    pdf.setPage(p);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(150, 150, 150);
    pdf.text(
      `${BUSINESS.name} · ${BUSINESS.email} · ${BUSINESS.phone}`,
      PAGE_WIDTH / 2, 287, { align: 'center' }
    );
  }

  return pdf;
}

function downloadQuotePdf(id) {
  const quote = cache.quotes.find(q => q.id === id);
  if (!quote) return;
  const customer = cache.customers.find(c => c.id === quote.customer_id);
  const pdf = buildDocumentPdf(null, 'quote', quote, customer);
  pdf.save(`${quote.quote_number}.pdf`);
}

function downloadInvoicePdf(id) {
  const invoice = cache.invoices.find(i => i.id === id);
  if (!invoice) return;
  const customer = cache.customers.find(c => c.id === invoice.customer_id);
  const pdf = buildDocumentPdf(null, 'invoice', invoice, customer);
  pdf.save(`${invoice.invoice_number}.pdf`);
}

// =====================================================================
// INIT
// =====================================================================
checkExistingSession();
