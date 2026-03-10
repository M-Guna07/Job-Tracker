// ── State ──
let jobs = [], activeStatus = 'All', activeView = 'dashboard';
let detailId = null, debTimer = null, dragId = null;

const STATUSES = ['Applied','Screening','Interview','Technical Test','Offer','Rejected','Withdrawn'];
const SCOL = {
  Applied:'#4f8ef7', Screening:'#f59e0b', Interview:'#9b59f5',
  'Technical Test':'#ec4899', Offer:'#22c55e', Rejected:'#f43f5e', Withdrawn:'#64748b'
};

// ── Init ──
document.addEventListener('DOMContentLoaded', () => {
  bindNav();
  bindMobile();
  bindModalClose();
  document.getElementById('fApplied').value = today();
  loadStats();
  loadJobs();
});

function today() {
  return new Date().toISOString().split('T')[0];
}

// ── Navigation ──
function bindNav() {
  document.querySelectorAll('.nav-link').forEach(b => {
    b.addEventListener('click', () => {
      switchView(b.dataset.view);
      document.querySelectorAll('.nav-link').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      closeMobile();
    });
  });

  document.querySelectorAll('.filter-btn').forEach(b => {
    b.addEventListener('click', () => {
      activeStatus = b.dataset.status;
      document.querySelectorAll('.filter-btn').forEach(x => x.classList.remove('active'));
      b.classList.add('active');
      switchView('applications');
      setNavActive('applications');
      loadJobs();
      closeMobile();
    });
  });
}

function setNavActive(v) {
  document.querySelectorAll('.nav-link').forEach(b => {
    b.classList.toggle('active', b.dataset.view === v);
  });
}

function switchView(v) {
  activeView = v;
  document.querySelectorAll('.view').forEach(x => x.classList.remove('active'));
  document.getElementById('view-' + v).classList.add('active');
  if (v === 'kanban') renderKanban();
  if (v === 'dashboard') loadStats();
}

function gotoStatus(s) {
  activeStatus = s;
  document.querySelectorAll('.filter-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.status === s);
  });
  switchView('applications');
  setNavActive('applications');
  loadJobs();
}

// ── Mobile ──
function bindMobile() {
  document.getElementById('menuBtn').onclick = () => {
    document.getElementById('sidebar').classList.toggle('open');
    document.getElementById('overlay').classList.toggle('show');
  };
  document.getElementById('overlay').onclick = closeMobile;
}
function closeMobile() {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('overlay').classList.remove('show');
}

// ── API ──
async function api(url, method = 'GET', body = null) {
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (body) opts.body = JSON.stringify(body);
  const r = await fetch(url, opts);
  const d = await r.json();
  if (!r.ok) throw new Error(d.error || 'Request failed');
  return d;
}

// ── Load Jobs ──
async function loadJobs() {
  const q    = document.getElementById('searchQ').value;
  const sort = document.getElementById('sortBy').value;
  const p    = new URLSearchParams({ sort, order: 'DESC' });
  if (activeStatus !== 'All') p.set('status', activeStatus);
  if (q) p.set('q', q);
  try {
    jobs = await api('/api/jobs?' + p);
    renderTable();
    document.getElementById('appSub').textContent =
      jobs.length + ' application' + (jobs.length !== 1 ? 's' : '');
    if (activeView === 'kanban') renderKanban();
  } catch (e) { toast(e.message, 'fail'); }
}

function debounceLoad() {
  clearTimeout(debTimer);
  debTimer = setTimeout(loadJobs, 280);
}

