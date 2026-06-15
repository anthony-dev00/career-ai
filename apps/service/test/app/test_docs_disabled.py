from app.main import app


def test_fastapi_docs_routes_are_disabled():
    routes = {route.path for route in app.routes}

    assert app.docs_url is None
    assert app.redoc_url is None
    assert app.openapi_url is None
    assert "/docs" not in routes
    assert "/redoc" not in routes
    assert "/openapi.json" not in routes
