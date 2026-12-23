'use strict';
/*
  แอปค่าใช้จ่ายไซต์งาน

  สารบัญ
    1. ค่าคงที่ (ประเภท หมวด คำที่ใช้เดา)
    2. ข้อมูลและการบันทึกลงเครื่อง
    3. ตัวช่วยทั่วไป (ตัวเลข วันที่ ข้อความ)
    4. แยกข้อความจากช่องพิมพ์เร็ว
    5. คำนวณยอด
    6. หน้าจอ
    7. หน้าต่างกรอกข้อมูล / ถามยืนยัน
    8. หน้าตรวจก่อนบันทึก
    9. ส่งออก PDF และ Excel
   10. สำรอง / กู้คืน
   11. ปุ่มทั้งหมด และเริ่มทำงาน

  แก้ไฟล์นี้แล้วต้องเปลี่ยนเลข VERSION ใน sw.js ด้วย
*/

/* ==================== 1. ค่าคงที่ ==================== */

const STORAGE_KEY = 'site-expenses-data';

const GOODS = 'ของ';
const LABOR = 'แรง';
const LABOR_WORDS = ['แรง', 'คนงาน', 'เหมา'];

const JOB_KINDS = ['งานหลัก', 'งานเพิ่ม'];
const PAYMENT_KINDS = ['มัดจำ', 'งวด'];

// หมวด และคำที่ใช้เดา (เพิ่มคำใหม่ต่อท้ายได้เลย ใช้ตัวพิมพ์เล็กสำหรับภาษาอังกฤษ)
const OTHER = 'อื่น ๆ';
const CATEGORIES = {
  'ปูน/อิฐ/ทราย': ['ปูน', 'อิฐ', 'ทราย', 'หิน', 'บล้อก', 'บล็อก', 'บล้อค'],
  'เหล็ก': ['เหล็ก', 'เหล่ก', 'เหล้ก', 'เหล๋ก', 'ดหล้ก', 'ลวดเชื่อม'],
  'ไฟ': ['ไฟ', 'led', 'ปลั้ก', 'ปลั๊ก'],
  'ประปา/ท่อ': ['ท่อ', 'ปะปา', 'ประปา', 'ถังดัก'],
  'สี': ['สี'],
  'ฝ้า/ระแนง': ['ฝ้า', 'ระแนง', 'แผ่นวีวา'],
  'พื้น/กระเบื้อง': ['กระเบื้อง', 'spc', 'ยาแนว'],
  'กันซึม': ['กันซึม'],
  'ขนขยะ': ['ขยะ'],
  'ขนส่ง/รถ': ['ขนส่ง', 'ขนไม้', 'ค่ารถ'],
  'เครื่องมือ/วัสดุสิ้นเปลือง': [
    'ใบตัด', 'ดอกเจาะ', 'หัวเจาะ', 'น็อต', 'น้อต', 'น้อค', 'กาว',
    'บลูชีท', 'สแลม', 'อุปกร', 'กระสอบ',
  ],
  [OTHER]: [],
};

const NO_PRICE = 'ยังไม่ระบุราคาจ้าง';

/* ==================== 2. ข้อมูลและการบันทึกลงเครื่อง ==================== */
/*
  data.sites    = [{ id, name }]
  data.expenses = [{ id, siteId, name, amount, type, category, date, note }]
  data.jobs     = [{ id, siteId, name, kind, price }]        price เป็น null = ยังไม่ระบุ
  data.payments = [{ id, jobId, amount, kind, date, note }]
  วันที่เก็บเป็นข้อความ 'ปี ค.ศ.-เดือน-วัน' เช่น '2026-12-23' หรือ '' ถ้าไม่มี
*/
let data = loadData();

function emptyData() {
  return { sites: [], expenses: [], jobs: [], payments: [] };
}

function loadData() {
  let text = null;
  try {
    text = localStorage.getItem(STORAGE_KEY);
    return text ? checkData(JSON.parse(text)) : emptyData();
  } catch (error) {
    // ข้อมูลอ่านไม่ออก: เก็บของเดิมไว้อีกชื่อหนึ่งก่อน จะได้ไม่ถูกเขียนทับหาย
    if (text) localStorage.setItem(STORAGE_KEY + '-broken', text);
    setTimeout(() => showMessage('อ่านข้อมูลในเครื่องไม่ได้ กรุณากู้คืนจากไฟล์สำรอง'), 0);
    return emptyData();
  }
}

// แก้ข้อมูลทุกครั้งต้องผ่านฟังก์ชันนี้: แก้ -> บันทึกลงเครื่อง -> วาดหน้าจอใหม่
// คืนค่า true ถ้าบันทึกสำเร็จ
function changeData(edit) {
  let saved = true;
  edit();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (error) {
    saved = false;
    data = loadData(); // กลับไปใช้ข้อมูลล่าสุดที่บันทึกได้จริง
    showMessage('บันทึกไม่สำเร็จ พื้นที่เก็บข้อมูลในเครื่องอาจเต็ม\nข้อมูลก่อนหน้านี้ยังอยู่ครบ');
  }
  render();
  return saved;
}

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function findById(list, id) {
  return list.find((item) => item.id === id);
}

// ตรวจว่าข้อมูลครบและถูกรูปแบบ ใช้ทั้งตอนเปิดแอปและตอนกู้คืน ถ้าผิดจะ throw
function checkData(d) {
  const isText = (value) => typeof value === 'string';
  const isMoney = (value) => typeof value === 'number' && isFinite(value) && value > 0;
  const isDate = (value) => isText(value) && /^(\d{4}-\d{2}-\d{2})?$/.test(value);
  const idsOf = (list) => new Set(list.map((item) => item.id));
  const must = (ok) => { if (!ok) throw new Error('ข้อมูลในไฟล์ไม่ครบหรือไม่ถูกรูปแบบ'); };

  must(d && [d.sites, d.expenses, d.jobs, d.payments].every(Array.isArray));
  for (const list of [d.sites, d.expenses, d.jobs, d.payments]) {
    must(list.every((item) => item && isText(item.id) && item.id));
    must(idsOf(list).size === list.length); // id ห้ามซ้ำ
  }

  const siteIds = idsOf(d.sites);
  const jobIds = idsOf(d.jobs);
  must(d.sites.every((s) => isText(s.name)));
  must(d.expenses.every((e) => siteIds.has(e.siteId) && isText(e.name) && isMoney(e.amount)
    && [GOODS, LABOR].includes(e.type) && isText(e.category) && isDate(e.date) && isText(e.note)));
  must(d.jobs.every((j) => siteIds.has(j.siteId) && isText(j.name)
    && JOB_KINDS.includes(j.kind) && (j.price === null || isMoney(j.price))));
  must(d.payments.every((p) => jobIds.has(p.jobId) && isMoney(p.amount)
    && PAYMENT_KINDS.includes(p.kind) && isDate(p.date) && isText(p.note)));
  return d;
}

/* ==================== 3. ตัวช่วยทั่วไป ==================== */

