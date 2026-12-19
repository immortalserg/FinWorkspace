"""User-specific currency preferences survive API requests and remain isolated."""


def test_currency_preferences_default_and_update(client):
    response = client.get("/api/auth/me/currency-preferences")
    assert response.status_code == 200
    assert response.json() == {"mode": "both", "base": "EUR", "provider": "exchange-rate-api", "refresh_minutes": 60, "show_rate_date": True}

    response = client.put(
        "/api/auth/me/currency-preferences",
        json={"mode": "separate", "base": "RUB"},
    )
    assert response.status_code == 200
    assert response.json() == {"mode": "separate", "base": "RUB", "provider": "exchange-rate-api", "refresh_minutes": 60, "show_rate_date": True}
    assert client.get("/api/auth/me/currency-preferences").json() == {
        "mode": "separate", "base": "RUB", "provider": "exchange-rate-api", "refresh_minutes": 60, "show_rate_date": True
    }


def test_currency_preferences_reject_invalid_values(client):
    for payload in (
        {"mode": "invalid", "base": "EUR"},
        {"mode": "both", "base": "EURO"},
        {"mode": "both", "base": "usd"},
    ):
        response = client.put("/api/auth/me/currency-preferences", json=payload)
        assert response.status_code == 422


def test_currency_preferences_are_isolated_between_users(client, db, seed_user):
    from app.models import User
    from app.database import get_db
    from app.utils.security import get_current_user_authenticated
    import main

    other = User(
        email="other-currency@example.com",
        hashed_password="x",
        full_name="Other user",
        is_active=True,
    )
    db.add(other)
    db.commit()
    db.refresh(other)

    assert client.put(
        "/api/auth/me/currency-preferences",
        json={"mode": "converted", "base": "USD"},
    ).status_code == 200

    main.app.dependency_overrides[get_current_user_authenticated] = lambda: other
    assert client.get("/api/auth/me/currency-preferences").json() == {
        "mode": "both", "base": "EUR", "provider": "exchange-rate-api", "refresh_minutes": 60, "show_rate_date": True
    }
    assert client.put(
        "/api/auth/me/currency-preferences",
        json={"mode": "separate", "base": "UAH"},
    ).status_code == 200
    assert client.get("/api/auth/me/currency-preferences").json() == {
        "mode": "separate", "base": "UAH", "provider": "exchange-rate-api", "refresh_minutes": 60, "show_rate_date": True
    }

    main.app.dependency_overrides[get_current_user_authenticated] = lambda: seed_user
    assert client.get("/api/auth/me/currency-preferences").json() == {
        "mode": "converted", "base": "USD", "provider": "exchange-rate-api", "refresh_minutes": 60, "show_rate_date": True
    }


def test_extended_currency_preferences_and_legacy_update(client):
    url = "/api/auth/me/currency-preferences"
    response = client.put(url, json={"mode": "both", "base": "EUR", "provider": "frankfurter", "refresh_minutes": 360, "show_rate_date": False})
    assert response.status_code == 200
    assert response.json()["provider"] == "frankfurter"
    assert client.put(url, json={"mode": "converted", "base": "USD"}).status_code == 200
    assert client.get(url).json() == {"mode": "converted", "base": "USD", "provider": "frankfurter", "refresh_minutes": 360, "show_rate_date": False}
    for extra in ({"provider": "invalid"}, {"refresh_minutes": 14}, {"refresh_minutes": 1441}):
        assert client.put(url, json={"mode": "both", "base": "EUR", **extra}).status_code == 422


def test_interface_preferences_partial_update(client):
    url = "/api/auth/me/interface-preferences"
    assert client.get(url).json() == {"language": None, "theme": None}
    assert client.put(url, json={"language": "ru"}).status_code == 200
    assert client.put(url, json={"theme": "dark"}).json() == {"language": "ru", "theme": "dark"}
    assert client.get(url).json() == {"language": "ru", "theme": "dark"}
    assert client.put(url, json={"language": "invalid"}).status_code == 422
    assert client.put(url, json={"theme": "invalid"}).status_code == 422


def test_dashboard_preferences_defaults_partial_updates_and_user_isolation(client, db, seed_user):
    from app.models import User
    from app.utils.security import get_current_user_authenticated
    import main

    url = "/api/auth/me/dashboard-preferences"
    defaults = {"accounts": True, "spending": True, "income": True, "recent": True}
    assert client.get(url).json() == defaults
    assert client.put(url, json={"accounts": False, "income": False}).json() == {
        **defaults, "accounts": False, "income": False,
    }
    assert client.put(url, json={"recent": False}).json() == {
        **defaults, "accounts": False, "income": False, "recent": False,
    }
    other = User(email="dashboard-other@example.com", hashed_password="x", is_active=True)
    db.add(other)
    db.commit()
    main.app.dependency_overrides[get_current_user_authenticated] = lambda: other
    assert client.get(url).json() == defaults
    assert client.put(url, json={"spending": False}).json() == {**defaults, "spending": False}

    main.app.dependency_overrides[get_current_user_authenticated] = lambda: seed_user
    assert client.get(url).json() == {**defaults, "accounts": False, "income": False, "recent": False}
    assert client.put(url, json={"income": True}).json()["income"] is True


def test_transaction_page_size_preferences_are_validated_and_user_specific(client, db, seed_user):
    from app.models import User
    from app.utils.security import get_current_user_authenticated
    import main

    url = "/api/auth/me/transaction-preferences"
    assert client.get(url).json() == {"page_size": 20}
    for size in (10, 20, 30, 50, 100):
        response = client.put(url, json={"page_size": size})
        assert response.status_code == 200
        assert response.json() == {"page_size": size}
    for invalid in (0, 25, 1000, -10, None, "invalid"):
        assert client.put(url, json={"page_size": invalid}).status_code == 422
    assert client.get(url).json() == {"page_size": 100}

    other = User(email="transaction-page-size@example.com", hashed_password="x", is_active=True)
    db.add(other)
    db.commit()
    main.app.dependency_overrides[get_current_user_authenticated] = lambda: other
    assert client.get(url).json() == {"page_size": 20}
    assert client.put(url, json={"page_size": 30}).json() == {"page_size": 30}
    main.app.dependency_overrides[get_current_user_authenticated] = lambda: seed_user
    assert client.get(url).json() == {"page_size": 100}
