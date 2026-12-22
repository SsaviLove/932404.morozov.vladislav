"use strict";

const express = require("express");
const { localDate } = require("./database");

const statuses = ["available", "borrowed", "reserved"];

function validDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }
    const date = new Date(value + "T00:00:00Z");
    return !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value;
}

function readBook(body) {
    if (!body || ["title", "author", "isbn"].some(key =>
        typeof body[key] !== "string" || !body[key].trim() ||
        body[key].trim().length > (key === "isbn" ? 30 : 150))) {
        return null;
    }
    return {
        title: body.title.trim(),
        author: body.author.trim(),
        isbn: body.isbn.trim().replace(/[\s-]/g, "")
    };
}

function createRouter(store) {
    const router = express.Router();
    const error = (res, code, message) => res.status(code).json({ error: message });

    router.get("/", (req, res) => {
        const { search = "", status = "" } = req.query;
        if (typeof search !== "string" ||
            typeof status !== "string" || (status && !statuses.includes(status))) {
            return error(res, 400, "Некорректный фильтр.");
        }
        res.json(store.getBooks(search, status));
    });

    router.post("/", (req, res) => {
        const data = readBook(req.body);
        if (!data || !/^(?:\d{9}[\dXx]|\d{13})$/.test(data.isbn)) {
            return error(res, 400, "Заполните название, автора и ISBN (10 или 13 символов).");
        }
        res.status(201).json(store.createBook(data));
    });

    router.param("id", (req, res, next, value) => {
        const id = Number(value);
        if (!/^\d+$/.test(value) || !Number.isSafeInteger(id) ||
            id < 1 || !store.getBook(id)) {
            return error(res, 404, "Книга не найдена.");
        }
        req.bookId = id;
        next();
    });

    router.get("/:id", (req, res) => res.json(store.getBook(req.bookId)));

    router.put("/:id", (req, res) => {
        const data = readBook(req.body);
        if (!data || !/^(?:\d{9}[\dXx]|\d{13})$/.test(data.isbn)) {
            return error(res, 400, "Заполните название, автора и ISBN (10 или 13 символов).");
        }
        res.json(store.updateBook(req.bookId, data));
    });

    router.delete("/:id", (req, res) => {
        if (!store.deleteBook(req.bookId)) {
            return error(res, 409, "Сначала верните книгу в библиотеку.");
        }
        res.json({ status: "deleted", id: req.bookId });
    });

    router.post("/:id/issue", (req, res) => {
        const { borrower_id, due_date } = req.body || {};
        if (!Number.isSafeInteger(borrower_id) || borrower_id < 1 ||
            !store.getBorrower(borrower_id)) {
            return error(res, 400, "Выберите существующего читателя.");
        }
        if (!validDate(due_date) || due_date < localDate()) {
            return error(res, 400, "Укажите корректную дату возврата не раньше сегодняшней.");
        }
        const book = store.issueBook(req.bookId, borrower_id, due_date);
        if (!book) return error(res, 409, "Книга уже выдана.");
        res.json(book);
    });

    router.post("/:id/return", (req, res) => {
        const book = store.returnBook(req.bookId);
        if (!book) return error(res, 409, "Книга не находится на руках.");
        res.json(book);
    });

    router.post("/:id/reserve", (req, res) => {
        const book = store.reserveBook(req.bookId);
        if (!book) return error(res, 409, "Резерв доступен только для свободной книги.");
        res.json(book);
    });

    router.post("/:id/unreserve", (req, res) => {
        const book = store.cancelReservation(req.bookId);
        if (!book) return error(res, 409, "Книга не зарезервирована.");
        res.json(book);
    });

    return router;
}

module.exports = { createRouter, validDate };
