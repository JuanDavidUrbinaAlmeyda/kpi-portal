from datetime import timedelta
from hashlib import sha256
from secrets import token_urlsafe
from uuid import uuid4

from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from sqlalchemy import Engine, delete, func, insert, select

from .db import now
from .errors import Refused
from .tables import sessions, sign_in_failures, users

SESSION = timedelta(hours=8)
WINDOW = timedelta(minutes=5)
MAX_FAILURES = 5

DEMO_PASSWORD = "demo-2026"
PEOPLE = [
    {
        "email": "grace@northvale.example",
        "name": "Grace Lindqvist",
        "job": "general_manager",
        "areas": ["sales", "projects", "safety"],
        "can_run": True,
    },
    {"email": "omar@northvale.example", "name": "Omar Haddad", "job": "safety_lead", "areas": ["safety"], "can_run": False},
    {"email": "lucia@northvale.example", "name": "Lucia Ferrer", "job": "sales_lead", "areas": ["sales"], "can_run": False},
    {"email": "ben@northvale.example", "name": "Ben Whitaker", "job": "projects_lead", "areas": ["projects"], "can_run": False},
]

hasher = PasswordHasher()
# Compared when the email doesn't exist, so the answer takes the same time either way.
DECOY = hasher.hash(token_urlsafe(16))


def seed_people(engine: Engine) -> None:
    """Safe to run on every start: people who already exist are left alone."""
    with engine.begin() as connection:
        known = set(connection.scalars(select(users.c.email)))
        for person in PEOPLE:
            if person["email"] not in known:
                connection.execute(insert(users).values(id=uuid4().hex, password_hash=hasher.hash(DEMO_PASSWORD), **person))


def hash_token(token: str) -> str:
    return sha256(token.encode()).hexdigest()


def sign_in(engine: Engine, email: str, password: str, address: str) -> str:
    """Returns the token for the cookie. Only its hash is stored."""
    email = email.strip().lower()
    key = f"{email} {address}"[:200]
    failure = None
    with engine.begin() as connection:
        connection.execute(delete(sign_in_failures).where(sign_in_failures.c.created_at < now() - WINDOW))
        count = connection.scalar(select(func.count()).select_from(sign_in_failures).where(sign_in_failures.c.key == key))
        if count >= MAX_FAILURES:
            raise Refused(429, "too_many_attempts")
        user = connection.execute(select(users).where(users.c.email == email)).mappings().first()
        try:
            hasher.verify(user["password_hash"] if user else DECOY, password)
        except VerificationError:
            user = None
        if user:
            token = token_urlsafe(32)
            connection.execute(delete(sign_in_failures).where(sign_in_failures.c.key == key))
            connection.execute(delete(sessions).where(sessions.c.expires_at < now()))
            connection.execute(insert(sessions).values(token_hash=hash_token(token), user_id=user["id"], expires_at=now() + SESSION))
        else:
            connection.execute(insert(sign_in_failures).values(key=key, created_at=now()))
            failure = Refused(401, "wrong_credentials")
    if failure:  # raised outside, so the failed attempt is saved
        raise failure
    return token


def find_user(engine: Engine, token: str | None) -> dict | None:
    if not token:
        return None
    columns = [users.c.email, users.c.name, users.c.job, users.c.areas, users.c.can_run]
    with engine.connect() as connection:
        query = select(*columns).join(sessions, sessions.c.user_id == users.c.id)
        row = connection.execute(query.where(sessions.c.token_hash == hash_token(token), sessions.c.expires_at > now())).mappings().first()
    return dict(row) if row else None


def sign_out(engine: Engine, token: str | None) -> None:
    if token:
        with engine.begin() as connection:
            connection.execute(delete(sessions).where(sessions.c.token_hash == hash_token(token)))
