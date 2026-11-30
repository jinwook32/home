const supabaseClient = supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
);

const urlParams = new URLSearchParams(window.location.search);
const todayStr = new Date().toISOString().slice(0, 10);
const selectedMonth = urlParams.get("month") || todayStr.slice(0, 7);

document.getElementById("monthSubtitle").textContent =
  `${selectedMonth.replace("-", "년 ")}월 가계부`;
document.getElementById("date").value = todayStr.startsWith(selectedMonth)
  ? todayStr
  : `${selectedMonth}-01`;

let currentUser = null;
let transactions = [];

const COLLEGE_AVG_EXPENSE = 681000;

async function initLedger() {
  const {
    data: { session },
  } = await supabaseClient.auth.getSession();
  if (!session) {
    location.href = "login.html";
    return;
  }
  currentUser = session.user;
  await fetchTransactions();
}

async function logout() {
  await supabaseClient.auth.signOut();
  location.href = "login.html";
}

async function fetchTransactions() {
  const { data, error } = await supabaseClient
    .from("transactions")
    .select("*")
    .eq("user_id", currentUser.id)
    .eq("month", selectedMonth)
    .order("date", { ascending: false })
    .order("id", { ascending: false });

  if (error) {
    console.error("데이터 로드 오류:", error.message);
    return;
  }

  transactions = data || [];
  renderUI();
}

document
  .getElementById("transactionForm")
  .addEventListener("submit", async function (e) {
    e.preventDefault();

    const type = document.getElementById("type").value;
    const date = document.getElementById("date").value;
    const category = document.getElementById("category").value;
    const amount = Number(document.getElementById("amount").value);
    const memo = document.getElementById("memo").value.trim();

    if (amount <= 0) {
      alert("금액은 0원보다 커야 합니다.");
      return;
    }

    const { error } = await supabaseClient.from("transactions").insert([
      {
        user_id: currentUser.id,
        month: selectedMonth,
        type,
        date,
        category,
        amount,
        memo,
      },
    ]);

    if (error) {
      alert(`저장 오류: ${error.message}`);
      return;
    }

    document.getElementById("amount").value = "";
    document.getElementById("memo").value = "";
    await fetchTransactions();
  });

async function deleteTransaction(id) {
  const { error } = await supabaseClient
    .from("transactions")
    .delete()
    .eq("id", id)
    .eq("user_id", currentUser.id);

  if (error) {
    alert(`삭제 오류: ${error.message}`);
    return;
  }

  await fetchTransactions();
}

async function resetAllTransactions() {
  if (transactions.length === 0) {
    alert("초기화할 내역이 없습니다.");
    return;
  }

  if (confirm(`${selectedMonth}의 모든 수입·지출 내역을 초기화하시겠습니까?`)) {
    const { error } = await supabaseClient
      .from("transactions")
      .delete()
      .eq("month", selectedMonth)
      .eq("user_id", currentUser.id);

    if (error) {
      alert(`초기화 오류: ${error.message}`);
      return;
    }

    await fetchTransactions();
  }
}

function renderUI() {
  const listEl = document.getElementById("transactionList");
  listEl.innerHTML = "";

  let totalIncome = 0;
  let totalExpense = 0;

  transactions.forEach((item) => {
    if (item.type === "income") {
      totalIncome += item.amount;
    } else {
      totalExpense += item.amount;
    }

    const li = document.createElement("li");
    const sign = item.type === "income" ? "+" : "-";
    const colorClass = item.type === "income" ? "alert-green" : "alert-red";

    li.innerHTML = `
      <div class="item-info">
        <span>[${item.date}]</span>
        <strong>${item.category}</strong>
        <span>${item.memo || ""}</span>
      </div>
      <div>
        <strong class="${colorClass}">${sign}${item.amount.toLocaleString()}원</strong>
        <button type="button" class="delete-btn" onclick="deleteTransaction(${item.id})">삭제</button>
      </div>
    `;
    listEl.appendChild(li);
  });

  const balance = totalIncome - totalExpense;

  document.getElementById("totalIncome").textContent =
    `${totalIncome.toLocaleString()}원`;
  document.getElementById("totalExpense").textContent =
    `${totalExpense.toLocaleString()}원`;
  document.getElementById("totalBalance").textContent =
    `${balance.toLocaleString()}원`;
  document.getElementById("myTotalExpense").textContent =
    `${totalExpense.toLocaleString()}원`;

  const warningEl = document.getElementById("balanceWarning");
  if (balance < 0) {
    warningEl.className = "warning-text alert-red";
    warningEl.textContent = "⚠️ 지출이 수입을 초과했습니다!";
  } else if (totalIncome > 0 && balance <= totalIncome * 0.2) {
    warningEl.className = "warning-text alert-red";
    warningEl.textContent = "⚠️ 잔액이 20% 이하로 남았습니다.";
  } else {
    warningEl.textContent = "";
  }

  const comparisonEl = document.getElementById("comparisonResult");
  const diff = Math.abs(COLLEGE_AVG_EXPENSE - totalExpense);
  if (totalExpense > COLLEGE_AVG_EXPENSE) {
    comparisonEl.className = "comparison-text alert-red";
    comparisonEl.textContent = `🚨 대학생 월평균보다 ${diff.toLocaleString()}원 더 지출했습니다.`;
  } else {
    comparisonEl.className = "comparison-text alert-green";
    comparisonEl.textContent = `👏 대학생 월평균보다 ${diff.toLocaleString()}원 절약하고 있습니다!`;
  }
}

initLedger();
