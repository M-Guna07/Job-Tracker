"""
JobTracker - Flask Backend
Run: python app.py  →  open http://localhost:5000
"""
from flask import Flask, request, jsonify, render_template
import sqlite3, os, json
from datetime import datetime

app = Flask(__name__)
DB = os.path.join(os.path.dirname(os.path.abspath(__file__)), "jobtracker.db")

# ─────────────────────────────────────────────
#  DATABASE
# ─────────────────────────────────────────────
def get_db():
    conn = sqlite3.connect(DB)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn

def init_db():
    conn = get_db()
    conn.executescript("""
        CREATE TABLE IF NOT EXISTS jobs (
            id            INTEGER PRIMARY KEY AUTOINCREMENT,
            company       TEXT    NOT NULL,
            role          TEXT    NOT NULL,
            location      TEXT    DEFAULT '',
            job_type      TEXT    DEFAULT 'Full-time',
            salary        TEXT    DEFAULT '',
            status        TEXT    DEFAULT 'Applied',
            priority      TEXT    DEFAULT 'Medium',
            applied_date  TEXT    DEFAULT '',
            followup_date TEXT    DEFAULT '',
            job_url       TEXT    DEFAULT '',
            contact_name  TEXT    DEFAULT '',
            contact_email TEXT    DEFAULT '',
            notes         TEXT    DEFAULT '',
            created_at    TEXT    DEFAULT (datetime('now'))
        );
        CREATE TABLE IF NOT EXISTS events (
            id       INTEGER PRIMARY KEY AUTOINCREMENT,
            job_id   INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
            kind     TEXT    NOT NULL DEFAULT 'Note',
            detail   TEXT    DEFAULT '',
            happened TEXT    DEFAULT (datetime('now'))
        );
    """)
    conn.commit()
    conn.close()

def row2dict(row):
    return dict(row) if row else None

def rows2list(rows):
    return [dict(r) for r in rows]

# ─────────────────────────────────────────────
#  FRONTEND ROUTE
# ─────────────────────────────────────────────
@app.route("/")
def index():
    return render_template("index.html")

# ─────────────────────────────────────────────
#  JOBS API
# ─────────────────────────────────────────────
@app.route("/api/jobs", methods=["GET"])
def list_jobs():
    status = request.args.get("status", "")
    search = request.args.get("q", "")
    sort   = request.args.get("sort", "created_at")
    order  = "ASC" if request.args.get("order", "DESC").upper() == "ASC" else "DESC"
    if sort not in ("created_at", "applied_date", "company", "role", "status", "priority"):
        sort = "created_at"
    sql    = "SELECT * FROM jobs WHERE 1=1"
    params = []
    if status and status != "All":
        sql += " AND status = ?"; params.append(status)
    if search:
        sql += " AND (company LIKE ? OR role LIKE ? OR location LIKE ?)"
        params += [f"%{search}%"] * 3
    sql += f" ORDER BY {sort} {order}"
    conn = get_db()
    result = rows2list(conn.execute(sql, params).fetchall())
    conn.close()
    return jsonify(result)

@app.route("/api/jobs", methods=["POST"])
def add_job():
    d = request.get_json(force=True) or {}
    if not d.get("company") or not d.get("role"):
        return jsonify({"error": "company and role are required"}), 400
    conn = get_db()
    cur = conn.execute("""
        INSERT INTO jobs (company, role, location, job_type, salary, status, priority,
                          applied_date, followup_date, job_url, contact_name,
                          contact_email, notes)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)
    """, (
        d["company"], d["role"],
        d.get("location", ""),   d.get("job_type", "Full-time"),
        d.get("salary", ""),     d.get("status", "Applied"),
        d.get("priority", "Medium"), d.get("applied_date", ""),
        d.get("followup_date", ""),  d.get("job_url", ""),
        d.get("contact_name", ""),   d.get("contact_email", ""),
        d.get("notes", "")
    ))
    jid = cur.lastrowid
    conn.execute(
        "INSERT INTO events (job_id, kind, detail) VALUES (?,?,?)",
        (jid, "Applied", f"Application submitted to {d['company']}")
    )
    conn.commit()
    job = row2dict(conn.execute("SELECT * FROM jobs WHERE id=?", (jid,)).fetchone())
    conn.close()
    return jsonify(job), 201

