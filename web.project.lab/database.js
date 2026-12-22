"use strict";

const { DatabaseSync } = require("node:sqlite");
const path = require("path");

const db = new DatabaseSync(
    path.join(__dirname, "events.db")
);

db.exec(`
    CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        event_name TEXT NOT NULL,
        date TEXT NOT NULL,
        location TEXT
    )
`);

function createEvent(event_name, date, location) {
    const result = db.prepare(`
        INSERT INTO events (event_name, date, location)
        VALUES (?, ?, ?)
    `).run(event_name, date, location);

    return getEvent(result.lastInsertRowid);
}

function getEvents(after) {
    if (after) {
        return db.prepare(`
            SELECT * FROM events
            WHERE date > ?
            ORDER BY date
        `).all(after);
    }

    return db.prepare(`
        SELECT * FROM events ORDER BY date
    `).all();
}

function getEvent(id) {
    return db.prepare(`
        SELECT * FROM events WHERE id = ?
    `).get(id);
}

function updateEvent(id, event_name, date, location) {
    db.prepare(`
        UPDATE events
        SET event_name = ?, date = ?, location = ?
        WHERE id = ?
    `).run(event_name, date, location, id);

    return getEvent(id);
}

function deleteEvent(id) {
    return db.prepare(`
        DELETE FROM events WHERE id = ?
    `).run(id).changes;
}

module.exports = {
    createEvent,
    getEvents,
    getEvent,
    updateEvent,
    deleteEvent
};