// ── Render Table ──
function renderTable() {
  const tbody = document.getElementById('jobBody');
  const empty = document.getElementById('emptyMsg');
  const tbl   = document.getElementById('jobTable');

  if (!jobs.length) {
    tbl.style.display = 'none';
    empty.classList.remove('hide');
    return;
  }
  tbl.style.display = '';
  empty.classList.add('hide');

  tbody.innerHTML = jobs.map(j => `
    <tr onclick="openDetail(${j.id})">
      <td>
        <div class="co-cell">
          <div class="co-logo">${esc(j.company[0])}</div>
          <div>
            <div class="co-name">${esc(j.company)}</div>
            <div class="co-loc">${esc(j.location || '')}</div>
          </div>
        </div>
      </td>
      <td>${esc(j.role)}</td>
      <td>${esc(j.location || '—')}</td>
      <td><span class="badge b-${j.status.split(' ')[0]}">${j.status}</span></td>
      <td><span class="pdot p-${j.priority}"></span>${j.priority}</td>
      <td>${fmtDate(j.applied_date)}</td>
      <td onclick="event.stopPropagation()">
        <div style="display:flex;gap:6px">
          <button class="btn-icon" title="Edit" onclick="openForm(${j.id})">✎</button>
          <button class="btn-icon" title="Delete" onclick="del(${j.id})">🗑</button>
          ${j.job_url
            ? `<a href="${esc(j.job_url)}" target="_blank" class="btn-icon"
                 style="text-decoration:none;display:flex;align-items:center">↗</a>`
            : ''}
        </div>
      </td>
    </tr>
  `).join('');
}

// ── Stats / Dashboard ──
async function loadStats() {
  try {
    const d = await api('/api/stats');
    document.getElementById('sTotal').textContent     = d.total;
    const bs = {};
    d.by_status.forEach(s => bs[s.status] = s.n);
    document.getElementById('sInterview').textContent = bs['Interview'] || 0;
    document.getElementById('sOffer').textContent     = bs['Offer']     || 0;
    document.getElementById('sRejected').textContent  = bs['Rejected']  || 0;

    // sidebar badges
    document.getElementById('fb-All').textContent = d.total;
    d.by_status.forEach(s => {
      const el = document.getElementById('fb-' + s.status.split(' ')[0]);
      if (el) el.textContent = s.n;
    });

    // recent list
    const rl = document.getElementById('recList');
    rl.innerHTML = d.recent.length
      ? d.recent.map(j => `
          <div class="rec-item" onclick="openDetail(${j.id})">
            <div>
              <div class="rec-co">${esc(j.company)}</div>
              <div class="rec-role">${esc(j.role)}</div>
            </div>
            <span class="badge b-${j.status.split(' ')[0]}">${j.status}</span>
          </div>`).join('')
      : '<p style="color:var(--muted);font-size:13px">No applications yet.</p>';

    // bar chart
    const bc  = document.getElementById('barChart');
    const mx  = Math.max(...d.by_status.map(s => s.n), 1);
    bc.innerHTML = d.by_status.length
      ? d.by_status.map(s => `
          <div class="bar-row">
            <span class="bar-lbl">${s.status}</span>
            <div class="bar-bg">
              <div class="bar-fill"
                style="width:${(s.n / mx * 100).toFixed(1)}%;background:${SCOL[s.status] || 'var(--teal)'}">
              </div>
            </div>
            <span class="bar-n">${s.n}</span>
          </div>`).join('')
      : '<p style="color:var(--muted);font-size:13px">No data yet.</p>';
  } catch (e) { console.error('Stats error', e); }
}

// ── Kanban ──
function renderKanban() {
  const grp = {};
  STATUSES.forEach(s => grp[s] = []);
  jobs.forEach(j => { if (grp[j.status]) grp[j.status].push(j); });

  document.getElementById('kanban').innerHTML = STATUSES.map(s => `
    <div class="k-col">
      <div class="k-head" style="border-top:3px solid ${SCOL[s]}">
        <span class="k-title">${s}</span>
        <span class="k-count">${grp[s].length}</span>
      </div>
      <div class="k-body" data-status="${s}"
           ondragover="event.preventDefault()"
           ondragenter="this.classList.add('over')"
           ondragleave="this.classList.remove('over')"
           ondrop="onDrop(event, this)">
        ${grp[s].map(j => `
          <div class="k-card" draggable="true" data-id="${j.id}"
               ondragstart="dragId=${j.id}; this.classList.add('dragging')"
               ondragend="this.classList.remove('dragging')"
               onclick="openDetail(${j.id})">
            <div class="k-company">${esc(j.company)}</div>
            <div class="k-role">${esc(j.role)}</div>
            <div class="k-foot">
              <span class="pdot p-${j.priority}"></span>
              <span style="font-size:10px;color:var(--muted);font-family:var(--mono)">
                ${fmtDate(j.applied_date)}
              </span>
            </div>
          </div>`).join('')}
      </div>
    </div>`).join('');
}

