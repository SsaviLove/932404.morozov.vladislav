"use strict";

const express = require("express");
const path = require("node:path");
const { createStore } = require("./database");
const { createRouter } = require("./books");

function createApp(store) {
    const app = express();
    app.use(express.json({ limit: "32kb" }));

    app.use("/api/books", createRouter(store));
    app.get("/api/borrowers", (req, res) => res.json(store.getBorrowers()));

    app.use(express.static(path.join(__dirname, "public")));
    app.use("/api", (req, res) => res.status(404).json({ error: "Маршрут не найден." }));

    app.use((err, req, res, next) => {
        if (err.type === "entity.parse.failed") {
            return res.status(400).json({ error: "Некорректный JSON." });
        }
        if (err.type === "entity.too.large") {
            return res.status(413).json({ error: "Слишком большой запрос." });
        }
        if (err.message && err.message.includes("UNIQUE constraint failed: books.isbn")) {
            return res.status(409).json({ error: "Книга с таким ISBN уже есть." });
        }
        console.error(err);
        res.status(500).json({ error: "Ошибка сервера." });
    });

    return app;
}

if (require.main === module) {
    const store = createStore();
    const port = process.env.PORT || 3000;
    createApp(store).listen(port, "127.0.0.1", () => {
        console.log(`Библиотека: http://localhost:${port}/`);
    });
}

module.exports = { createApp };