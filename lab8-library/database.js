"use strict";

const { DatabaseSync } = require("node:sqlite");
const path = require("node:path");

function createStore(filename = path.join(__dirname, "library.db")) {
    const db = new DatabaseSync(filename);
    db.exec("PRAGMA foreign_keys = ON");
    const isNew = !db.prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'books'"
    ).get();

    db.exec(`
        CREATE TABLE IF NOT EXISTS borrowers (
            id INTEGER PRIMARY KEY,
            full_name TEXT NOT NULL,
            contact TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS books (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            author TEXT NOT NULL,
            isbn TEXT NOT NULL UNIQUE,
            status TEXT NOT NULL DEFAULT 'available'
                CHECK (status IN ('available', 'borrowed', 'reserved')),
            due_date TEXT,
            borrower_id INTEGER REFERENCES borrowers(id),
            CHECK (
                (status = 'borrowed' AND borrower_id IS NOT NULL AND due_date IS NOT NULL)
                OR
                (status IN ('available', 'reserved') AND borrower_id IS NULL AND due_date IS NULL)
            )
        );
        CREATE INDEX IF NOT EXISTS idx_books_status ON books(status);
    `);

    if (isNew) {
        const insertBorrower = db.prepare(
            "INSERT INTO borrowers (full_name, contact) VALUES (?, ?)"
        );
        insertBorrower.run("Анна Соколова", "anna@example.com");
        insertBorrower.run("Иван Орлов", "ivan@example.com");
        insertBorrower.run("Мария Волкова", "maria@example.com");

        const insertBook = db.prepare(
            "INSERT INTO books (title, author, isbn, status, due_date, borrower_id) VALUES (?, ?, ?, ?, ?, ?)"
        );
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        const future = new Date();
        future.setDate(future.getDate() + 14);
        insertBook.run("Альбом городских зарисовок", "Е. Лаврова", "9780000000002", "available", null, null);
        insertBook.run("Искусство цвета", "А. Белова", "9780000000019", "reserved", null, null);
        insertBook.run("Композиция и форма", "Н. Орлов", "9780000000026", "borrowed", localDate(yesterday), 1);
        insertBook.run("История фотографии", "М. Волкова", "9780000000033", "borrowed", localDate(future), 2);
        insertBook.run("Творческий блокнот", "И. Соколова", "9780000000040", "available", null, null);
    }

    const bookSelect = `
        SELECT books.*, borrowers.full_name AS borrower_name
        FROM books LEFT JOIN borrowers ON books.borrower_id = borrowers.id
    `;

    function getBooks(search = "", status = "") {
        const rows = status
            ? db.prepare(bookSelect + " WHERE books.status = ? ORDER BY books.id DESC").all(status)
            : db.prepare(bookSelect + " ORDER BY books.id DESC").all();
        const q = search.trim().toLocaleLowerCase("ru");
        return rows.filter(book =>
            book.title.toLocaleLowerCase("ru").includes(q) ||
            book.author.toLocaleLowerCase("ru").includes(q)
        );
    }

    function getBook(id) {
        return db.prepare(bookSelect + " WHERE books.id = ?").get(id);
    }

    function getBorrowers() {
        return db.prepare("SELECT * FROM borrowers ORDER BY full_name").all();
    }

    function getBorrower(id) {
        return db.prepare("SELECT * FROM borrowers WHERE id = ?").get(id);
    }

    function createBook({ title, author, isbn }) {
        const result = db.prepare(
            "INSERT INTO books (title, author, isbn) VALUES (?, ?, ?)"
        ).run(title, author, isbn);
        return getBook(result.lastInsertRowid);
    }

    function updateBook(id, { title, author, isbn }) {
        db.prepare("UPDATE books SET title = ?, author = ?, isbn = ? WHERE id = ?")
            .run(title, author, isbn, id);
        return getBook(id);
    }

    function deleteBook(id) {
        return db.prepare("DELETE FROM books WHERE id = ? AND status != 'borrowed'")
            .run(id).changes;
    }

    function issueBook(id, borrowerId, dueDate) {
        const result = db.prepare(`
            UPDATE books SET status = 'borrowed', borrower_id = ?, due_date = ?
            WHERE id = ? AND status IN ('available', 'reserved')
        `).run(borrowerId, dueDate, id);
        return result.changes ? getBook(id) : null;
    }

    function returnBook(id) {
        const result = db.prepare(`
            UPDATE books SET status = 'available', borrower_id = NULL, due_date = NULL
            WHERE id = ? AND status = 'borrowed'
        `).run(id);
        return result.changes ? getBook(id) : null;
    }

    function reserveBook(id) {
        const result = db.prepare(
            "UPDATE books SET status = 'reserved' WHERE id = ? AND status = 'available'"
        ).run(id);
        return result.changes ? getBook(id) : null;
    }

    function cancelReservation(id) {
        const result = db.prepare(
            "UPDATE books SET status = 'available' WHERE id = ? AND status = 'reserved'"
        ).run(id);
        return result.changes ? getBook(id) : null;
    }

    return { getBooks, getBook, getBorrowers, getBorrower, createBook,
        updateBook, deleteBook, issueBook, returnBook, reserveBook,
        cancelReservation, close: () => db.close() };
}

function localDate(date = new Date()) {
    return [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0")
    ].join("-");
}

module.exports = { createStore, localDate };