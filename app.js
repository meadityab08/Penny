
const SUPABASE_URL = "https://folzreoaxbtnklfzpyqf.supabase.co";
const SUPABASE_KEY = "sb_publishable_k8HcfzIuVIfGq1SyhKxxyQ_dFlU12iQ";

const pennyDB = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);

// ======================================
// PENNY - SMART MONTHLY ALLOWANCE SYSTEM
// ======================================


// 1. GET HTML ELEMENTS

const balanceElement = document.getElementById("balance");
const allowanceElement = document.getElementById("allowance");
const spentElement = document.getElementById("spent");

const allowanceButton = document.getElementById("setAllowanceBtn");
const recurringCheckbox = document.getElementById("recurringAllowance");

const expenseForm = document.getElementById("expenseForm");
const transactionList = document.getElementById("transactionList");
const savingsForm = document.getElementById("savingsForm");
const savingsProgress = document.getElementById("savingsProgress");
const displayGoalName = document.getElementById("displayGoalName");
const savingsDetails = document.getElementById("savingsDetails");
const savingsProgressBar = document.getElementById("savingsProgressBar");
const savingsPercentage = document.getElementById("savingsPercentage");
const analyticsTotal = document.getElementById("analyticsTotal");
const categoryBreakdown = document.getElementById("categoryBreakdown");
const monthSelect = document.getElementById("monthSelect");

// 2. GET CURRENT MONTH

function getselectedMonth() {
    const now = new Date();

    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");

    return `${year}-${month}`;
}

let selectedMonth = getselectedMonth();

monthSelect.value = selectedMonth;



// 3. INITIALIZE PENNY DATA

let allowances = {};

let expenses = [];

let recurringEnabled = false;

let recurringAmount = 0;

let savingsGoal = null;

// 5. GET MONTHLY ALLOWANCE

function getMonthlyAllowance(month) {

    if (allowances[month] !== undefined) {
        return Number(allowances[month]);
    }

    if (recurringEnabled && recurringAmount > 0) {
        return recurringAmount;
    }

    return 0;
}



// 7. FORMAT MONEY

function formatMoney(amount) {

    return "₹" + Number(amount).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });

}


// 8. UPDATE DASHBOARD

function updateDashboard() {

    const monthlyExpenses = expenses.filter(expense =>
        expense.date.startsWith(selectedMonth)
    );

    const totalSpent = monthlyExpenses.reduce(
        (total, expense) => total + Number(expense.amount),
        0
    );

    const monthlyAllowance = getMonthlyAllowance(selectedMonth);

    const remaining = monthlyAllowance - totalSpent;

    balanceElement.textContent = formatMoney(remaining);

    allowanceElement.textContent = formatMoney(monthlyAllowance);

    spentElement.textContent = formatMoney(totalSpent);

    // SPENDING ANALYTICS

    analyticsTotal.textContent = formatMoney(totalSpent);

    categoryBreakdown.innerHTML = "";

    if (totalSpent === 0) {

        categoryBreakdown.textContent =
            "No spending data available yet.";

    } else {

        const categoryTotals = {};

        monthlyExpenses.forEach(function(expense) {

            const category = expense.category;

            categoryTotals[category] =
                (categoryTotals[category] || 0) +
                Number(expense.amount);

        });

        const sortedCategories = Object.entries(categoryTotals)
            .sort((a, b) => b[1] - a[1]);

        sortedCategories.forEach(function(entry) {

            const category = entry[0];
            const amount = entry[1];

            const percentage = (amount / totalSpent) * 100;

            const item = document.createElement("div");
            item.className = "category-item";

            const info = document.createElement("div");
            info.className = "category-info";

            const name = document.createElement("strong");
            name.textContent = category;

            const value = document.createElement("strong");
            value.textContent =
                formatMoney(amount) + " · " +
                percentage.toFixed(1) + "%";

            info.appendChild(name);
            info.appendChild(value);

            const bar = document.createElement("div");
            bar.className = "category-bar";

            const progress = document.createElement("div");
            progress.className = "category-progress";

            progress.style.width = percentage + "%";

            bar.appendChild(progress);

            item.appendChild(info);
            item.appendChild(bar);

            categoryBreakdown.appendChild(item);

        });

    }

}


// 9. SET MONTHLY ALLOWANCE



