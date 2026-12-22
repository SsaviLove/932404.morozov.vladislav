"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { once } = require("node:events");
const { createStore, localDate } = require("../database");
const { createApp } = require("../server");

test("CRUD, поиск, статусы, даты, ошибки и сохранение SQLite", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lab8-"));
    const filename = path.join(dir, "test.db");
    const store = createStore(filename);
    const server = createApp(store).listen(0, "127.0.0.1");
    await once(server, "listening");
    const base = "http://127.0.0.1:" + server.address().port;
    async function request(url, method = "GET", data, expected = 200) {
        const response = await fetch(base + url, {
            method,
            ...(data === undefined ? {} : {
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(data)
            })
        });
        const json = await response.json();
        assert.equal(response.status, expected, JSON.stringify(json));
        return json;
    }
    try {
        const initial = await request("/api/books");
        assert.equal(initial.length, 5);
        assert.equal((await request("/api/borrowers")).length, 3);

        const book = { title: "Тестовая книга", author: "Тестовый Автор", isbn: "9780000000057" };
        const created = await request("/api/books", "POST", book, 201);
        const id = created.id;
        assert.equal(created.status, "available");
        await request("/api/books", "POST", book, 409);
        await request("/api/books", "POST", { title: "" }, 400);

        const search = await request("/api/books?search=" + encodeURIComponent("ТЕСТОВЫЙ АВТОР"));
        assert.equal(search.length, 1);
        assert.equal(search[0].id, id);
        await request("/api/books?status=wrong", "GET", undefined, 400);

        const updated = await request("/api/books/" + id, "PUT", { ...book, title: "Новое название" });
        assert.equal(updated.title, "Новое название");

        await request("/api/books/" + id + "/reserve", "POST");
        assert.equal((await request("/api/books/" + id)).status, "reserved");
        await request("/api/books/" + id + "/reserve", "POST", undefined, 409);
        await request("/api/books/" + id + "/unreserve", "POST");

        const due = new Date();
        due.setDate(due.getDate() + 14);
        const loan = { borrower_id: 1, due_date: localDate(due) };
        await request("/api/books/" + id + "/issue", "POST", { ...loan, due_date: "2027-02-30" }, 400);
        await request("/api/books/" + id + "/issue", "POST", { ...loan, due_date: "2000-01-01" }, 400);
        await request("/api/books/" + id + "/issue", "POST", { ...loan, borrower_id: 999 }, 400);
        const issued = await request("/api/books/" + id + "/issue", "POST", loan);
        assert.equal(issued.status, "borrowed");
        assert.equal(issued.borrower_id, 1);
        assert.equal(issued.due_date, loan.due_date);
        await request("/api/books/" + id + "/issue", "POST", loan, 409);
        await request("/api/books/" + id, "DELETE", undefined, 409);
        const borrowed = await request("/api/books?status=borrowed");
        assert.ok(borrowed.some(b => b.id === id));
        assert.ok(borrowed.every(b => b.status === "borrowed"));

        const returned = await request("/api/books/" + id + "/return", "POST");
        assert.equal(returned.status, "available");
        assert.equal(returned.borrower_id, null);
        assert.equal(returned.due_date, null);
        await request("/api/books/" + id + "/return", "POST", undefined, 409);
        await request("/api/books/999999/return", "POST", undefined, 404);

        const reopened = createStore(filename);
        assert.equal(reopened.getBook(id).title, "Новое название");
        reopened.close();
        await request("/api/books/" + id, "DELETE");
        await request("/api/books/" + id, "GET", undefined, 404);
        assert.equal((await fetch(base + "/library.db")).status, 404);
        assert.equal((await fetch(base + "/")).status, 200);
        assert.equal((await fetch(base + "/script.js")).status, 200);
    } finally {
        await new Promise(resolve => server.close(resolve));
        store.close();
        fs.rmSync(dir, { recursive: true, force: true });
    }
});