"""Draft metadata is versioned, isolated and never represents a filed return."""
from datetime import date
import importlib.util
from pathlib import Path

from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import create_engine, inspect, text

from app.models import User
from app.services.tax.registry import find_pack
from app.utils.security import get_current_user_authenticated
import main

URL = "/api/tax-declarations"
DRAFT = {"country": "LU", "tax_year": 2025, "form_code": "100", "title": "2025 draft"}


def test_pack_catalogue(client):
    pack = find_pack("LU", 2025, "100")
    assert pack.standard_deadline == date(2026, 12, 31)
    assert find_pack("LU", 2026, "100") is None
    assert find_pack("FR", 2025, "100") is None
    response = client.get(URL + "/forms")
    assert response.status_code == 200
    assert response.json() == [pack.model_dump(mode="json")]
    assert not pack.calculations_available and not pack.exports_available


def test_draft_lifecycle_and_immutable_pack(client):
    assert client.get(URL).json() == []
    response = client.post(URL, json=DRAFT)
    assert response.status_code == 201
    draft = response.json()
    path = f"{URL}/{draft['id']}"
    assert draft["status"] == "draft"
    assert draft["currency"] == "EUR"
    assert draft["pack_version"] == find_pack("LU", 2025, "100").pack_version
    assert client.get(path).json() == draft
    assert client.get(URL).json() == [draft]
    assert client.patch(path, json={"title": "  Renamed  "}).json()["title"] == "Renamed"
    for payload in ({"tax_year": 2026}, {"status": "filed"}, {"title": "  "}, {"title": None}):
        assert client.patch(path, json=payload).status_code == 422
    assert client.get(path).json()["tax_year"] == 2025
    assert client.delete(path).status_code == 204
    assert client.get(path).status_code == 404


def test_unsupported_form_and_forged_fields(client):
    for changes in ({"tax_year": 2026}, {"country": "FR"}, {"form_code": "163"},
                    {"user_id": 999}, {"pack_version": "fake"}, {"status": "filed"},
                    {"title": " "}, {"tax_year": "2025"}):
        assert client.post(URL, json={**DRAFT, **changes}).status_code == 422
    assert client.get(URL).json() == []


def test_drafts_are_private_even_from_other_admin(client, db, seed_user):
    draft = client.post(URL, json=DRAFT).json()
    path = f"{URL}/{draft['id']}"
    other = User(email="tax-other@example.com", hashed_password="x", full_name="Other",
                 is_active=True, is_admin=True)
    db.add(other)
    db.commit()
    main.app.dependency_overrides[get_current_user_authenticated] = lambda: other

    assert client.get(URL).json() == []
    assert client.get(path).status_code == 404
    assert client.patch(path, json={"title": "Other"}).status_code == 404
    assert client.delete(path).status_code == 404
    main.app.dependency_overrides[get_current_user_authenticated] = lambda: seed_user
    assert client.get(path).json() == draft


def test_authentication_required(client):
    del main.app.dependency_overrides[get_current_user_authenticated]
    assert client.get(URL + "/forms").status_code == 401
    assert client.get(URL).status_code == 401
    assert client.post(URL, json=DRAFT).status_code == 401


def test_migration_preserves_existing_users():
    path = Path(__file__).resolve().parent.parent / "alembic/versions/036_tax_declarations.py"
    spec = importlib.util.spec_from_file_location("tax_migration", path)
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    engine = create_engine("sqlite://")
    with engine.begin() as connection:
        connection.execute(text("CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL)"))
        connection.execute(text("INSERT INTO users VALUES (1, 'existing@example.com')"))
        with Operations.context(MigrationContext.configure(connection)):
            migration.upgrade()
        assert inspect(connection).has_table("tax_declarations")
        assert "users" in {fk["referred_table"] for fk in inspect(connection).get_foreign_keys("tax_declarations")}
        with Operations.context(MigrationContext.configure(connection)):
            migration.downgrade()
        assert not inspect(connection).has_table("tax_declarations")
        assert connection.execute(text("SELECT email FROM users")).scalar_one() == "existing@example.com"


def test_household_profile_is_year_specific_and_private(client, db, seed_user):
    first = client.post(URL, json=DRAFT).json()
    second = client.post(URL, json={**DRAFT, "title": "Another draft"}).json()
    path = f"{URL}/{first['id']}/household"
    initial = client.get(path)
    assert initial.status_code == 200 and initial.headers["cache-control"] == "no-store"
    assert initial.json()["partner"] is None
    assert initial.json()["children"] == []
    profile = {
        "taxpayer": {"first_name": "Test", "last_name": "Person", "date_of_birth": "1980-01-01",
                     "residence_country": "LU"},
        "civil_status": "married",
        "partner": {"first_name": "Partner"},
        "children": [{"first_name": "Child", "date_of_birth": "2015-03-04"}],
    }
    saved = client.put(path, json=profile)
    assert saved.status_code == 200
    assert saved.headers["cache-control"] == "no-store"
    assert client.get(path).json() == saved.json()
    assert client.get(f"{URL}/{second['id']}/household").json()["partner"] is None
    # Lists contain no household details.
    assert "household_profile" not in client.get(URL).json()[0]
    other = User(email="tax-household-other@example.com", hashed_password="x", is_active=True)
    db.add(other)
    db.commit()
    main.app.dependency_overrides[get_current_user_authenticated] = lambda: other
    assert client.get(path).status_code == 404
    assert client.put(path, json=profile).status_code == 404
    main.app.dependency_overrides[get_current_user_authenticated] = lambda: seed_user
    assert client.get(path).json() == saved.json()
    assert client.put(path, json={**profile, "children": [], "partner": None}).json()["children"] == []


def test_household_rejects_bad_data_without_echoing_input(client):
    draft = client.post(URL, json=DRAFT).json()
    path = f"{URL}/{draft['id']}/household"
    for payload in (
        {"civil_status": "invalid"},
        {"taxpayer": {"date_of_birth": "2026-01-01"}},
        {"taxpayer": {"residence_country": "PrivateSecret"}},
        {"taxpayer": {"unknownPrivateSecret": "PrivateSecret"}},
        {"children": [{}] * 31},
        {"user_id": 999},
    ):
        res = client.put(path, json=payload)
        assert res.status_code == 422
        assert "PrivateSecret" not in res.text
    assert client.get(path).json()["children"] == []


def test_household_migration_preserves_existing_draft():
    versions = Path(__file__).resolve().parent.parent / "alembic/versions"
    spec = importlib.util.spec_from_file_location("tax_household_migration", versions / "037_tax_household_profile.py")
    migration = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(migration)
    engine = create_engine("sqlite://")
    with engine.begin() as connection:
        connection.execute(text("CREATE TABLE tax_declarations (id INTEGER PRIMARY KEY, title TEXT NOT NULL)"))
        connection.execute(text("INSERT INTO tax_declarations VALUES (1, 'Existing draft')"))
        with Operations.context(MigrationContext.configure(connection)):
            migration.upgrade()
        assert tuple(connection.execute(text("SELECT title, household_profile FROM tax_declarations")).one()) == ("Existing draft", None)
        with Operations.context(MigrationContext.configure(connection)):
            migration.downgrade()
        assert connection.execute(text("SELECT title FROM tax_declarations")).scalar_one() == "Existing draft"