allowanceButton.addEventListener("click", async function() {

    const currentAllowance = getMonthlyAllowance(selectedMonth);

    const newAllowance = prompt(
        "Enter your monthly pocket money:",
        currentAllowance || ""
    );

    if (newAllowance === null || newAllowance.trim() === "") {
        return;
    }

    const amount = Number(newAllowance);

    if (!Number.isFinite(amount) || amount <= 0) {
        alert("Please enter a valid positive amount.");
        return;
    }

    const { data: { user }, error: userError } =
        await pennyDB.auth.getUser();

    if (userError || !user) {
        alert("Please log in again.");
        return;
    }

    const { error } = await pennyDB
        .from("monthly_allowances")
        .upsert({
            user_id: user.id,
            month: selectedMonth,
            amount: amount
        }, {
            onConflict: "user_id,month"
        });

    if (error) {
        alert("Could not save allowance: " + error.message);
        return;
    }

    allowances[selectedMonth] = amount;

    if (recurringEnabled) {

        const { error: settingsError } = await pennyDB
            .from("user_settings")
            .upsert({
                user_id: user.id,
                recurring_enabled: true,
                recurring_amount: amount
            });

        if (settingsError) {
            alert("Allowance saved, but recurring settings could not be updated: " + settingsError.message);
            return;
        }

        recurringAmount = amount;
    }

    updateDashboard();

    alert("Monthly allowance saved to the cloud!");

});




// 10. RECURRING ALLOWANCE CHECKBOX



recurringCheckbox.addEventListener("change", async function() {

    const previousEnabled = recurringEnabled;
    const previousAmount = recurringAmount;
    const currentAllowance = getMonthlyAllowance(selectedMonth);

    const { data: { user }, error: userError } =
        await pennyDB.auth.getUser();

    if (userError || !user) {
        recurringCheckbox.checked = previousEnabled;
        alert("Please log in again.");
        return;
    }

    if (recurringCheckbox.checked) {

        let amount = currentAllowance;

        if (amount <= 0) {

            const answer = prompt(
                "Enter your monthly allowance to start recurring payments:"
            );

            if (
                answer === null ||
                answer.trim() === "" ||
                !Number.isFinite(Number(answer)) ||
                Number(answer) <= 0
            ) {
                recurringCheckbox.checked = false;
                return;
            }

            amount = Number(answer);

            const { error: allowanceError } = await pennyDB
                .from("monthly_allowances")
                .upsert({
                    user_id: user.id,
                    month: selectedMonth,
                    amount: amount
                }, {
                    onConflict: "user_id,month"
                });

            if (allowanceError) {
                recurringCheckbox.checked = false;
                alert("Could not save allowance: " + allowanceError.message);
                return;
            }

            allowances[selectedMonth] = amount;
        }

        recurringAmount = amount;
        recurringEnabled = true;

    } else {

        recurringEnabled = false;

    }

    const { error } = await pennyDB
        .from("user_settings")
        .upsert({
            user_id: user.id,
            recurring_enabled: recurringEnabled,
            recurring_amount: recurringAmount
        });

    if (error) {
        recurringEnabled = previousEnabled;
        recurringAmount = previousAmount;
        recurringCheckbox.checked = previousEnabled;

        alert("Could not save settings: " + error.message);
        return;
    }

    updateDashboard();

    alert(
        recurringEnabled
        ? "Recurring allowance saved to the cloud!"
        : "Recurring allowance disabled!"
    );

});



// 11. ADD EXPENSE


expenseForm.addEventListener("submit", async function(event) {

    event.preventDefault();

    const amount = Number(
        document.getElementById("amount").value
    );

    const category =
        document.getElementById("category").value;

    const description =
        document.getElementById("description").value;

    const date =
        document.getElementById("date").value;

    if (
        !Number.isFinite(amount) ||
        amount <= 0 ||
        !category ||
        !date
    ) {
        alert("Please enter valid expense details.");
        return;
    }

    const { data: { user }, error: userError } =
        await pennyDB.auth.getUser();

    if (userError || !user) {
        alert("Please log in again.");
        return;
    }

    const { data, error } = await pennyDB
        .from("expenses")
        .insert({
            user_id: user.id,
            amount: amount,
            category: category,
            description: description,
            expense_date: date
        })
        .select()
        .single();

    if (error) {
        alert("Could not save expense: " + error.message);
        return;
    }

    expenses.unshift({
        id: data.id,
        amount: Number(data.amount),
        category: data.category,
        description: data.description || "",
        date: data.expense_date
    });

    updateDashboard();
    displayTransactions();

    expenseForm.reset();

    alert("Expense saved to the cloud!");
});



// ======================================
// SAVINGS GOAL TRACKER
// ======================================

function displaySavingsGoal() {

    if (!savingsGoal) {
        savingsProgress.style.display = "none";
        return;
    }

    savingsProgress.style.display = "block";

    const percentage =
        (savingsGoal.saved / savingsGoal.target) * 100;

    const remaining = Math.max(
        savingsGoal.target - savingsGoal.saved,
        0
    );

    displayGoalName.textContent = savingsGoal.name;

    savingsDetails.textContent =
        "Saved: " + formatMoney(savingsGoal.saved) +
        " | Remaining: " + formatMoney(remaining);

    savingsProgressBar.style.width =
        Math.min(percentage, 100) + "%";

    savingsPercentage.textContent =
        percentage.toFixed(1) + "% completed";

    if (percentage >= 100) {
        savingsPercentage.textContent =
            "Goal achieved! Congratulations! 🎉";
    }
}