async function onDrop(e, col) {
  e.preventDefault();
  col.classList.remove('over');
  const ns = col.dataset.status;
  if (!dragId || !ns) return;
  const j = jobs.find(x => x.id === dragId);
  if (!j || j.status === ns) return;
  try {
    await api('/api/jobs/' + dragId, 'PUT', { ...j, status: ns });
    toast('Moved to ' + ns, 'ok');
    await loadJobs();
    loadStats();
  } catch (e) { toast(e.message, 'fail'); }
}

// ── Detail Modal ──
async function openDetail(id) {
  try {
    const { job: j, events } = await api('/api/jobs/' + id);
    detailId = id;
    document.getElementById('dtTitle').textContent = j.company;
    document.getElementById('dtSub').textContent   = j.role + (j.location ? ' · ' + j.location : '');

    const fields = [
      ['Status',   `<span class="badge b-${j.status.split(' ')[0]}">${j.status}</span>`],
      ['Priority', `<span class="pdot p-${j.priority}"></span>${j.priority}`],
      ['Job Type', j.job_type  || '—'],
      ['Salary',   j.salary    || '—'],
      ['Applied',  fmtDate(j.applied_date)],
      ['Follow-up',fmtDate(j.followup_date)],
      ['Contact',  j.contact_name  || '—'],
      ['Email',    j.contact_email
        ? `<a href="mailto:${esc(j.contact_email)}" style="color:var(--teal)">${esc(j.contact_email)}</a>`
        : '—'],
    ];

    document.getElementById('dtGrid').innerHTML = fields.map(([l, v]) => `
      <div class="df"><label>${l}</label><div class="dv">${v}</div></div>`).join('');

    document.getElementById('dtNotes').innerHTML = j.notes
      ? `<strong style="font-size:10px;text-transform:uppercase;letter-spacing:.06em;color:var(--dim)">Notes</strong>
         <p style="margin-top:7px">${esc(j.notes)}</p>`
      : '<span style="color:var(--dim);font-size:12px">No notes added.</span>';

    renderTl(events);
    document.getElementById('detailModal').classList.remove('hide');
  } catch (e) { toast(e.message, 'fail'); }
}

function closeDetail() {
  document.getElementById('detailModal').classList.add('hide');
  detailId = null;
}

function renderTl(evs) {
  const tl = document.getElementById('tlList');
  tl.innerHTML = evs.length
    ? evs.map(e => `
        <div class="tl-item">
          <div class="tl-kind">${esc(e.kind)}</div>
          ${e.detail ? `<div class="tl-detail">${esc(e.detail)}</div>` : ''}
          <div class="tl-time">${fmtDT(e.happened)}</div>
        </div>`).join('')
    : '<p style="color:var(--muted);font-size:12px">No events yet.</p>';
}

async function addEvent() {
  const note = document.getElementById('tlNote').value.trim();
  const kind = document.getElementById('tlKind').value;
  if (!detailId) return;
  try {
    await api('/api/jobs/' + detailId + '/events', 'POST', { kind, detail: note });
    document.getElementById('tlNote').value = '';
    const { events } = await api('/api/jobs/' + detailId);
    renderTl(events);
    toast('Event added', 'ok');
  } catch (e) { toast(e.message, 'fail'); }
}

function editFromDetail()   { closeDetail(); openForm(detailId); }
async function deleteFromDetail() { await del(detailId); closeDetail(); }