@app.route("/api/jobs/<int:jid>", methods=["GET"])
def get_job(jid):
    conn = get_db()
    job = row2dict(conn.execute("SELECT * FROM jobs WHERE id=?", (jid,)).fetchone())
    if not job:
        conn.close()
        return jsonify({"error": "Not found"}), 404
    events = rows2list(conn.execute(
        "SELECT * FROM events WHERE job_id=? ORDER BY happened DESC", (jid,)
    ).fetchall())
    conn.close()
    return jsonify({"job": job, "events": events})

@app.route("/api/jobs/<int:jid>", methods=["PUT"])
def update_job(jid):
    d = request.get_json(force=True) or {}
    if not d.get("company") or not d.get("role"):
        return jsonify({"error": "company and role are required"}), 400
    conn = get_db()
    old = row2dict(conn.execute("SELECT * FROM jobs WHERE id=?", (jid,)).fetchone())
    if not old:
        conn.close()
        return jsonify({"error": "Not found"}), 404
    conn.execute("""
        UPDATE jobs SET company=?, role=?, location=?, job_type=?, salary=?,
        status=?, priority=?, applied_date=?, followup_date=?, job_url=?,
        contact_name=?, contact_email=?, notes=? WHERE id=?
    """, (
        d["company"], d["role"],
        d.get("location", ""),   d.get("job_type", "Full-time"),
        d.get("salary", ""),     d.get("status", "Applied"),
        d.get("priority", "Medium"), d.get("applied_date", ""),
        d.get("followup_date", ""),  d.get("job_url", ""),
        d.get("contact_name", ""),   d.get("contact_email", ""),
        d.get("notes", ""), jid
    ))
    if old["status"] != d.get("status", "Applied"):
        conn.execute(
            "INSERT INTO events (job_id, kind, detail) VALUES (?,?,?)",
            (jid, d["status"], f"Status changed from {old['status']} to {d['status']}")
        )
    conn.commit()
    job = row2dict(conn.execute("SELECT * FROM jobs WHERE id=?", (jid,)).fetchone())
    conn.close()
    return jsonify(job)

@app.route("/api/jobs/<int:jid>", methods=["DELETE"])
def delete_job(jid):
    conn = get_db()
    if not conn.execute("SELECT id FROM jobs WHERE id=?", (jid,)).fetchone():
        conn.close()
        return jsonify({"error": "Not found"}), 404
    conn.execute("DELETE FROM events WHERE job_id=?", (jid,))
    conn.execute("DELETE FROM jobs WHERE id=?", (jid,))
    conn.commit()
    conn.close()
    return jsonify({"deleted": jid})

@app.route("/api/jobs/<int:jid>/events", methods=["POST"])
def add_event(jid):
    d = request.get_json(force=True) or {}
    conn = get_db()
    if not conn.execute("SELECT id FROM jobs WHERE id=?", (jid,)).fetchone():
        conn.close()
        return jsonify({"error": "Not found"}), 404
    conn.execute(
        "INSERT INTO events (job_id, kind, detail) VALUES (?,?,?)",
        (jid, d.get("kind", "Note"), d.get("detail", ""))
    )
    conn.commit()
    conn.close()
    return jsonify({"ok": True}), 201

@app.route("/api/stats")
def stats():
    conn = get_db()
    total     = conn.execute("SELECT COUNT(*) FROM jobs").fetchone()[0]
    by_status = rows2list(conn.execute(
        "SELECT status, COUNT(*) as n FROM jobs GROUP BY status"
    ).fetchall())
    recent    = rows2list(conn.execute(
        "SELECT * FROM jobs ORDER BY created_at DESC LIMIT 6"
    ).fetchall())
    conn.close()
    return jsonify({"total": total, "by_status": by_status, "recent": recent})

# ─────────────────────────────────────────────
if __name__ == "__main__":
    init_db()
    print("\n" + "=" * 40)
    print("  JobTracker running!")
    print("  Open: http://localhost:5000")
    print("=" * 40 + "\n")
    app.run(debug=True, port=5000)