// SAVE A NEW GOAL


savingsForm.addEventListener("submit", async function(event) {

    event.preventDefault();

    const name =
        document.getElementById("goalName").value.trim();

    const target = Number(
        document.getElementById("goalTarget").value
    );

    const saved = Number(
        document.getElementById("savedAmount").value
    );

    if (
        !name ||
        !Number.isFinite(target) ||
        !Number.isFinite(saved) ||
        target <= 0 ||
        saved < 0
    ) {
        alert("Please enter valid savings goal details.");
        return;
    }

    const { data: { user }, error: userError } =
        await pennyDB.auth.getUser();

    if (userError || !user) {
        alert("Please log in again.");
        return;
    }

    const { error } = await pennyDB
        .from("savings_goals")
        .upsert({
            user_id: user.id,
            goal_name: name,
            target_amount: target,
            saved_amount: saved
        }, {
            onConflict: "user_id"
        });

    if (error) {
        alert("Could not save savings goal: " + error.message);
        return;
    }

    savingsGoal = {
        name: name,
        target: target,
        saved: saved
    };

    displaySavingsGoal();

    alert("Savings goal saved to the cloud!");

});




// 12. DISPLAY TRANSACTIONS


function displayTransactions() {

    transactionList.innerHTML = "";

    const monthlyTransactions = expenses.filter(expense =>
        expense.date.startsWith(selectedMonth)
    );

    if (monthlyTransactions.length === 0) {

        transactionList.innerHTML =
            "<p>No expenses recorded yet.</p>";

        return;
    }

    monthlyTransactions.forEach(function(expense) {

        const item = document.createElement("div");
        item.className = "transaction-item";

        const details = document.createElement("div");

        const title = document.createElement("strong");
        title.textContent = expense.description || expense.category;

        const subtitle = document.createElement("p");
        subtitle.textContent =
            expense.category + " · " + expense.date;

        const amount = document.createElement("strong");
        amount.textContent = "−" + formatMoney(expense.amount);

        details.appendChild(title);
        details.appendChild(subtitle);

        const actions = document.createElement("div");
        actions.className = "transaction-actions";

        // EDIT BUTTON

        const editButton = document.createElement("button");
        editButton.textContent = "Edit";

        
editButton.addEventListener("click", async function() {

    const newAmount = prompt("Enter the new amount:", expense.amount);
    if (newAmount === null) return;

    const amountValue = Number(newAmount);

    if (!Number.isFinite(amountValue) || amountValue <= 0) {
        alert("Please enter a valid amount.");
        return;
    }

    const newCategory = prompt("Enter the category:", expense.category);
    if (newCategory === null || newCategory.trim() === "") return;

    const newDescription = prompt(
        "Enter the description:",
        expense.description || ""
    );
    if (newDescription === null) return;

    const newDate = prompt("Enter the date (YYYY-MM-DD):", expense.date);
    if (newDate === null) return;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(newDate) ||
        isNaN(new Date(newDate + "T00:00:00").getTime())) {
        alert("Please enter a valid date.");
        return;
    }

    const { error } = await pennyDB
        .from("expenses")
        .update({
            amount: amountValue,
            category: newCategory.trim(),
            description: newDescription.trim(),
            expense_date: newDate
        })
        .eq("id", expense.id);

    if (error) {
        alert("Could not update expense: " + error.message);
        return;
    }

    expense.amount = amountValue;
    expense.category = newCategory.trim();
    expense.description = newDescription.trim();
    expense.date = newDate;

    updateDashboard();
    displayTransactions();

    alert("Expense updated successfully!");
});

        // DELETE BUTTON

        const deleteButton = document.createElement("button");
        deleteButton.textContent = "Delete";
        deleteButton.className = "delete-btn";

        
deleteButton.addEventListener("click", async function() {

    const confirmDelete = confirm(
        "Are you sure you want to delete this expense?"
    );

    if (!confirmDelete) return;

    const { error } = await pennyDB
        .from("expenses")
        .delete()
        .eq("id", expense.id);

    if (error) {
        alert("Could not delete expense: " + error.message);
        return;
    }

    expenses = expenses.filter(item => item.id !== expense.id);

    updateDashboard();
    displayTransactions();

    alert("Expense deleted successfully!");

});

        actions.appendChild(editButton);
        actions.appendChild(deleteButton);

        item.appendChild(details);
        item.appendChild(amount);
        item.appendChild(actions);

        transactionList.appendChild(item);

    });

}


