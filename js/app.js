const form = document.getElementById("reqForm");
const statusBox = document.getElementById("statusBox");
const submitBtn = document.getElementById("submitBtn");

function setStatus(type, msg) {
  statusBox.className = "status-box show " + type;
  statusBox.textContent = msg;
}

function setError(name, msg) {
  const el = form.elements[name];
  const err = form.querySelector(`.err[data-for="${name}"]`);
  if (err) err.textContent = msg || "";
  if (el) el.classList.toggle("invalid", !!msg);
}

function validate(data) {
  let ok = true;
  ["customer_name", "phone", "email", "service_type", "requirements_detail"].forEach((n) => setError(n, ""));

  if (!data.customer_name) { setError("customer_name", "กรุณากรอกชื่อ"); ok = false; }
  const phoneDigits = data.phone.replace(/[\s-]/g, "");
  if (!phoneDigits) { setError("phone", "กรุณากรอกเบอร์โทร"); ok = false; }
  else if (!/^0\d{8,9}$/.test(phoneDigits)) { setError("phone", "รูปแบบเบอร์ไม่ถูกต้อง (เช่น 0812345678)"); ok = false; }
  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) { setError("email", "รูปแบบอีเมลไม่ถูกต้อง"); ok = false; }
  if (!data.service_type) { setError("service_type", "กรุณาเลือกประเภทงาน"); ok = false; }
  if (!data.requirements_detail) { setError("requirements_detail", "กรุณาอธิบายความต้องการ"); ok = false; }
  return ok;
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const fd = new FormData(form);
  const data = {};
  for (const [k, v] of fd.entries()) data[k] = String(v).trim();

  if (!validate(data)) {
    setStatus("error", "กรุณาตรวจสอบข้อมูลที่กรอกอีกครั้ง");
    return;
  }

  const payload = {
    customer_name: data.customer_name,
    company_name: data.company_name || null,
    phone: data.phone.replace(/[\s-]/g, ""),
    email: data.email || null,
    contact_channel: data.contact_channel || null,
    service_type: data.service_type,
    budget_range: data.budget_range || null,
    urgency: data.urgency || "normal",
    requirements_detail: data.requirements_detail,
    status: "pending",
  };

  submitBtn.disabled = true;
  setStatus("loading", "กำลังบันทึก...");

  const { error } = await db.from("customer_requirements").insert(payload);

  submitBtn.disabled = false;
  if (error) {
    console.error(error);
    setStatus("error", "เกิดข้อผิดพลาด: " + error.message);
    return;
  }
  setStatus("success", "บันทึกสำเร็จ! ทีมงานจะติดต่อกลับโดยเร็วที่สุด");
  form.reset();
});