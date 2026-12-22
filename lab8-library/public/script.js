"use strict";

const $ = id => document.getElementById(id);
const body = $("books-body");
const bookDialog = $("book-dialog");
const issueDialog = $("issue-dialog");
const bookForm = $("book-form");
const issueForm = $("issue-form");
let books = [];
let editingId = null;
let issuingId = null;
let requestNumber = 0;
let timer;

const statusNames = {
    available: "В наличии",
    borrowed: "На руках",
    reserved: "Резерв"
};

function localDate(date = new Date()) {
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0")].join("-");
}

function overdue(book) {
    return book.status === "borrowed" && book.due_date < localDate();
}

function formatDate(value) {
    return value ? value.split("-").reverse().join(".") : "—";
}

async function api(url, method = "GET", data) {
    const options = { method };
    if (data !== undefined) {
        options.headers = { "Content-Type": "application/json" };
        options.body = JSON.stringify(data);
    }
    const response = await fetch(url, options);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Ошибка сервера");
    return result;
}

function notify(message, error = false) {
    $("notice").textContent = message;
    $("notice").classList.toggle("error", error);
    $("notice").hidden = false;
}

function addText(parent, tag, className, value) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    element.textContent = value;
    parent.append(element);
    return element;
}

function action(parent, title, actionName, id, danger = false) {
    const button = addText(parent, "button", "action" + (danger ? " danger" : ""), title);
    button.type = "button";
    button.dataset.action = actionName;
    button.dataset.id = id;
}

function renderBooks(rows) {
    const fragment = document.createDocumentFragment();
    for (const book of rows) {
        const row = document.createElement("tr");
        row.classList.toggle("overdue", overdue(book));
        const titleCell = row.insertCell();
        addText(titleCell, "span", "book-title", book.title);
        addText(titleCell, "span", "book-author", book.author);
        const isbnCell = row.insertCell();
        isbnCell.className = "isbn";
        isbnCell.textContent = book.isbn;

        const statusCell = row.insertCell();
        addText(statusCell, "span", "status status-" + book.status, statusNames[book.status]);

        const dueCell = row.insertCell();
        addText(dueCell, "span", "", book.borrower_name || "—");
        if (book.due_date) {
            addText(dueCell, "span", "borrower-date", formatDate(book.due_date));
        }
        if (overdue(book)) addText(dueCell, "span", "late", "Просрочено");

        const actions = document.createElement("div");
        actions.className = "actions";
        row.insertCell().append(actions);
        if (book.status === "borrowed") {
            action(actions, "Вернуть", "return", book.id);
        } else {
            action(actions, "Выдать", "issue", book.id);
            action(actions, book.status === "available" ? "Резерв" : "Снять резерв",
                book.status === "available" ? "reserve" : "unreserve", book.id);
        }
        action(actions, "Изменить", "edit", book.id);
        if (book.status !== "borrowed") action(actions, "Удалить", "delete", book.id, true);
        fragment.append(row);
    }
    body.replaceChildren(fragment);
    $("result-count").textContent = "Найдено: " + rows.length;
    $("empty-state").hidden = rows.length > 0;
}

function renderStats(all) {
    $("total-count").textContent = all.length;
    $("available-count").textContent = all.filter(b => b.status === "available").length;
    $("borrowed-count").textContent = all.filter(b => b.status === "borrowed").length;
    $("reserved-count").textContent = all.filter(b => b.status === "reserved").length;
    $("overdue-count").textContent = all.filter(overdue).length;
}

async function loadBooks() {
    const number = ++requestNumber;
    const params = new URLSearchParams({
        search: $("search").value,
        status: $("status-filter").value
    });
    try {
        const [all, filtered] = await Promise.all([
            api("/api/books"),
            api("/api/books?" + params)
        ]);
        if (number !== requestNumber) return;
        books = filtered;
        renderBooks(filtered);
        renderStats(all);
    } catch (error) {
        if (number === requestNumber) notify(error.message, true);
    }
}

function openBook(book = null) {
    editingId = book ? book.id : null;
    bookForm.reset();
    $("book-dialog-title").textContent = book ? "Редактировать книгу" : "Добавить книгу";
    $("book-error").textContent = "";
    if (book) {
        $("book-title").value = book.title;
        $("book-author").value = book.author;
        $("book-isbn").value = book.isbn;
    }
    bookDialog.showModal();
    $("book-title").focus();
}

async function openIssue(book) {
    const borrowers = await api("/api/borrowers");
    issuingId = book.id;
    issueForm.reset();
    $("issue-book-title").textContent = book.title;
    $("issue-error").textContent = "";
    const select = $("borrower");
    select.replaceChildren();
    for (const borrower of borrowers) {
        const option = addText(select, "option", "", borrower.full_name);
        option.value = borrower.id;
    }
    const future = new Date();
    future.setDate(future.getDate() + 14);
    $("due-date").min = localDate();
    $("due-date").value = localDate(future);
    issueDialog.showModal();
    select.focus();
}

async function submitForm(form, errorId, work, dialog, message) {
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    $(errorId).textContent = "";
    try {
        await work();
        dialog.close();
        notify(message);
        await loadBooks();
        $("add-book").focus();
    } catch (error) {
        $(errorId).textContent = error.message;
    } finally {
        button.disabled = false;
    }
}

bookForm.addEventListener("submit", event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(bookForm));
    const url = editingId === null ? "/api/books" : "/api/books/" + editingId;
    submitForm(bookForm, "book-error", () =>
        api(url, editingId === null ? "POST" : "PUT", data), bookDialog, "Книга сохранена.");
});

issueForm.addEventListener("submit", event => {
    event.preventDefault();
    const data = { borrower_id: Number($("borrower").value), due_date: $("due-date").value };
    submitForm(issueForm, "issue-error", () =>
        api("/api/books/" + issuingId + "/issue", "POST", data), issueDialog, "Книга выдана.");
});

body.addEventListener("click", async event => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const book = books.find(b => b.id === Number(button.dataset.id));
    if (!book) return;
    const kind = button.dataset.action;
    button.disabled = true;
    try {
        if (kind === "edit") { openBook(book); return; }
        if (kind === "issue") { await openIssue(book); return; }
        if (kind === "delete") {
            if (!confirm("Удалить книгу «" + book.title + "»?")) return;
            await api("/api/books/" + book.id, "DELETE");
            notify("Книга удалена.");
        } else {
            await api("/api/books/" + book.id + "/" + kind, "POST");
            notify("Статус книги обновлён.");
        }
        await loadBooks();
        $("add-book").focus();
    } catch (error) {
        notify(error.message, true);
    } finally {
        button.disabled = false;
    }
});

$("add-book").addEventListener("click", () => openBook());
document.querySelectorAll("[data-close]").forEach(button => {
    button.addEventListener("click", () => $(button.dataset.close).close());
});
$("search").addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(loadBooks, 200);
});
$("status-filter").addEventListener("change", loadBooks);
$("reset-filter").addEventListener("click", () => {
    $("search").value = "";
    $("status-filter").value = "";
    loadBooks();
});

loadBooks();