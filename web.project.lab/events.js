"use strict";

const express = require("express");
const router = express.Router();
const db = require("./database");

function isValidDate(date) {
    if (typeof date !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return false;
    }

    const parsed = new Date(date);

    return !isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === date;
}

function isFutureDate(date) {
    const now = new Date();

    const today =
        now.getFullYear() + "-" +
        String(now.getMonth() + 1).padStart(2, "0") + "-" +
        String(now.getDate()).padStart(2, "0");

    return date > today;
}

function isValidEvent(data) {
    return data &&
        typeof data.event_name === "string" &&
        data.event_name.trim() !== "" &&
        isValidDate(data.date) &&
        (data.location == null ||
            typeof data.location === "string");
}

router.get("/", (req, res) => {
    const { after } = req.query;

    if (after !== undefined && !isValidDate(after)) {
        return res.status(400).json({
            error: "Invalid date format"
        });
    }

    res.json(db.getEvents(after));
});

router.post("/", (req, res) => {
    if (!isValidEvent(req.body)) {
        return res.status(400).json({
            error: "Invalid event data"
        });
    }

    const { event_name, date, location } = req.body;

    if (!isFutureDate(date)) {
        return res.status(400).json({
            error: "Date must be in the future"
        });
    }

    const event = db.createEvent(
        event_name, date, location ?? null
    );

    res.status(201).json(event);
});

router.put("/:id", (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) ||
        id <= 0 || !db.getEvent(id)) {
        return res.status(404).json({
            error: "Event not found"
        });
    }

    if (!isValidEvent(req.body)) {
        return res.status(400).json({
            error: "Invalid event data"
        });
    }

    const { event_name, date, location } = req.body;

    res.json(db.updateEvent(
        id, event_name, date, location ?? null
    ));
});

router.delete("/:id", (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isSafeInteger(id) ||
        id <= 0 || !db.getEvent(id)) {
        return res.status(404).json({
            error: "Event not found"
        });
    }

    db.deleteEvent(id);

    res.json({
        status: "deleted",
        id: id
    });
});

module.exports = router;