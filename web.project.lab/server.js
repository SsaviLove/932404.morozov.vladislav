"use strict";

const express = require("express");
const path = require("path");
const eventsRouter = require("./events");

const app = express();
const PORT = 3000;

app.set("query parser", "simple");

app.use(express.static(__dirname));

app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "HTMLPage.htm"));
});

app.get("/about", (req, res) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.sendFile(path.join(__dirname, "about.html"));
});

app.get("/api/status", (req, res) => {
    res.json({ status: "ok" });
});

app.get("/api/echo", (req, res) => {
    const received = req.query;

    console.log(
        "Received GET /api/echo with params:",
        received
    );

    if (Object.keys(received).length === 0) {
        return res.json({
            status: "no_params",
            received: {}
        });
    }

    res.json({
        ...received,
        status: "ok"
    });
});
//лр7
app.use(express.json());
app.use("/api/events", eventsRouter);

app.listen(PORT, () => {
    console.log(`Сервер запущен: http://localhost:${PORT}`);
});