// กันข้อความที่ผู้ใช้พิมพ์ไปปนกับ HTML ต้องครอบทุกครั้งที่ใส่ข้อความผู้ใช้ลงหน้าจอ
function esc(text) {
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(text).replace(/[&<>"']/g, (char) => map[char]);
}

// ปัดเหลือ 2 ตำแหน่ง กันเศษทศนิยมจากการบวก
function round2(number) {
  return Math.round(number * 100) / 100;
}

function sum(numbers) {
  return round2(numbers.reduce((total, number) => total + number, 0));
}

// 12345 -> '12,345'
function money(number) {
  return number.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

// '12,345' -> 12345   ถ้าไม่ใช่ยอดเงินที่มากกว่า 0 คืน null
function readMoney(text) {
  const clean = String(text).replace(/[,\s]/g, '');
  if (!/^\d+(\.\d+)?$/.test(clean)) return null;
  const number = round2(Number(clean));
  return number > 0 ? number : null;
}

// วันนี้ตามเวลาในเครื่อง
function today() {
  const now = new Date();
  const two = (number) => String(number).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

// '2026-12-23' -> '23 ธ.ค. 2569'
function thaiDate(date) {
  if (!date) return '';
  const months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const [year, month, day] = date.split('-').map(Number);
  return `${day} ${months[month - 1]} ${year + 543}`;
}

// ล่าสุดอยู่บน: วันที่ใหม่ก่อน, วันเดียวกันดูว่าเพิ่มทีหลังอยู่บน, ไม่มีวันที่อยู่ล่างสุด
function newestFirst(list) {
  return list
    .map((item, order) => ({ item, order }))
    .sort((a, b) => b.item.date.localeCompare(a.item.date) || b.order - a.order)
    .map((entry) => entry.item);
}

/* ==================== 4. แยกข้อความจากช่องพิมพ์เร็ว ==================== */

// 'เหล็ก880(22กค)' -> { name: 'เหล็ก', amount: 880, note: '22กค', ... }
function parseLine(line) {
  // กติกา 1: ข้อความในวงเล็บย้ายไปเป็นหมายเหตุ
  const notes = [];
  let text = line.replace(/\(([^()]*)\)/g, (whole, inside) => {
    if (inside.trim()) notes.push(inside.trim());
    return ' ';
  });

  // กติกา 2: ตัดเครื่องหมายท้ายบรรทัด และจุลภาคในตัวเลข
  text = text.replace(/(\.-|บาท|[.;\s])+$/, '').trim();
  text = text.replace(/(\d),(?=\d{3}(?!\d))/g, '$1');

  // กติกา 3: ตัวเลขชุดสุดท้ายคือยอดเงิน ที่เหลือคือชื่อ
  const match = text.match(/^(.*?)(\d+(?:\.\d+)?)(\D*)$/);
  const before = match ? match[1] : text;
  const after = match ? match[3].trim() : '';

  return {
    line: line.trim(),
    name: (before.trim() + (after ? ' ' + after : '')).trim(),
    amount: match ? readMoney(match[2]) : null,
    note: notes.join(' '),
    floorWarning: /ชั้น$/.test(before),   // เช่น ชั้น22000
    afterWarning: after,                  // เช่น ทราย3คิว -> 'คิว'
  };
}

function parseText(text) {
  return text.split('\n').filter((line) => line.trim()).map(parseLine);
}

function guessType(name) {
  return LABOR_WORDS.some((word) => name.includes(word)) ? LABOR : GOODS;
}

// ใช้หมวดของคำที่พบก่อนในชื่อ
function guessCategory(name) {
  const text = name.toLowerCase();
  let best = OTHER;
  let bestPosition = Infinity;
  for (const [category, words] of Object.entries(CATEGORIES)) {
    for (const word of words) {
      const position = text.indexOf(word);
      if (position >= 0 && position < bestPosition) {
        best = category;
        bestPosition = position;
      }
    }
  }
  return best;
}

// คำเตือนของ 1 รายการในหน้าตรวจ (คิดใหม่ทุกครั้งที่ผู้ใช้แก้)
function rowWarnings(row) {
  const warnings = [];
  if (row.amount === null) warnings.push('ไม่มียอดเงิน');
  if (!row.name.trim()) warnings.push('ไม่มีชื่อรายการ');
  if (/\d{3}/.test(row.name)) warnings.push('ในชื่อมีเลข 3 หลักขึ้นไป อาจมี 2 รายการในบรรทัดเดียว');
  if (row.floorWarning) warnings.push('มีคำว่า "ชั้น" ติดกับยอดเงิน เลขแรกอาจเป็นเลขชั้น');
  if (row.afterWarning) warnings.push(`มีข้อความ "${row.afterWarning}" ต่อท้ายตัวเลข เลขนี้อาจไม่ใช่ยอดเงิน`);
  return warnings;
}

/* ==================== 5. คำนวณยอด ==================== */

function expensesOf(siteId) {
  return data.expenses.filter((expense) => expense.siteId === siteId);
}

function expenseSummary(siteId) {
  const list = expensesOf(siteId);
  const totalOf = (items) => sum(items.map((expense) => expense.amount));
  const names = [...new Set(list.map((expense) => expense.category))];
  return {
    goods: totalOf(list.filter((expense) => expense.type === GOODS)),
    labor: totalOf(list.filter((expense) => expense.type === LABOR)),
    total: totalOf(list),
    categories: names
      .map((name) => ({ name, total: totalOf(list.filter((expense) => expense.category === name)) }))
      .sort((a, b) => b.total - a.total),
  };
}

// ค้าง = ราคาจ้าง − รับแล้ว   (balance เป็น null = ยังไม่ระบุราคาจ้าง, ติดลบ = รับเกิน)
function jobSummary(siteId) {
  const jobs = data.jobs
    .filter((job) => job.siteId === siteId)
    .sort((a, b) => JOB_KINDS.indexOf(a.kind) - JOB_KINDS.indexOf(b.kind))
    .map((job) => {
      const payments = data.payments.filter((payment) => payment.jobId === job.id);
      const received = sum(payments.map((payment) => payment.amount));
      const balance = job.price === null ? null : round2(job.price - received);
      return { ...job, payments, received, balance };
    });

  // ยอดค้างรวมนับเฉพาะงานที่มีราคาจ้าง
  const priced = jobs.filter((job) => job.price !== null);
  const unpriced = jobs.filter((job) => job.price === null);
  return {
    jobs,
    price: priced.length ? sum(priced.map((job) => job.price)) : null,
    received: sum(jobs.map((job) => job.received)),
    balance: priced.length ? sum(priced.map((job) => job.balance)) : null,
    unpricedCount: unpriced.length,
    unpricedReceived: sum(unpriced.map((job) => job.received)),
  };
}

function balanceText(balance) {
  if (balance === null) return NO_PRICE;
  if (balance < 0) return `รับเกิน ${money(-balance)} บาท`;
  return money(balance);
}

// ข้อความกำกับเมื่อบางงานยังไม่มีราคาจ้าง
function unpricedText(summary) {
  if (!summary.unpricedCount) return '';
  let text = `มี ${summary.unpricedCount} งาน${NO_PRICE}`;
  if (summary.balance !== null) text += ' ไม่รวมในยอดค้าง';
  if (summary.unpricedReceived) text += ` (งานเหล่านี้รับเงินแล้ว ${money(summary.unpricedReceived)})`;
  return text;
}

/* ==================== 6. หน้าจอ ==================== */
/*
  ที่อยู่หน้าจออยู่หลังเครื่องหมาย # เพื่อให้ปุ่มย้อนกลับของ Android ใช้ได้
    #                      หน้าแรก
    #site/<id>/expenses    รายจ่าย
    #site/<id>/jobs        งานจ้าง/รับเงิน
    #site/<id>/summary     สรุป
*/
const TABS = { expenses: 'รายจ่าย', jobs: 'งานจ้าง/รับเงิน', summary: 'สรุป' };

const headerBox = document.getElementById('header');
const mainBox = document.getElementById('main');
const bottomBox = document.getElementById('bottom');

const drafts = {}; // ข้อความที่พิมพ์ค้างไว้ของแต่ละไซต์

function currentPage() {
  const [, siteId, tab] = location.hash.slice(1).split('/');
  const site = findById(data.sites, siteId);
  return { site, tab: TABS[tab] ? tab : 'expenses' };
}

function render() {
  const { site, tab } = currentPage();
  if (!site) return renderHome();

  headerBox.innerHTML = `
    <button class="back" data-action="go-home" aria-label="กลับหน้าแรก">‹</button>
    <h1>${esc(site.name)}</h1>
    <button data-action="edit-site" data-id="${esc(site.id)}">แก้ไข</button>`;

  bottomBox.innerHTML = '<div class="bottom-inner">' + Object.entries(TABS).map(([key, label]) => `
    <button class="tab" data-action="open-tab" data-tab="${key}" ${key === tab ? 'aria-current="page"' : ''}>${label}</button>`
  ).join('') + '</div>';

  if (tab === 'expenses') renderExpenses(site);
  if (tab === 'jobs') renderJobs(site);
  if (tab === 'summary') renderSummary(site);
}

// 1 แถว: ชื่ออยู่ซ้าย ยอดเงินอยู่ขวา
function pairRow(label, value, className = '') {
  return `<div class="pair ${className}"><span>${label}</span><span class="money">${value}</span></div>`;
}

function balanceRow(label, balance, className = '') {
  const color = balance === null ? 'unknown' : balance < 0 ? 'over' : balance > 0 ? 'due' : '';
  return `<div class="pair ${className}"><span>${label}</span><span class="${color}">${balanceText(balance)}</span></div>`;
}

/* ---------- หน้าแรก ---------- */
function renderHome() {
  headerBox.innerHTML = '<h1>ค่าใช้จ่ายไซต์งาน</h1>';

  const cards = data.sites.map((site) => {
    const summary = jobSummary(site.id);
    const hint = summary.balance === null ? '' : unpricedText(summary);
    return `
      <button class="card site" data-action="open-site" data-id="${esc(site.id)}">
        <h2>${esc(site.name)}</h2>
        ${pairRow('รายจ่ายรวม', money(expenseSummary(site.id).total))}
        ${summary.jobs.length
          ? balanceRow('ค้างรับ', summary.balance)
          : '<div class="pair"><span>ค้างรับ</span><span class="unknown">ยังไม่มีงานจ้าง</span></div>'}
        ${hint ? `<span class="note">${hint}</span>` : ''}
      </button>`;
  }).join('');

  mainBox.innerHTML = `
    ${cards || '<p class="empty">ยังไม่มีไซต์ กด "เพิ่มไซต์" ด้านล่างเพื่อเริ่ม<br>หรือกู้คืนจากไฟล์สำรอง</p>'}
    <div class="buttons">
      <button data-action="backup">สำรองข้อมูล</button>
      <button data-action="restore">กู้คืนข้อมูล</button>
    </div>`;

  bottomBox.innerHTML = `
    <div class="bottom-inner pad"><button class="primary wide" data-action="add-site">+ เพิ่มไซต์</button></div>`;
}

/* ---------- แท็บรายจ่าย ---------- */
function renderExpenses(site) {
  const list = newestFirst(expensesOf(site.id));
  const total = sum(list.map((expense) => expense.amount));

  const items = list.map((expense) => {
    const details = [thaiDate(expense.date), expense.category, expense.note].filter(Boolean).join(' · ');
    return `
      <button class="item" data-action="edit-expense" data-id="${esc(expense.id)}">
        <span>${esc(expense.name)}
          <small><span class="tag ${expense.type === LABOR ? 'labor' : ''}">${expense.type}</span> ${esc(details)}</small>
        </span>
        <b>${money(expense.amount)}</b>
      </button>`;
  }).join('');

  mainBox.innerHTML = `
    <div class="card">
      <label class="field"><span>จดรายจ่าย 1 บรรทัดต่อ 1 รายการ</span>
        <textarea id="quick-text" rows="3" autocapitalize="off" autocorrect="off" spellcheck="false"
          placeholder="ปูน550&#10;ขนขยะ2เที่ยว2400">${esc(drafts[site.id] || '')}</textarea>
      </label>
      <button class="primary wide" data-action="open-preview">ตรวจและบันทึก</button>
    </div>
    ${list.length
      ? `<div class="list"><div class="list-head pair"><span>${list.length} รายการ</span><span>${money(total)}</span></div>${items}</div>`
      : '<p class="empty">ยังไม่มีรายจ่าย</p>'}`;
}

/* ---------- แท็บงานจ้าง/รับเงิน ---------- */
function renderJobs(site) {
  const cards = jobSummary(site.id).jobs.map((job) => {
    const payments = newestFirst(job.payments).map((payment) => `
      <button class="item" data-action="edit-payment" data-id="${esc(payment.id)}">
        <span>${payment.kind}
          <small>${esc([thaiDate(payment.date), payment.note].filter(Boolean).join(' · '))}</small>
        </span>
        <b>${money(payment.amount)}</b>
      </button>`).join('');
    return `
      <section class="card">
        <div class="preview-head">
          <h2>${esc(job.name)} <span class="tag ${job.kind === JOB_KINDS[1] ? 'extra' : ''}">${job.kind}</span></h2>
          <button data-action="edit-job" data-id="${esc(job.id)}">แก้ไข</button>
        </div>
        ${job.price === null
          ? `<div class="pair"><span>ราคาจ้าง</span><span class="unknown">${NO_PRICE}</span></div>`
          : pairRow('ราคาจ้าง', money(job.price))}
        ${pairRow('รับแล้ว', money(job.received))}
        ${job.price === null ? '' : balanceRow('ค้าง', job.balance, 'total')}
        ${payments ? `<div class="payments">${payments}</div>` : ''}
        <button class="wide" data-action="add-payment" data-id="${esc(job.id)}">+ รับเงิน</button>
      </section>`;
  }).join('');

  mainBox.innerHTML = `
    ${cards || '<p class="empty">ยังไม่มีงานจ้าง</p>'}
    <button class="primary wide" data-action="add-job">+ เพิ่มงานจ้าง</button>`;
}

/* ---------- แท็บสรุป ---------- */
function renderSummary(site) {
  const expenses = expenseSummary(site.id);
  const work = jobSummary(site.id);

  mainBox.innerHTML = `
    <section class="card">
      <h2>รายจ่าย</h2>
      ${pairRow('ค่าของ', money(expenses.goods))}
      ${pairRow('ค่าแรง', money(expenses.labor))}
      ${pairRow('รวมทั้งหมด', money(expenses.total), 'total')}
    </section>

    ${expenses.categories.length ? `
    <section class="card">
      <h2>แยกตามหมวด</h2>
      ${expenses.categories.map((category) => pairRow(esc(category.name), money(category.total))).join('')}
    </section>` : ''}

    <section class="card">
      <h2>รับเงิน</h2>
      ${work.jobs.length ? `
        ${work.jobs.map((job) => `<div>
          <h3>${esc(job.name)} <span class="tag ${job.kind === JOB_KINDS[1] ? 'extra' : ''}">${job.kind}</span></h3>
          ${job.price === null ? '' : pairRow('ราคาจ้าง', money(job.price))}
          ${pairRow('รับแล้ว', money(job.received))}
          ${balanceRow('ค้าง', job.balance)}
        </div>`).join('')}
        ${work.price === null ? '' : pairRow('ราคาจ้างรวม', money(work.price), 'total')}
        ${pairRow('รับแล้วรวม', money(work.received))}
        ${balanceRow('ค้างรวมทั้งไซต์', work.balance)}
        ${unpricedText(work) ? `<p class="hint-warn">${unpricedText(work)}</p>` : ''}`
      : '<p class="note">ยังไม่มีงานจ้าง</p>'}
    </section>

    <section class="card">
      <h2>ส่งออก</h2>
      <label class="check"><input type="checkbox" id="include-expenses"> รวมรายการค่าใช้จ่าย</label>
      <p class="note" id="export-hint"></p>
      <div class="buttons">
        <button class="primary" data-action="export-pdf">PDF</button>
        <button class="primary" data-action="export-excel">Excel</button>
      </div>
    </section>`;
  updateExportHint();
}

function updateExportHint() {
  const checked = document.getElementById('include-expenses').checked;
  const hint = document.getElementById('export-hint');
  hint.textContent = checked
    ? 'ไฟล์จะมีต้นทุนทั้งหมด ตรวจให้ดีก่อนส่งให้เจ้าของบ้าน'
    : 'ไฟล์จะมีเฉพาะงานจ้าง รับแล้ว และค้างชำระ';
  hint.className = checked ? 'hint-warn' : 'note';
}

/* ==================== 7. หน้าต่างกรอกข้อมูล / ถามยืนยัน ==================== */

const formDialog = document.getElementById('form-dialog');
const formBox = document.getElementById('form');
let formSettings = null;

/*
  เปิดหน้าต่างกรอกข้อมูล
    title     หัวข้อ
    fields    HTML ของช่องกรอก
    onSave    รับค่าที่กรอก คืนข้อความเตือนถ้ากรอกผิด คืน undefined ถ้าผ่าน
    onDelete  ถ้ามี จะแสดงปุ่มลบ (ฟังก์ชันต้องถามยืนยันเอง คืน true ถ้าลบแล้ว)
*/
function openForm(settings) {
  formSettings = settings;
  formBox.innerHTML = `
    <h2>${settings.title}</h2>
    ${settings.fields}
    <p class="form-error" role="alert" hidden></p>
    <div class="buttons">
      <button type="button" data-action="close-form">ยกเลิก</button>
      <button type="submit" class="primary">บันทึก</button>
    </div>
    ${settings.onDelete ? '<button type="button" class="danger" data-action="delete-in-form">ลบ</button>' : ''}`;
  formDialog.showModal();
  formDialog.scrollTop = 0;
}

formBox.addEventListener('submit', (event) => {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(formBox));
  for (const key in values) values[key] = values[key].trim();
  const problem = formSettings.onSave(values);
  if (problem) {
    const errorBox = formBox.querySelector('.form-error');
    errorBox.textContent = problem;
    errorBox.hidden = false;
  } else {
    formDialog.close();
  }
});

/* ---------- ช่องกรอกแต่ละแบบ ---------- */
function textField(name, label, value = '') {
  return `<label class="field"><span>${label}</span><input name="${name}" value="${esc(value)}"></label>`;
}

function moneyField(name, label, value) {
  const text = value === null || value === undefined ? '' : money(value);
  return `<label class="field"><span>${label}</span><input name="${name}" inputmode="decimal" value="${text}"></label>`;
}

function dateField(name, label, value) {
  return `<label class="field"><span>${label}</span><input type="date" name="${name}" value="${esc(value)}"></label>`;
}

function choiceField(name, label, options, value) {
  return `<div class="field"><span>${label}</span>${choiceButtons(name, options, value)}</div>`;
}

function choiceButtons(name, options, value, extra = '') {
  return `<div class="choice">${options.map((option) => `
    <label><input type="radio" name="${name}" value="${option}" ${extra} ${option === value ? 'checked' : ''}><span>${option}</span></label>`
  ).join('')}</div>`;
}

function categoryOptions(value) {
  const names = Object.keys(CATEGORIES);
  if (!names.includes(value)) names.push(value); // หมวดเก่าที่ถูกเปลี่ยนชื่อไปแล้ว
  return names.map((name) => `<option ${name === value ? 'selected' : ''}>${esc(name)}</option>`).join('');
}

/* ---------- ถามยืนยัน และแจ้งข้อความ ---------- */
const confirmDialog = document.getElementById('confirm-dialog');
const confirmYes = document.getElementById('confirm-yes');
const confirmNo = document.getElementById('confirm-no');
let confirmAnswer = null;

// ใช้แบบ: if (await askConfirm('ลบไหม', 'ลบ')) { ... }
function askConfirm(text, yesLabel, danger = true) {
  document.getElementById('confirm-text').textContent = text;
  confirmYes.textContent = yesLabel;
  confirmYes.className = danger ? 'danger-fill' : 'primary';
  confirmNo.hidden = false;
  confirmDialog.returnValue = '';
  confirmDialog.showModal();
  return new Promise((resolve) => { confirmAnswer = resolve; });
}

function showMessage(text) {
  if (confirmDialog.open) confirmDialog.close();
  const answer = askConfirm(text, 'ตกลง', false);
  confirmNo.hidden = true;
  return answer;
}

confirmYes.addEventListener('click', () => confirmDialog.close('yes'));
confirmNo.addEventListener('click', () => confirmDialog.close(''));
confirmDialog.addEventListener('close', () => {
  if (confirmDialog.open) return; // มีข้อความใหม่เปิดต่อทันที ให้รอคำตอบของข้อความใหม่
  const answer = confirmAnswer;
  confirmAnswer = null;
  if (answer) answer(confirmDialog.returnValue === 'yes');
});

let toastTimer;
function toast(text) {
  const box = document.getElementById('toast');
  box.textContent = text;
  box.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('show'), 2500);
}

/* ---------- ไซต์ ---------- */
function openSiteForm(site) {
  openForm({
    title: site ? 'แก้ไขไซต์' : 'เพิ่มไซต์',
    fields: textField('name', 'ชื่อไซต์', site ? site.name : ''),
    onSave(values) {
      if (!values.name) return 'กรุณาใส่ชื่อไซต์';
      changeData(() => {
        if (site) findById(data.sites, site.id).name = values.name;
        else data.sites.push({ id: newId(), name: values.name });
      });
    },
    onDelete: site && (async () => {
      const jobIds = data.jobs.filter((job) => job.siteId === site.id).map((job) => job.id);
      const paymentCount = data.payments.filter((payment) => jobIds.includes(payment.jobId)).length;
      const ok = await askConfirm(
        `ลบไซต์ "${site.name}" และข้อมูลทั้งหมดในไซต์นี้\nรายจ่าย ${expensesOf(site.id).length} รายการ, งานจ้าง ${jobIds.length} งาน, รับเงิน ${paymentCount} ครั้ง\n\nลบแล้วเรียกคืนไม่ได้`,
        'ลบไซต์');
      if (!ok) return false;
      changeData(() => {
        data.payments = data.payments.filter((payment) => !jobIds.includes(payment.jobId));
        data.jobs = data.jobs.filter((job) => job.siteId !== site.id);
        data.expenses = data.expenses.filter((expense) => expense.siteId !== site.id);
        data.sites = data.sites.filter((other) => other.id !== site.id);
      });
      goHome();
      return true;
    }),
  });
}

/* ---------- รายจ่าย ---------- */
function openExpenseForm(expense) {
  openForm({
    title: 'แก้ไขรายจ่าย',
    fields: textField('name', 'ชื่อรายการ', expense.name)
      + moneyField('amount', 'ยอดเงิน', expense.amount)
      + choiceField('type', 'ประเภท', [GOODS, LABOR], expense.type)
      + `<label class="field"><span>หมวด</span><select name="category">${categoryOptions(expense.category)}</select></label>`
      + dateField('date', 'วันที่ (เว้นว่างได้)', expense.date)
      + textField('note', 'หมายเหตุ', expense.note),
    onSave(values) {
      const amount = readMoney(values.amount);
      if (!values.name) return 'กรุณาใส่ชื่อรายการ';
      if (amount === null) return 'กรุณาใส่ยอดเงินเป็นตัวเลขที่มากกว่า 0';
      changeData(() => Object.assign(findById(data.expenses, expense.id), { ...values, amount }));
    },
    async onDelete() {
      if (!await askConfirm(`ลบ "${expense.name}" ${money(expense.amount)} บาท`, 'ลบ')) return false;
      changeData(() => { data.expenses = data.expenses.filter((other) => other.id !== expense.id); });
      return true;
    },
  });
}

/* ---------- งานจ้าง ---------- */
function openJobForm(siteId, job) {
  openForm({
    title: job ? 'แก้ไขงานจ้าง' : 'เพิ่มงานจ้าง',
    fields: textField('name', 'ชื่องาน', job ? job.name : '')
      + choiceField('kind', 'ชนิด', JOB_KINDS, job ? job.kind : JOB_KINDS[0])
      + moneyField('price', 'ราคาจ้าง (เว้นว่างได้)', job ? job.price : null),
    onSave(values) {
      const price = values.price ? readMoney(values.price) : null;
      if (!values.name) return 'กรุณาใส่ชื่องาน';
      if (values.price && price === null) return 'ราคาจ้างต้องเป็นตัวเลขที่มากกว่า 0 หรือเว้นว่างไว้';
      changeData(() => {
        if (job) Object.assign(findById(data.jobs, job.id), { ...values, price });
        else data.jobs.push({ id: newId(), siteId, ...values, price });
      });
    },
    onDelete: job && (async () => {
      const count = data.payments.filter((payment) => payment.jobId === job.id).length;
      const extra = count ? `\nประวัติรับเงิน ${count} ครั้งของงานนี้จะถูกลบด้วย` : '';
      if (!await askConfirm(`ลบงาน "${job.name}"${extra}`, 'ลบ')) return false;
      changeData(() => {
        data.payments = data.payments.filter((payment) => payment.jobId !== job.id);
        data.jobs = data.jobs.filter((other) => other.id !== job.id);
      });
      return true;
    }),
  });
}

/* ---------- รับเงิน ---------- */
function openPaymentForm(jobId, payment) {
  const job = findById(data.jobs, jobId);
  openForm({
    title: (payment ? 'แก้ไขรับเงิน: ' : 'รับเงิน: ') + esc(job.name),
    fields: moneyField('amount', 'ยอดเงิน', payment ? payment.amount : null)
      + choiceField('kind', 'ชนิด', PAYMENT_KINDS, payment ? payment.kind : PAYMENT_KINDS[0])
      + dateField('date', 'วันที่', payment ? payment.date : today())
      + textField('note', 'หมายเหตุ', payment ? payment.note : ''),
    onSave(values) {
      const amount = readMoney(values.amount);
      if (amount === null) return 'กรุณาใส่ยอดเงินเป็นตัวเลขที่มากกว่า 0';
      if (!values.date) return 'กรุณาเลือกวันที่';
      changeData(() => {
        if (payment) Object.assign(findById(data.payments, payment.id), { ...values, amount });
        else data.payments.push({ id: newId(), jobId, ...values, amount });
      });
    },
    onDelete: payment && (async () => {
      if (!await askConfirm(`ลบการรับเงิน ${money(payment.amount)} บาท`, 'ลบ')) return false;
      changeData(() => { data.payments = data.payments.filter((other) => other.id !== payment.id); });
      return true;
    }),
  });
}

/* ==================== 8. หน้าตรวจก่อนบันทึก ==================== */

const previewDialog = document.getElementById('preview-dialog');
const previewBox = document.getElementById('preview-rows');
let previewRows = [];

function openPreview() {
  const { site } = currentPage();
  const rows = parseText(drafts[site.id] || '');
  if (!rows.length) return toast('พิมพ์รายการก่อน เช่น ปูน550');

  previewRows = rows.map((row) => ({
    ...row,
    type: guessType(row.name),
    category: guessCategory(row.name),
    date: today(),
  }));
  renderPreview();
  previewDialog.showModal();
  previewBox.scrollTop = 0;
}

function renderPreview() {
  previewBox.innerHTML = previewRows.map((row, index) => `
    <section class="card" data-index="${index}">
      <div class="preview-head">
        <span class="note">${esc(row.line)}</span>
        <button type="button" data-action="remove-preview" data-index="${index}">เอาออก</button>
      </div>
      <div class="warnings"></div>
      <div class="two">
        <label class="field"><span>ชื่อรายการ</span><input data-field="name" value="${esc(row.name)}"></label>
        <label class="field"><span>ยอดเงิน</span><input data-field="amount" inputmode="decimal" value="${row.amount === null ? '' : money(row.amount)}"></label>
      </div>
      <div class="two">
        <div class="field"><span>ประเภท</span>${choiceButtons('type-' + index, [GOODS, LABOR], row.type, 'data-field="type"')}</div>
        <label class="field"><span>หมวด</span><select data-field="category">${categoryOptions(row.category)}</select></label>
      </div>
      <div class="two">
        <label class="field"><span>วันที่</span><input type="date" data-field="date" value="${row.date}"></label>
        <label class="field"><span>หมายเหตุ</span><input data-field="note" value="${esc(row.note)}"></label>
      </div>
    </section>`).join('');
  updatePreview();
}

// แสดงคำเตือนและยอดรวมใหม่ โดยไม่วาดช่องกรอกใหม่ (เคอร์เซอร์จะได้ไม่หลุด)
function updatePreview() {
  previewRows.forEach((row, index) => {
    previewBox.children[index].querySelector('.warnings').innerHTML =
      rowWarnings(row).map((warning) => `<div>⚠ ${esc(warning)}</div>`).join('');
  });
  const total = sum(previewRows.map((row) => row.amount || 0));
  document.getElementById('preview-save').textContent = `บันทึก ${previewRows.length} รายการ รวม ${money(total)}`;
}

previewBox.addEventListener('input', (event) => {
  const field = event.target.dataset.field;
  const card = event.target.closest('[data-index]');
  if (!field || !card) return;
  const row = previewRows[card.dataset.index];

  row[field] = field === 'amount' ? readMoney(event.target.value) : event.target.value;

  // ผู้ใช้แก้ชื่อหรือยอดเงินเองแล้ว ถือว่าตรวจแล้ว
  if (field === 'name' || field === 'amount') {
    row.floorWarning = false;
    row.afterWarning = '';
  }
  // แก้ชื่อแล้วเดาประเภทและหมวดใหม่ ยกเว้นช่องที่ผู้ใช้เลือกเอง
  if (field === 'type') row.typeChosen = true;
  if (field === 'category') row.categoryChosen = true;
  if (field === 'name') {
    if (!row.typeChosen) {
      row.type = guessType(row.name);
      card.querySelector(`[data-field="type"][value="${row.type}"]`).checked = true;
    }
    if (!row.categoryChosen) {
      row.category = guessCategory(row.name);
      card.querySelector('[data-field="category"]').value = row.category;
    }
  }
  updatePreview();
});

function removePreviewRow(index) {
  previewRows.splice(index, 1);
  if (previewRows.length) renderPreview();
  else previewDialog.close();
}

async function savePreview() {
  // ไม่มียอดเงินหรือไม่มีชื่อ: บันทึกไม่ได้
  const missing = previewRows.findIndex((row) => row.amount === null || !row.name.trim());
  if (missing >= 0) {
    await showMessage(`รายการ "${previewRows[missing].line}" ยังไม่มียอดเงินหรือชื่อ\nกรุณาเติมให้ครบ หรือกด "เอาออก"`);
    previewBox.children[missing].scrollIntoView({ block: 'start' });
    return;
  }
  // คำเตือนอื่น: บันทึกได้ แต่ต้องยืนยัน
  const doubtful = previewRows.filter((row) => rowWarnings(row).length);
  if (doubtful.length) {
    const lines = doubtful.slice(0, 5).map((row) => `• ${row.name} = ${money(row.amount)}`).join('\n');
    const more = doubtful.length > 5 ? `\nและอีก ${doubtful.length - 5} รายการ` : '';
    if (!await askConfirm(`มี ${doubtful.length} รายการที่ควรตรวจ\n${lines}${more}\n\nยอดเงินถูกต้องแล้วใช่ไหม`, 'ถูกต้อง บันทึก', false)) return;
  }

  const { site } = currentPage();
  const count = previewRows.length;
  const draft = drafts[site.id];
  drafts[site.id] = '';
  const saved = changeData(() => {
    for (const row of previewRows) {
      data.expenses.push({
        id: newId(), siteId: site.id,
        name: row.name.trim(), amount: row.amount, type: row.type,
        category: row.category, date: row.date, note: row.note.trim(),
      });
    }
  });
  if (saved) {
    previewDialog.close();
    toast(`บันทึกแล้ว ${count} รายการ`);
  } else {
    drafts[site.id] = draft;
    render();
  }
}

/* ==================== 9. ส่งออก PDF และ Excel ==================== */

// เปิดเมนูแชร์ของเครื่อง ถ้าเครื่องไม่รองรับไฟล์ชนิดนี้ให้ดาวน์โหลดแทน
async function shareFile(blob, fileName) {
  const file = new File([blob], fileName, { type: blob.type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      if (error.name === 'AbortError') return; // ผู้ใช้กดปิดเมนูแชร์เอง
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  toast('ดาวน์โหลดไฟล์แล้ว');
}

function exportFileName(site, withExpenses, extension) {
  const name = site.name.replace(/[\\/:*?"<>|#%&]/g, ' ').trim();
  return `สรุป_${name}_${withExpenses ? 'รวมรายจ่าย_' : ''}${today()}.${extension}`;
}

function exportFile(kind) {
  const { site } = currentPage();
  const withExpenses = document.getElementById('include-expenses').checked;
  const hasContent = jobSummary(site.id).jobs.length || (withExpenses && expensesOf(site.id).length);
  if (!hasContent) {
    return showMessage(withExpenses ? 'ไซต์นี้ยังไม่มีข้อมูลให้ส่งออก' : 'ไซต์นี้ยังไม่มีงานจ้างให้ส่งออก');
  }
  const blob = kind === 'pdf' ? makePdf(site, withExpenses) : makeExcel(site, withExpenses);
  return shareFile(blob, exportFileName(site, withExpenses, kind === 'pdf' ? 'pdf' : 'xlsx'));
}

/* ---------- PDF ----------
   วาดแต่ละหน้าด้วย canvas แล้วฝังเป็นภาพ เพื่อให้สระและวรรณยุกต์ไทยถูกตำแหน่ง
   หน่วยเป็น point: กระดาษ A4 = 595 x 842 */
function makePdf(site, withExpenses) {
  const paper = pdfPaper();
  const work = jobSummary(site.id);

  paper.text(site.name, 20, true);
  paper.text(`${withExpenses ? 'สรุปงานจ้างและค่าใช้จ่าย' : 'สรุปงานจ้างและการชำระเงิน'}  วันที่ ${thaiDate(today())}`, 12);
  paper.space(12);

  if (work.jobs.length) {
    paper.table(
      [
        { title: 'งาน', width: 165 },
        { title: 'ชนิด', width: 65 },
        { title: 'ราคาจ้าง (บาท)', width: 90, right: true },
        { title: 'รับแล้ว (บาท)', width: 90, right: true },
        { title: 'ค้างชำระ (บาท)', width: 105, right: true },
      ],
      work.jobs.map((job) => [
        job.name, job.kind, job.price === null ? '-' : money(job.price), money(job.received), balanceText(job.balance),
      ]),
      ['รวม', '', work.price === null ? '-' : money(work.price), money(work.received), balanceText(work.balance)]
    );
    if (unpricedText(work)) {
      paper.space(4);
      paper.text(unpricedText(work), 11);
    }
    paper.space(18);
  }

  if (withExpenses) {
    const summary = expenseSummary(site.id);
    const list = newestFirst(expensesOf(site.id));
    const twoColumns = (title) => [{ title, width: 200 }, { title: 'ยอดเงิน (บาท)', width: 110, right: true }];

    paper.text('รายจ่าย', 15, true);
    paper.table(twoColumns('ประเภท'),
      [['ค่าของ', money(summary.goods)], ['ค่าแรง', money(summary.labor)]],
      ['รวมทั้งหมด', money(summary.total)]);
    paper.space(14);
    paper.table(twoColumns('หมวด'), summary.categories.map((category) => [category.name, money(category.total)]));
    paper.space(18);

    paper.text(`รายการค่าใช้จ่าย ${list.length} รายการ`, 15, true);
    paper.table(
      [
        { title: 'วันที่', width: 70 },
        { title: 'รายการ', width: 165 },
        { title: 'ประเภท', width: 50 },
        { title: 'หมวด', width: 140 },
        { title: 'ยอดเงิน (บาท)', width: 90, right: true },
      ],
      list.map((expense) => [
        thaiDate(expense.date) || '-',
        expense.name + (expense.note ? ` (${expense.note})` : ''),
        expense.type, expense.category, money(expense.amount),
      ]),
      ['รวม', '', '', '', money(summary.total)]
    );
  }
  return paper.finish();
}

// กระดาษสำหรับวาด: text(), space(), table() ไล่จากบนลงล่าง ขึ้นหน้าใหม่ให้เอง
function pdfPaper() {
  const WIDTH = 595.28;
  const HEIGHT = 841.89;
  const MARGIN = 40;
  const BOTTOM = HEIGHT - 50;
  const SCALE = 2.5; // ความคม ยิ่งมากไฟล์ยิ่งใหญ่
  const FONT = '-apple-system, "Noto Sans Thai", "Thonburi", "Leelawadee UI", sans-serif';

  const pdf = new jspdf.jsPDF({ unit: 'pt', format: 'a4' });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(WIDTH * SCALE);
  canvas.height = Math.round(HEIGHT * SCALE);
  const ctx = canvas.getContext('2d');
  let pageNumber = 0;
  let y = 0; // ตำแหน่งที่วาดถึงแล้ว
  startPage();

  function setFont(size, bold) {
    ctx.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
  }

  function startPage() {
    pageNumber += 1;
    ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = '#000';
    ctx.textBaseline = 'alphabetic';
    setFont(10, false);
    ctx.textAlign = 'right';
    ctx.fillText(`หน้า ${pageNumber}`, WIDTH - MARGIN, HEIGHT - 26);
    ctx.textAlign = 'left';
    y = MARGIN;
  }

  function endPage() {
    if (pageNumber > 1) pdf.addPage();
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, WIDTH, HEIGHT);
  }

  function makeRoom(height) {
    if (y + height <= BOTTOM) return false;
    endPage();
    startPage();
    return true;
  }

  function text(content, size, bold = false) {
    const lineHeight = size * 1.6;
    setFont(size, bold);
    for (const line of wrapText(ctx, content, WIDTH - MARGIN * 2)) {
      makeRoom(lineHeight);
      setFont(size, bold);
      ctx.fillText(line, MARGIN, y + size * 1.15);
      y += lineHeight;
    }
  }

  function table(columns, rows, totalRow) {
    const SIZE = 11.5;
    const LINE = 18;
    const PAD = 6;

    // วัดก่อนว่าแถวนี้สูงเท่าไร
    function measure(cells, bold) {
      setFont(SIZE, bold);
      const lines = cells.map((cell, i) => wrapText(ctx, cell, columns[i].width - PAD * 2));
      return { lines, height: Math.max(...lines.map((l) => l.length)) * LINE + 6 };
    }

    function drawRow({ lines, height }, bold, background) {
      if (background) {
        ctx.fillStyle = background;
        ctx.fillRect(MARGIN, y, columns.reduce((total, column) => total + column.width, 0), height);
        ctx.fillStyle = '#000';
      }
      setFont(SIZE, bold);
      let x = MARGIN;
      columns.forEach((column, i) => {
        ctx.textAlign = column.right ? 'right' : 'left';
        lines[i].forEach((line, n) => {
          ctx.fillText(line, column.right ? x + column.width - PAD : x + PAD, y + 3 + LINE * n + 13);
        });
        x += column.width;
      });
      ctx.textAlign = 'left';
      y += height;
      ctx.strokeStyle = '#999';
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(MARGIN, y);
      ctx.lineTo(x, y);
      ctx.stroke();
    }

    const drawHead = () => drawRow(measure(columns.map((column) => column.title), true), true, '#ffe08a');

    makeRoom(LINE * 4);
    drawHead();
    for (const row of rows) {
      const measured = measure(row, false);
      if (makeRoom(measured.height)) drawHead();
      drawRow(measured, false);
    }
    if (totalRow) {
      const measured = measure(totalRow, true);
      if (makeRoom(measured.height)) drawHead();
      drawRow(measured, true, '#eef0ec');
    }
  }

  return {
    text,
    table,
    space(height) { y += height; },
    finish() { endPage(); return pdf.output('blob'); },
  };
}

// ตัดข้อความยาวเป็นหลายบรรทัด โดยไม่ตัดกลางคำไทย
function wrapText(ctx, content, maxWidth) {
  const split = (text, unit) => (window.Intl && Intl.Segmenter
    ? [...new Intl.Segmenter('th', { granularity: unit }).segment(text)].map((part) => part.segment)
    : [...text]);
  const fits = (text) => ctx.measureText(text).width <= maxWidth;

  const lines = [];
  let line = '';
  for (const word of split(content, 'word')) {
    // คำเดียวยาวเกิน 1 บรรทัด ค่อยตัดทีละตัวอักษร
    for (const part of fits(word) ? [word] : split(word, 'grapheme')) {
      if (line && !fits(line + part)) {
        lines.push(line.trimEnd());
        line = part.trimStart();
      } else {
        line += part;
      }
    }
  }
  lines.push(line);
  return lines;
}

/* ---------- Excel ---------- */
function makeExcel(site, withExpenses) {
  const book = XLSX.utils.book_new();
  const work = jobSummary(site.id);

  // ช่องยอดเงิน: เป็นตัวเลขจริง รวมยอดต่อได้
  const moneyFormat = (value) => (Number.isInteger(value) ? '#,##0' : '#,##0.00');
  const moneyCell = (value) => ({ t: 'n', v: value, z: moneyFormat(value) });
  // ช่องค้างชำระ: ค่าติดลบแสดงเป็น "รับเกิน" แต่ค่าในช่องยังเป็นตัวเลข
  const balanceCell = (value) => {
    if (value === null) return NO_PRICE;
    return { t: 'n', v: value, z: `${moneyFormat(value)};"รับเกิน "${moneyFormat(value)}` };
  };
  // ช่องวันที่: Excel นับวันจาก 30 ธ.ค. 1899
  const dateCell = (date) => {
    if (!date) return '';
    const [year, month, day] = date.split('-').map(Number);
    return { t: 'n', v: Date.UTC(year, month - 1, day) / 86400000 + 25569, z: 'dd/mm/yyyy' };
  };
  const addSheet = (name, rows, widths) => {
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    sheet['!cols'] = widths.map((width) => ({ wch: width }));
    XLSX.utils.book_append_sheet(book, sheet, name);
  };

  if (work.jobs.length) {
    addSheet('งานจ้าง', [
      [site.name],
      ['วันที่', dateCell(today())],
      [],
      ['งาน', 'ชนิด', 'ราคาจ้าง', 'รับแล้ว', 'ค้างชำระ'],
      ...work.jobs.map((job) => [
        job.name, job.kind,
        job.price === null ? '' : moneyCell(job.price),
        moneyCell(job.received),
        balanceCell(job.balance),
      ]),
      ['รวม', '',
        work.price === null ? '' : moneyCell(work.price),
        moneyCell(work.received),
        balanceCell(work.balance)],
      ...(unpricedText(work) ? [[unpricedText(work)]] : []),
    ], [30, 12, 14, 14, 20]);
  }

  if (withExpenses) {
    const summary = expenseSummary(site.id);
    addSheet('สรุปรายจ่าย', [
      ['ประเภท', 'ยอดเงิน'],
      ['ค่าของ', moneyCell(summary.goods)],
      ['ค่าแรง', moneyCell(summary.labor)],
      ['รวมทั้งหมด', moneyCell(summary.total)],
      [],
      ['หมวด', 'ยอดเงิน'],
      ...summary.categories.map((category) => [category.name, moneyCell(category.total)]),
    ], [28, 14]);
    addSheet('รายการจ่าย', [
      ['วันที่', 'รายการ', 'ประเภท', 'หมวด', 'ยอดเงิน', 'หมายเหตุ'],
      ...newestFirst(expensesOf(site.id)).map((expense) => [
        dateCell(expense.date), expense.name, expense.type, expense.category, moneyCell(expense.amount), expense.note,
      ]),
    ], [12, 30, 10, 26, 14, 24]);
  }

  const bytes = XLSX.write(book, { bookType: 'xlsx', type: 'array' });
  return new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

/* ==================== 10. สำรอง / กู้คืน ==================== */

const BACKUP_APP = 'site-expenses';

function makeBackup(content) {
  return JSON.stringify({ app: BACKUP_APP, version: 1, savedAt: new Date().toISOString(), data: content }, null, 1);
}

function readBackup(text) {
  let backup;
  try { backup = JSON.parse(text); } catch (error) { /* ไม่ใช่ไฟล์สำรอง ตกไปบรรทัดถัดไป */ }
  if (!backup || backup.app !== BACKUP_APP) throw new Error('ไฟล์นี้ไม่ใช่ไฟล์สำรองของแอปนี้');
  if (backup.version !== 1) throw new Error('ไฟล์สำรองนี้มาจากแอปรุ่นใหม่กว่า กรุณาอัปเดตแอปก่อน');
  return checkData(backup.data);
}

function countText(d) {
  return `${d.sites.length} ไซต์, รายจ่าย ${d.expenses.length} รายการ, งานจ้าง ${d.jobs.length} งาน, รับเงิน ${d.payments.length} ครั้ง`;
}

function backupData() {
  const blob = new Blob([makeBackup(data)], { type: 'application/json' });
  return shareFile(blob, `สำรอง_ค่าใช้จ่ายไซต์งาน_${today()}.json`);
}

const restoreInput = document.getElementById('restore-file');
restoreInput.addEventListener('change', async () => {
  const file = restoreInput.files[0];
  if (!file) return;
  try {
    const restored = readBackup(await file.text());
    const ok = await askConfirm(
      `ข้อมูลทั้งหมดในเครื่องนี้จะถูกแทนที่ และเรียกคืนไม่ได้\n\nในเครื่องตอนนี้: ${countText(data)}\nในไฟล์สำรอง: ${countText(restored)}`,
      'แทนที่ทั้งหมด');
    if (ok && changeData(() => { data = restored; })) toast('กู้คืนข้อมูลแล้ว');
  } catch (error) {
    showMessage('กู้คืนไม่ได้: ' + error.message + '\nข้อมูลในเครื่องไม่เปลี่ยนแปลง');
  }
  restoreInput.value = ''; // ให้เลือกไฟล์เดิมซ้ำได้
});

/* ==================== 11. ปุ่มทั้งหมด และเริ่มทำงาน ==================== */

let cameFromHome = false;

// ถ้าเข้ามาจากหน้าแรกให้ย้อนกลับ ประวัติจะได้ไม่ยาวขึ้นเรื่อย ๆ
function goHome() {
  if (cameFromHome) history.back();
  else location.hash = '';
}

// ปุ่มที่มี data-action="ชื่อ" จะเรียกฟังก์ชันชื่อเดียวกันในตารางนี้
const actions = {
  'go-home': goHome,
  'open-site': (button) => {
    cameFromHome = true;
    location.hash = `site/${button.dataset.id}/expenses`;
  },
  // เปลี่ยนแท็บโดยไม่เพิ่มประวัติ กดย้อนกลับครั้งเดียวจะกลับหน้าแรก
  'open-tab': (button) => location.replace(`#site/${currentPage().site.id}/${button.dataset.tab}`),

  'add-site': () => openSiteForm(null),
  'edit-site': (button) => openSiteForm(findById(data.sites, button.dataset.id)),
  'edit-expense': (button) => openExpenseForm(findById(data.expenses, button.dataset.id)),
  'add-job': () => openJobForm(currentPage().site.id, null),
  'edit-job': (button) => openJobForm(null, findById(data.jobs, button.dataset.id)),
  'add-payment': (button) => openPaymentForm(button.dataset.id, null),
  'edit-payment': (button) => {
    const payment = findById(data.payments, button.dataset.id);
    openPaymentForm(payment.jobId, payment);
  },

  'close-form': () => formDialog.close(),
  'delete-in-form': async () => { if (await formSettings.onDelete()) formDialog.close(); },

  'open-preview': openPreview,
  'close-preview': () => previewDialog.close(),
  'remove-preview': (button) => removePreviewRow(Number(button.dataset.index)),
  'save-preview': savePreview,

  'export-pdf': () => exportFile('pdf'),
  'export-excel': () => exportFile('excel'),
  'backup': backupData,
  'restore': () => restoreInput.click(),
};

document.addEventListener('click', (event) => {
  const button = event.target.closest('[data-action]');
  if (button) actions[button.dataset.action](button);
});

document.addEventListener('input', (event) => {
  if (event.target.id === 'quick-text') drafts[currentPage().site.id] = event.target.value;
  if (event.target.id === 'include-expenses') updateExportHint();
});

window.addEventListener('hashchange', () => {
  // กดย้อนกลับขณะเปิดหน้าต่างอยู่ ให้ปิดหน้าต่างด้วย
  for (const dialog of [formDialog, previewDialog, confirmDialog]) if (dialog.open) dialog.close();
  if (!currentPage().site) cameFromHome = false;
  render();
  window.scrollTo(0, 0);
});

// เปิดแอปไว้ 2 หน้าต่าง: อีกหน้าต่างแก้ข้อมูล หน้านี้ต้องใช้ข้อมูลใหม่ตาม
window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY) return;
  data = loadData();
  render();
});

render();

// ขอให้เบราว์เซอร์ไม่ลบข้อมูลเองเมื่อพื้นที่ใกล้เต็ม
if (navigator.storage && navigator.storage.persist) navigator.storage.persist();

// ทำให้เปิดได้ตอนไม่มีเน็ต
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
