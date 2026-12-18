import sqlite3
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

DB_PATH = Path(__file__).parent / "aura_greens.db"

app = FastAPI(title="Aura Greens Residency API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_conn():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    now = datetime.now(timezone.utc)

    def days_ago(n: int) -> str:
        return (now - timedelta(days=n)).isoformat()

    def days_from_now(n: int) -> str:
        return (now + timedelta(days=n)).strftime("%Y-%m-%d")

    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                role TEXT NOT NULL,
                name TEXT NOT NULL,
                flat TEXT NOT NULL,
                email TEXT UNIQUE NOT NULL,
                password TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS issues (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                category TEXT NOT NULL,
                description TEXT NOT NULL,
                flat TEXT NOT NULL,
                owner_name TEXT NOT NULL,
                assigned_to TEXT NOT NULL,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL,
                notes TEXT
            );

            CREATE TABLE IF NOT EXISTS visitors (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                flat TEXT NOT NULL,
                purpose TEXT NOT NULL,
                photo TEXT NOT NULL,
                status TEXT NOT NULL,
                logged_at TEXT NOT NULL,
                logged_by TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS bookings (
                id TEXT PRIMARY KEY,
                flat TEXT NOT NULL,
                owner_name TEXT NOT NULL,
                event_date TEXT NOT NULL,
                time_slot TEXT NOT NULL,
                guests INTEGER NOT NULL,
                purpose TEXT NOT NULL,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            """
        )

        # Seed demo users only if table is empty
        if conn.execute("SELECT COUNT(*) FROM users").fetchone()[0] == 0:
            conn.executemany(
                "INSERT INTO users VALUES (?, ?, ?, ?, ?, ?, ?)",
                [
                    ("ADM-001", "admin", "Priya Deshmukh", "Committee", "admin@auragreens.in", "admin123", days_ago(30)),
                    ("SUP-001", "supervisor", "Rajesh Nair", "Gate & Ops", "supervisor@auragreens.in", "super123", days_ago(30)),
                    ("OWN-101", "owner", "Arjun Mehta", "A-402", "arjun.a402@auragreens.in", "owner123", days_ago(15)),
                    ("OWN-102", "owner", "Sneha Rao", "B-201", "sneha.b201@auragreens.in", "owner123", days_ago(12)),
                ],
            )

        if conn.execute("SELECT COUNT(*) FROM issues").fetchone()[0] == 0:
            conn.executemany(
                "INSERT INTO issues VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                [
                    ("ISS-1041", "Kitchen sink pipe slow leakage", "Plumbing", "Water is slowly dripping under the granite sink cabinet. Needs washer replacement.", "A-402", "Arjun Mehta", "Supervisor", "Open", days_ago(5), "Plumber scheduled for inspection."),
                    ("ISS-1038", "Lobby corridor flickering LED", "Electrical", "The third fixture outside lift lobby B keeps flickering continuously at night.", "B-201", "Sneha Rao", "Supervisor", "In Progress", days_ago(8), "Spare driver ordered from vendor."),
                    ("ISS-1035", "Main gate intercom static noise", "Security", "Unable to clearly hear the security guard on the intercom handset.", "A-402", "Arjun Mehta", "Admin", "Open", days_ago(2), "Vendor ticket raised."),
                    ("ISS-1029", "Balcony sliding door lock jammed", "Carpentry", "Handle is stiff and latch does not engage properly.", "C-504", "Vikram Patel", "Supervisor", "Resolved", days_ago(10), "Lock cylinder replaced and lubricated."),
                ],
            )

        if conn.execute("SELECT COUNT(*) FROM visitors").fetchone()[0] == 0:
            conn.executemany(
                "INSERT INTO visitors VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                [
                    ("VIS-201", "Karan Verma", "A-402", "Courier Delivery (Amazon)", "https://placehold.co/400x300/115e59/fdfbf7?text=Karan+Verma", "Pending", days_ago(0), "Rajesh Nair (Gate 1)"),
                    ("VIS-200", "Dr. Ananya Sen", "A-402", "Personal Guest", "https://placehold.co/400x300/d97706/ffffff?text=Ananya+Sen", "Approved", days_ago(1), "Rajesh Nair (Gate 1)"),
                    ("VIS-199", "Ramesh Electricals", "B-305", "AC Repair Technician", "https://placehold.co/400x300/334155/ffffff?text=Technician", "Denied", days_ago(1), "Rajesh Nair (Gate 1)"),
                ],
            )

        if conn.execute("SELECT COUNT(*) FROM bookings").fetchone()[0] == 0:
            conn.executemany(
                "INSERT INTO bookings VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                [
                    ("CLB-301", "A-402", "Arjun Mehta", days_from_now(6), "Evening (5:00 PM – 9:30 PM)", 45, "Kids Birthday Party", "Pending", days_ago(1)),
                    ("CLB-298", "C-102", "Meera Krishnan", days_from_now(12), "Afternoon (12:00 PM – 4:00 PM)", 30, "Family Gathering", "Approved", days_ago(3)),
                ],
            )


init_db()


# ---------- Pydantic Models ----------
class LoginRequest(BaseModel):
    role: str
    email: str
    password: str


class IssueCreate(BaseModel):
    title: str
    category: str
    description: str
    flat: str
    ownerName: str
    createdAt: Optional[str] = None


class StatusUpdate(BaseModel):
    status: str
    notes: Optional[str] = None


class VisitorCreate(BaseModel):
    name: str
    flat: str
    purpose: str
    photo: str
    loggedBy: str
    loggedAt: Optional[str] = None


class BookingCreate(BaseModel):
    flat: str
    ownerName: str
    eventDate: str
    timeSlot: str
    guests: int
    purpose: str
    createdAt: Optional[str] = None


class OwnerCreate(BaseModel):
    name: str
    flat: str
    email: str
    password: str


# ---------- Auth ----------
@app.get("/api/health")
def health():
    return {"status": "ok", "service": "aura-greens-api"}


@app.post("/api/auth/login")
def login(payload: LoginRequest):
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM users WHERE lower(email) = ? AND role = ?",
            (payload.email.strip().lower(), payload.role),
        ).fetchone()
    if not row or row["password"] != payload.password:
        raise HTTPException(status_code=401, detail="Invalid credentials for selected role.")

    role_label = (
        f"Flat Owner • {row['flat']}"
        if row["role"] == "owner"
        else "Supervisor • Operations & Gate"
        if row["role"] == "supervisor"
        else "Admin • Managing Committee"
    )
    return {
        "id": row["id"],
        "role": row["role"],
        "name": row["name"],
        "flat": row["flat"],
        "email": row["email"],
        "label": role_label,
    }


# ---------- Flat Owners ----------
@app.get("/api/owners")
def list_owners():
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT id, name, flat, email, password AS pass, created_at AS createdAt FROM users WHERE role = 'owner' ORDER BY id DESC"
        ).fetchall()
    return [dict(r) for r in rows]


@app.post("/api/owners")
def create_owner(payload: OwnerCreate):
    with get_conn() as conn:
        exists = conn.execute(
            "SELECT 1 FROM users WHERE lower(email) = ?", (payload.email.strip().lower(),)
        ).fetchone()
        if exists:
            raise HTTPException(status_code=409, detail="An account with that email already exists.")
        count = conn.execute("SELECT COUNT(*) FROM users WHERE role = 'owner'").fetchone()[0]
        owner_id = f"OWN-{101 + count}"
        created_at = datetime.now(timezone.utc).isoformat()
        conn.execute(
            "INSERT INTO users VALUES (?, 'owner', ?, ?, ?, ?, ?)",
            (owner_id, payload.name.strip(), payload.flat.strip().upper(), payload.email.strip().lower(), payload.password, created_at),
        )
    return {"id": owner_id, "name": payload.name.strip(), "flat": payload.flat.strip().upper(), "email": payload.email.strip().lower(), "pass": payload.password, "createdAt": created_at}


# ---------- Issues ----------
@app.get("/api/issues")
def list_issues(flat: Optional[str] = None):
    with get_conn() as conn:
        if flat:
            rows = conn.execute(
                "SELECT id, title, category, description, flat, owner_name AS ownerName, assigned_to AS assignedTo, status, created_at AS createdAt, notes FROM issues WHERE flat = ? ORDER BY created_at DESC",
                (flat,),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT id, title, category, description, flat, owner_name AS ownerName, assigned_to AS assignedTo, status, created_at AS createdAt, notes FROM issues ORDER BY created_at DESC"
            ).fetchall()
    return [dict(r) for r in rows]


@app.post("/api/issues")
def create_issue(payload: IssueCreate):
    with get_conn() as conn:
        count = conn.execute("SELECT COUNT(*) FROM issues").fetchone()[0]
        issue_id = f"ISS-{1042 + count}"
        created_at = payload.createdAt or datetime.now(timezone.utc).isoformat()
        notes = "Awaiting supervisor assignment."
        conn.execute(
            "INSERT INTO issues VALUES (?, ?, ?, ?, ?, ?, 'Supervisor', 'Open', ?, ?)",
            (issue_id, payload.title, payload.category, payload.description, payload.flat, payload.ownerName, created_at, notes),
        )
    return {
        "id": issue_id,
        "title": payload.title,
        "category": payload.category,
        "description": payload.description,
        "flat": payload.flat,
        "ownerName": payload.ownerName,
        "assignedTo": "Supervisor",
        "status": "Open",
        "createdAt": created_at,
        "notes": notes,
    }


@app.patch("/api/issues/{issue_id}")
def update_issue(issue_id: str, payload: StatusUpdate):
    with get_conn() as conn:
        cur = conn.execute(
            "UPDATE issues SET status = ?, notes = COALESCE(?, notes) WHERE id = ?",
            (payload.status, payload.notes, issue_id),
        )
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Issue not found")
    return {"id": issue_id, "status": payload.status}


# ---------- Visitors ----------
@app.get("/api/visitors")
def list_visitors(flat: Optional[str] = None):
    with get_conn() as conn:
        if flat:
            rows = conn.execute(
                "SELECT id, name, flat, purpose, photo, status, logged_at AS loggedAt, logged_by AS loggedBy FROM visitors WHERE flat = ? ORDER BY logged_at DESC",
                (flat,),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT id, name, flat, purpose, photo, status, logged_at AS loggedAt, logged_by AS loggedBy FROM visitors ORDER BY logged_at DESC"
            ).fetchall()
    return [dict(r) for r in rows]


@app.post("/api/visitors")
def create_visitor(payload: VisitorCreate):
    with get_conn() as conn:
        count = conn.execute("SELECT COUNT(*) FROM visitors").fetchone()[0]
        vis_id = f"VIS-{202 + count}"
        logged_at = payload.loggedAt or datetime.now(timezone.utc).isoformat()
        conn.execute(
            "INSERT INTO visitors VALUES (?, ?, ?, ?, ?, 'Pending', ?, ?)",
            (vis_id, payload.name, payload.flat.upper(), payload.purpose, payload.photo, logged_at, payload.loggedBy),
        )
    return {"id": vis_id, "name": payload.name, "flat": payload.flat.upper(), "purpose": payload.purpose, "photo": payload.photo, "status": "Pending", "loggedAt": logged_at, "loggedBy": payload.loggedBy}


@app.patch("/api/visitors/{visitor_id}")
def update_visitor(visitor_id: str, payload: StatusUpdate):
    with get_conn() as conn:
        cur = conn.execute("UPDATE visitors SET status = ? WHERE id = ?", (payload.status, visitor_id))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Visitor not found")
    return {"id": visitor_id, "status": payload.status}


# ---------- Clubhouse Bookings ----------
@app.get("/api/bookings")
def list_bookings(flat: Optional[str] = None):
    with get_conn() as conn:
        if flat:
            rows = conn.execute(
                "SELECT id, flat, owner_name AS ownerName, event_date AS eventDate, time_slot AS timeSlot, guests, purpose, status, created_at AS createdAt FROM bookings WHERE flat = ? ORDER BY created_at DESC",
                (flat,),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT id, flat, owner_name AS ownerName, event_date AS eventDate, time_slot AS timeSlot, guests, purpose, status, created_at AS createdAt FROM bookings ORDER BY created_at DESC"
            ).fetchall()
    return [dict(r) for r in rows]


@app.post("/api/bookings")
def create_booking(payload: BookingCreate):
    with get_conn() as conn:
        count = conn.execute("SELECT COUNT(*) FROM bookings").fetchone()[0]
        booking_id = f"CLB-{302 + count}"
        created_at = payload.createdAt or datetime.now(timezone.utc).isoformat()
        conn.execute(
            "INSERT INTO bookings VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending', ?)",
            (booking_id, payload.flat, payload.ownerName, payload.eventDate, payload.timeSlot, payload.guests, payload.purpose, created_at),
        )
    return {
        "id": booking_id,
        "flat": payload.flat,
        "ownerName": payload.ownerName,
        "eventDate": payload.eventDate,
        "timeSlot": payload.timeSlot,
        "guests": payload.guests,
        "purpose": payload.purpose,
        "status": "Pending",
        "createdAt": created_at,
    }


@app.patch("/api/bookings/{booking_id}")
def update_booking(booking_id: str, payload: StatusUpdate):
    with get_conn() as conn:
        cur = conn.execute("UPDATE bookings SET status = ? WHERE id = ?", (payload.status, booking_id))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Booking not found")
    return {"id": booking_id, "status": payload.status}