// MONTH SELECTOR

monthSelect.addEventListener("change", function() {

    selectedMonth = monthSelect.value;

    updateDashboard();
    displayTransactions();

});
// 13. START PENNY

updateDashboard();

displayTransactions();

// LOAD PENNY DATA FROM SUPABASE

async function loadCloudData() {

    // Load monthly allowances
    const { data: allowanceRows, error: allowanceError } =
        await pennyDB.from("monthly_allowances").select("*");

    if (allowanceError) throw allowanceError;

    allowances = {};

    allowanceRows.forEach(row => {
        allowances[row.month] = Number(row.amount);
    });

    // Load expenses
    const { data: expenseRows, error: expenseError } =
        await pennyDB.from("expenses").select("*");

    if (expenseError) throw expenseError;

    expenses = expenseRows.map(row => ({
        id: row.id,
        amount: Number(row.amount),
        category: row.category,
        description: row.description || "",
        date: row.expense_date
    }));

    // Load recurring allowance settings
    const { data: settings, error: settingsError } =
        await pennyDB.from("user_settings").select("*").maybeSingle();

    if (settingsError) throw settingsError;

    recurringEnabled = settings?.recurring_enabled ?? false;
    recurringAmount = Number(settings?.recurring_amount ?? 0);

    recurringCheckbox.checked = recurringEnabled;

    // Load savings goal
    const { data: goal, error: goalError } =
        await pennyDB.from("savings_goals").select("*").maybeSingle();

    if (goalError) throw goalError;

    savingsGoal = goal ? {
        name: goal.goal_name,
        target: Number(goal.target_amount),
        saved: Number(goal.saved_amount)
    } : null;

if (savingsGoal) {

    document.getElementById("goalName").value =
        savingsGoal.name;

    document.getElementById("goalTarget").value =
        savingsGoal.target;

    document.getElementById("savedAmount").value =
        savingsGoal.saved;

} else {

    document.getElementById("goalName").value = "";
    document.getElementById("goalTarget").value = "";
    document.getElementById("savedAmount").value = "";

}

if (savingsGoal) {

    document.getElementById("goalName").value =
        savingsGoal.name;

    document.getElementById("goalTarget").value =
        savingsGoal.target;

    document.getElementById("savedAmount").value =
        savingsGoal.saved;

} else {

    document.getElementById("goalName").value = "";
    document.getElementById("goalTarget").value = "";
    document.getElementById("savedAmount").value = "";

}

    // Refresh Penny's dashboard
    updateDashboard();
    displayTransactions();
    displaySavingsGoal();

    console.log("Penny cloud data loaded successfully!");
}

// Penny Login Functionality

const loginForm = document.getElementById("loginForm");
const loginMessage = document.getElementById("loginMessage");
const loginSection = document.getElementById("loginSection");


loginForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    const email = document.getElementById("loginEmail").value;
    const password = document.getElementById("loginPassword").value;

    loginMessage.textContent = "Logging in...";

    const { data, error } = await pennyDB.auth.signInWithPassword({
        email: email,
        password: password
    });

    if (error) {
        loginMessage.textContent = error.message;
        return;
    }

    try {
        loginMessage.textContent = "Loading your Penny data...";

        await loadCloudData();

        loginSection.style.display = "none";
        loginMessage.textContent = "";

    } catch (error) {
        loginMessage.textContent =
            "Could not load cloud data: " + error.message;
    }
});

// Check existing login session

// CHECK EXISTING LOGIN SESSION

async function checkLoginSession() {

    const { data: { session }, error } =
        await pennyDB.auth.getSession();

    if (error) {
        console.error("Session error:", error.message);
        return;
    }

    if (session) {

        loginSection.style.display = "none";

        try {
            await loadCloudData();
        } catch (error) {
            console.error("Cloud loading error:", error.message);
            loginMessage.textContent =
                "Could not load your data: " + error.message;
            loginSection.style.display = "flex";
        }

    } else {

        loginSection.style.display = "flex";

    }
}

checkLoginSession();

// Handle logout events
pennyDB.auth.onAuthStateChange((event) => {

    if (event === "SIGNED_OUT") {
        loginSection.style.display = "flex";
    }

// PENNY LOGOUT FUNCTIONALITY

const logoutButton = document.getElementById("logoutBtn");

logoutButton.addEventListener("click", async function() {

    const { error } = await pennyDB.auth.signOut();

    if (error) {
        alert("Could not log out: " + error.message);
        return;
    }

    allowances = {};
    expenses = [];
    recurringEnabled = false;
    recurringAmount = 0;
    savingsGoal = null;

    recurringCheckbox.checked = false;

    updateDashboard();
    displayTransactions();
    displaySavingsGoal();

    alert("You have logged out successfully!");

});

});