// ── Form Modal ──
function openForm(id = null) {
  document.getElementById('formTitle').textContent = id ? 'Edit Application' : 'Add Application';
  document.getElementById('saveBtn').textContent   = id ? 'Update' : 'Save';
  document.getElementById('fId').value = id || '';

  if (id) {
    const j = jobs.find(x => x.id === id);
    if (j) {
      document.getElementById('fCompany').value  = j.company       || '';
      document.getElementById('fRole').value     = j.role          || '';
      document.getElementById('fLocation').value = j.location      || '';
      document.getElementById('fJobType').value  = j.job_type      || 'Full-time';
      document.getElementById('fStatus').value   = j.status        || 'Applied';
      document.getElementById('fPriority').value = j.priority      || 'Medium';
      document.getElementById('fApplied').value  = (j.applied_date || '').split(' ')[0] || '';
      document.getElementById('fFollowup').value = j.followup_date || '';
      document.getElementById('fSalary').value   = j.salary        || '';
      document.getElementById('fUrl').value      = j.job_url       || '';
      document.getElementById('fCName').value    = j.contact_name  || '';
      document.getElementById('fCEmail').value   = j.contact_email || '';
      document.getElementById('fNotes').value    = j.notes         || '';
    }
  } else {
    document.getElementById('jobForm').reset();
    document.getElementById('fApplied').value = today();
  }
  document.getElementById('formModal').classList.remove('hide');
}

function closeForm() {
  document.getElementById('formModal').classList.add('hide');
}

function bindModalClose() {
  document.getElementById('formModal').addEventListener('click', e => {
    if (e.target === e.currentTarget) closeForm();
  });
  document.getElementById('detailModal').addEventListener('click', e => {
    if (e.target === e.currentTarget) closeDetail();
  });
}

async function submitForm(e) {
  e.preventDefault();
  const id   = document.getElementById('fId').value;
  const body = {
    company:       document.getElementById('fCompany').value.trim(),
    role:          document.getElementById('fRole').value.trim(),
    location:      document.getElementById('fLocation').value.trim(),
    job_type:      document.getElementById('fJobType').value,
    status:        document.getElementById('fStatus').value,
    priority:      document.getElementById('fPriority').value,
    applied_date:  document.getElementById('fApplied').value,
    followup_date: document.getElementById('fFollowup').value,
    salary:        document.getElementById('fSalary').value.trim(),
    job_url:       document.getElementById('fUrl').value.trim(),
    contact_name:  document.getElementById('fCName').value.trim(),
    contact_email: document.getElementById('fCEmail').value.trim(),
    notes:         document.getElementById('fNotes').value.trim(),
  };
  try {
    if (id) await api('/api/jobs/' + id, 'PUT', body);
    else    await api('/api/jobs', 'POST', body);
    closeForm();
    toast(id ? 'Application updated!' : 'Application added!', 'ok');
    await loadJobs();
    loadStats();
  } catch (e) { toast(e.message, 'fail'); }
}

async function del(id) {
  if (!confirm('Delete this application?')) return;
  try {
    await api('/api/jobs/' + id, 'DELETE');
    toast('Deleted', 'ok');
    await loadJobs();
    loadStats();
  } catch (e) { toast(e.message, 'fail'); }
}

// ── Helpers ──
function esc(s) {
  return String(s || '')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function fmtDate(d) {
  if (!d) return '—';
  const dt = new Date(d);
  return isNaN(dt) ? d : dt.toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric' });
}
function fmtDT(d) {
  if (!d) return '';
  const dt = new Date(d);
  return isNaN(dt) ? d : dt.toLocaleString('en-US', { month:'short', day:'numeric', hour:'2-digit', minute:'2-digit' });
}

let tTimer;
function toast(msg, type = 'ok') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className   = type;
  clearTimeout(tTimer);
  tTimer = setTimeout(() => t.className = 'hide', 3000);
}
