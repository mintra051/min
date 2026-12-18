const $ = (id) => document.getElementById(id);
const STATUS_LABEL = {
  pending: "รอตรวจสอบ",
  reviewing: "กำลังประเมินราคา",
  quoted: "เสนอราคาแล้ว",
  completed: "เสร็จสิ้น",
};
const URGENCY_LABEL = { low: "ไม่เร่งด่วน", normal: "ปกติ", high: "เร่งด่วน" };

let rows = [];
let current = null;

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function fmtDate(s) {
  return new Date(s).toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" });
}

/* ---------- Auth ---------- */
async function checkSession() {
  const { data } = await db.auth.getSession();
  showApp(!!data.session);
}
function showApp(loggedIn) {
  $("loginCard").style.display = loggedIn ? "none" : "block";
  $("dash").style.display = loggedIn ? "block" : "none";
  $("logoutBtn").style.display = loggedIn ? "inline" : "none";
  if (loggedIn) loadRows();
}
$("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("loginErr").textContent = "";
  const { error } = await db.auth.signInWithPassword({
    email: $("loginEmail").value.trim(),
    password: $("loginPass").value,
  });
  if (error) { $("loginErr").textContent = "เข้าสู่ระบบไม่สำเร็จ: " + error.message; return; }
  showApp(true);
});
$("logoutBtn").addEventListener("click", async (e) => {
  e.preventDefault();
  await db.auth.signOut();
  showApp(false);
});

/* ---------- Read ---------- */
async function loadRows() {
  $("listStatus").textContent = "กำลังโหลด...";
  const { data, error } = await db
    .from("customer_requirements")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) {
    $("listStatus").textContent = "โหลดข้อมูลไม่สำเร็จ: " + error.message;
    return;
  }
  rows = data;
  $("listStatus").textContent = "";
  fillTypeFilter();
  render();
}
function fillTypeFilter() {
  const sel = $("filterType");
  const keep = sel.value;
  const types = [...new Set(rows.map((r) => r.service_type))].sort();
  sel.innerHTML = '<option value="">ทุกประเภทงาน</option>' +
    types.map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join("");
  sel.value = types.includes(keep) ? keep : "";
}

function render() {
  const q = $("search").value.trim().toLowerCase();
  const fs = $("filterStatus").value;
  const ft = $("filterType").value;

  const count = (s) => rows.filter((r) => r.status === s).length;
  $("stats").innerHTML = [
    ["ทั้งหมด", rows.length],
    ["รอตรวจสอบ", count("pending")],
    ["กำลังประเมินราคา", count("reviewing")],
    ["เสนอราคาแล้ว", count("quoted")],
    ["เสร็จสิ้น", count("completed")],
  ].map(([l, n]) => `<div class="stat"><div class="n">${n}</div><div class="l">${l}</div></div>`).join("");

  const list = rows.filter((r) => {
    if (fs && r.status !== fs) return false;
    if (ft && r.service_type !== ft) return false;
    if (q) {
      const hay = [r.customer_name, r.company_name, r.service_type].join(" ").toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (!list.length) {
    $("tbody").innerHTML = '<tr><td colspan="8" class="empty">ไม่พบรายการ</td></tr>';
    return;
  }
  $("tbody").innerHTML = list.map((r) => `
    <tr>
      <td>${esc(fmtDate(r.created_at))}</td>
      <td><strong>${esc(r.customer_name)}</strong><br><span class="muted">${esc(r.company_name || "")}</span></td>
      <td>${esc(r.phone)}<br><span class="muted">${esc(r.email || "")}</span></td>
      <td>${esc(r.service_type)}</td>
      <td>${esc(r.budget_range || "-")}</td>
      <td class="${r.urgency === "high" ? "u-high" : ""}">${esc(URGENCY_LABEL[r.urgency] || r.urgency)}</td>
      <td><span class="badge b-${esc(r.status)}">${esc(STATUS_LABEL[r.status] || r.status)}</span></td>
      <td><div class="row-actions">
        <button class="small" data-act="view" data-id="${r.id}">ดู/แก้ไข</button>
        <button class="small danger" data-act="del" data-id="${r.id}">ลบ</button>
      </div></td>
    </tr>`).join("");
}

["search", "filterStatus", "filterType"].forEach((id) => $(id).addEventListener("input", render));
$("reloadBtn").addEventListener("click", loadRows);

$("tbody").addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-act]");
  if (!btn) return;
  const id = Number(btn.dataset.id);
  if (btn.dataset.act === "view") openDetail(id);
  if (btn.dataset.act === "del") removeRow(id);
});

/* ---------- Update ---------- */
function summaryText(r) {
  return [
    `คำขอ #${r.id} (${fmtDate(r.created_at)})`,
    `ลูกค้า: ${r.customer_name}${r.company_name ? " / " + r.company_name : ""}`,
    `ติดต่อ: ${r.phone}${r.email ? " | " + r.email : ""} (ช่องทางหลัก: ${r.contact_channel || "-"})`,
    `ประเภทงาน: ${r.service_type}`,
    `งบประมาณ: ${r.budget_range || "-"}`,
    `ความเร่งด่วน: ${URGENCY_LABEL[r.urgency] || r.urgency}`,
    `สถานะ: ${STATUS_LABEL[r.status] || r.status}`,
    `รายละเอียด: ${r.requirements_detail}`,
  ].join("\n");
}

function openDetail(id) {
  current = rows.find((r) => r.id === id);
  if (!current) return;
  $("dTitle").textContent = `คำขอ #${current.id} — ${current.customer_name}`;
  $("dBody").innerHTML = `
    <dt>บริษัท</dt><dd>${esc(current.company_name || "-")}</dd>
    <dt>ติดต่อ</dt><dd>${esc(current.phone)} ${esc(current.email || "")} (${esc(current.contact_channel || "-")})</dd>
    <dt>ประเภทงาน / งบ</dt><dd>${esc(current.service_type)} / ${esc(current.budget_range || "-")}</dd>
    <dt>รายละเอียดความต้องการ</dt><dd>${esc(current.requirements_detail)}</dd>`;
  $("dStatus").value = current.status || "pending";
  $("dNote").value = current.internal_note || "";
  $("dMsg").textContent = "";
  $("detailDlg").showModal();
}
$("closeBtn").addEventListener("click", () => $("detailDlg").close());

$("saveBtn").addEventListener("click", async () => {
  if (!current) return;
  $("dMsg").textContent = "กำลังบันทึก...";
  const { error } = await db
    .from("customer_requirements")
    .update({ status: $("dStatus").value, internal_note: $("dNote").value.trim() || null })
    .eq("id", current.id);
  if (error) { $("dMsg").textContent = "บันทึกไม่สำเร็จ: " + error.message; return; }
  $("detailDlg").close();
  loadRows();
});

$("copyBtn").addEventListener("click", async () => {
  if (!current) return;
  try {
    await navigator.clipboard.writeText(summaryText(current));
    $("dMsg").textContent = "คัดลอกแล้ว";
  } catch {
    $("dMsg").textContent = "คัดลอกไม่สำเร็จ";
  }
});

/* ---------- Delete ---------- */
async function removeRow(id) {
  const r = rows.find((x) => x.id === id);
  if (!r || !confirm(`ยืนยันลบคำขอของ "${r.customer_name}" ?\nการลบไม่สามารถย้อนกลับได้`)) return;
  const { error } = await db.from("customer_requirements").delete().eq("id", id);
  if (error) { alert("ลบไม่สำเร็จ: " + error.message); return; }
  loadRows();
}

checkSession();